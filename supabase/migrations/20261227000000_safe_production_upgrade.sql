-- ============================================================================
-- LENO-RAA — SAFE PRODUCTION UPGRADE MIGRATION
-- Date: 2026-12-27
-- Covers:
--   1. Aloe Vera Gel weight update (80 gm) — preserves price/stock/identity
--   2. Inventory movements + Admin audit logs + atomic stock adjustment RPC
--   3. 7-Day Sequential Video Academy (day_number, min_watch_percentage, RLS)
--   4. Server-validated playback tracking & idempotent completion RPCs
--   5. Course Certificates (issue, public verify, admin revoke/reissue + audit)
--   6. Safe stock non-negative check constraint on public.products
--
-- IMPORTANT:
--   - Does NOT delete any production records or historical orders.
--   - Does NOT invent a stock quantity for Rose Butterfly Blush (currently stock = 0).
--   - Run manually in Supabase SQL Editor after review. Do NOT auto-execute on prod.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. ALOE VERA GEL WEIGHT CORRECTION (80 gm)
-- Preserves existing id, slug, price (₹80), stock (100), image & status.
-- ----------------------------------------------------------------------------
UPDATE public.products
SET
  ui_metadata = jsonb_set(
    COALESCE(ui_metadata, '{}'::jsonb),
    '{weight}',
    '"80 gm"'::jsonb,
    true
  ),
  updated_at = NOW()
WHERE id = '5175244d-6a5f-4e55-bc36-8d4f3f4e4ae2'
   OR lower(trim(slug)) = 'aloe-vera gel';

-- NOTE ON ROSE BUTTERFLY BLUSH (id: 9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d):
-- Live database currently shows stock = 0, price = 140, status = 'active'.
-- We intentionally DO NOT invent a stock number here.
-- Once you confirm the real physical stock quantity <REAL_QTY>, run via
-- Admin Dashboard -> Inventory (recommended, audited) OR uncomment below:
--
-- SELECT public.admin_adjust_product_stock(
--   '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d',
--   <REAL_QTY>,
--   'restock',
--   'Verified physical stock count restock'
-- );

-- Prevent negative inventory on products
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_products_non_negative_stock'
  ) THEN
    ALTER TABLE public.products
      ADD CONSTRAINT chk_products_non_negative_stock CHECK (stock >= 0) NOT VALID;
    ALTER TABLE public.products VALIDATE CONSTRAINT chk_products_non_negative_stock;
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 2. ADMIN AUDIT LOGS & INVENTORY MOVEMENTS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  before_state JSONB,
  after_state JSONB,
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_entity ON public.admin_audit_logs(entity_type, entity_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_created ON public.admin_audit_logs(created_at DESC);

ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Only admins read audit logs" ON public.admin_audit_logs;
CREATE POLICY "Only admins read audit logs" ON public.admin_audit_logs
  FOR SELECT USING (public.is_admin());

DROP POLICY IF EXISTS "Only admins insert audit logs" ON public.admin_audit_logs;
CREATE POLICY "Only admins insert audit logs" ON public.admin_audit_logs
  FOR INSERT WITH CHECK (public.is_admin());

CREATE TABLE IF NOT EXISTS public.inventory_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  previous_stock INTEGER NOT NULL CHECK (previous_stock >= 0),
  new_stock INTEGER NOT NULL CHECK (new_stock >= 0),
  delta INTEGER NOT NULL,
  movement_type TEXT NOT NULL CHECK (movement_type IN ('restock', 'adjustment', 'sale', 'return', 'archive')),
  reason TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_inventory_movements_product ON public.inventory_movements(product_id, created_at DESC);

ALTER TABLE public.inventory_movements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Only admins read inventory movements" ON public.inventory_movements;
CREATE POLICY "Only admins read inventory movements" ON public.inventory_movements
  FOR SELECT USING (public.is_admin());

DROP POLICY IF EXISTS "Only admins insert inventory movements" ON public.inventory_movements;
CREATE POLICY "Only admins insert inventory movements" ON public.inventory_movements
  FOR INSERT WITH CHECK (public.is_admin());

-- Atomic stock adjustment RPC (prevents negative inventory + audits every change)
CREATE OR REPLACE FUNCTION public.admin_adjust_product_stock(
  p_product_id UUID,
  p_new_stock INTEGER,
  p_movement_type TEXT DEFAULT 'adjustment',
  p_reason TEXT DEFAULT 'Manual inventory adjustment'
)
RETURNS public.products
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id UUID := auth.uid();
  v_product public.products;
  v_updated public.products;
  v_prev_stock INTEGER;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: administrator access required.';
  END IF;

  IF p_new_stock IS NULL OR p_new_stock < 0 THEN
    RAISE EXCEPTION 'Stock quantity must be a non-negative integer.';
  END IF;

  IF p_movement_type NOT IN ('restock', 'adjustment', 'sale', 'return', 'archive') THEN
    RAISE EXCEPTION 'Invalid inventory movement type.';
  END IF;

  SELECT * INTO v_product FROM public.products WHERE id = p_product_id FOR UPDATE;
  IF v_product.id IS NULL THEN
    RAISE EXCEPTION 'Product not found.';
  END IF;

  v_prev_stock := GREATEST(0, COALESCE(v_product.stock, 0));

  UPDATE public.products
  SET stock = p_new_stock, updated_at = NOW()
  WHERE id = p_product_id
  RETURNING * INTO v_updated;

  INSERT INTO public.inventory_movements (
    product_id, actor_id, previous_stock, new_stock, delta, movement_type, reason
  ) VALUES (
    p_product_id,
    v_admin_id,
    v_prev_stock,
    p_new_stock,
    p_new_stock - v_prev_stock,
    p_movement_type,
    COALESCE(NULLIF(trim(p_reason), ''), 'Manual inventory adjustment')
  );

  INSERT INTO public.admin_audit_logs (
    actor_id, action, entity_type, entity_id, before_state, after_state, reason
  ) VALUES (
    v_admin_id,
    'inventory_adjust',
    'product',
    p_product_id::text,
    jsonb_build_object('stock', v_prev_stock, 'name', v_product.name),
    jsonb_build_object('stock', p_new_stock, 'name', v_product.name, 'movement_type', p_movement_type),
    COALESCE(NULLIF(trim(p_reason), ''), 'Manual inventory adjustment')
  );

  RETURN v_updated;
END;
$$;

-- ----------------------------------------------------------------------------
-- 3. SEVEN-DAY SEQUENTIAL VIDEO ACADEMY SCHEMA EXTENSIONS
-- ----------------------------------------------------------------------------
ALTER TABLE public.course_lessons
  ADD COLUMN IF NOT EXISTS day_number INTEGER CHECK (day_number IS NULL OR (day_number >= 1 AND day_number <= 365)),
  ADD COLUMN IF NOT EXISTS min_watch_percentage INTEGER NOT NULL DEFAULT 80 CHECK (min_watch_percentage BETWEEN 1 AND 100),
  ADD COLUMN IF NOT EXISTS require_sequential BOOLEAN NOT NULL DEFAULT true;

CREATE UNIQUE INDEX IF NOT EXISTS uq_course_lessons_day_number
  ON public.course_lessons(course_id, day_number)
  WHERE day_number IS NOT NULL;

ALTER TABLE public.lesson_progress
  ADD COLUMN IF NOT EXISTS max_watched_seconds INTEGER NOT NULL DEFAULT 0 CHECK (max_watched_seconds >= 0),
  ADD COLUMN IF NOT EXISTS verified_watch_percentage NUMERIC(5,2) NOT NULL DEFAULT 0
    CHECK (verified_watch_percentage >= 0 AND verified_watch_percentage <= 100);

-- Seed 7-Day Program module + 7 configurable lesson records for the Video Course
-- NOTE: No video files or fake durations are fabricated (storage_path & duration_seconds = NULL).
INSERT INTO public.course_modules (
  id, course_id, title, description, sort_order, is_published
) VALUES (
  'b1000000-0000-4000-8000-000000000001',
  'a1000000-0000-4000-8000-000000000001',
  '7-Day Soap Making Program',
  'Sequential daily video curriculum. Each next day unlocks once the previous day is verified complete.',
  1,
  true
)
ON CONFLICT (id) DO UPDATE SET
  title = EXCLUDED.title,
  is_published = true,
  updated_at = NOW();

INSERT INTO public.course_lessons (
  id, course_id, module_id, title, description, lesson_type,
  storage_path, duration_seconds, day_number, min_watch_percentage,
  require_sequential, is_preview, is_published, sort_order
) VALUES
  ('c1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000001',
   'Day 1 — Introduction to Soap Making', 'Configure lesson details and upload the Day 1 video in Admin Course Content.', 'video', NULL, NULL, 1, 80, true, false, true, 1),
  ('c1000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000001',
   'Day 2 — Ingredients and Their Functions', 'Configure lesson details and upload the Day 2 video in Admin Course Content.', 'video', NULL, NULL, 2, 80, true, false, true, 2),
  ('c1000000-0000-4000-8000-000000000003', 'a1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000001',
   'Day 3 — Oils, Butters and Formulation', 'Configure lesson details and upload the Day 3 video in Admin Course Content.', 'video', NULL, NULL, 3, 80, true, false, true, 3),
  ('c1000000-0000-4000-8000-000000000004', 'a1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000001',
   'Day 4 — Soap Making Process', 'Configure lesson details and upload the Day 4 video in Admin Course Content.', 'video', NULL, NULL, 4, 80, true, false, true, 4),
  ('c1000000-0000-4000-8000-000000000005', 'a1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000001',
   'Day 5 — Colours, Fragrances and Additives', 'Configure lesson details and upload the Day 5 video in Admin Course Content.', 'video', NULL, NULL, 5, 80, true, false, true, 5),
  ('c1000000-0000-4000-8000-000000000006', 'a1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000001',
   'Day 6 — Moulding, Cutting and Curing', 'Configure lesson details and upload the Day 6 video in Admin Course Content.', 'video', NULL, NULL, 6, 80, true, false, true, 6),
  ('c1000000-0000-4000-8000-000000000007', 'a1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000001',
   'Day 7 — Final Practical Session and Review', 'Configure lesson details and upload the Day 7 video in Admin Course Content.', 'video', NULL, NULL, 7, 80, true, false, true, 7)
ON CONFLICT (id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 4. SERVER-SIDE SEQUENTIAL UNLOCKING & HARDENED PROGRESS RPCs
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_lesson_unlocked(p_user_id UUID, p_lesson_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_lesson public.course_lessons;
  v_incomplete_prior INTEGER;
BEGIN
  IF p_user_id IS NULL THEN
    RETURN FALSE;
  END IF;

  IF public.is_admin() THEN
    RETURN TRUE;
  END IF;

  SELECT * INTO v_lesson FROM public.course_lessons WHERE id = p_lesson_id;
  IF v_lesson.id IS NULL OR NOT v_lesson.is_published THEN
    RETURN FALSE;
  END IF;

  -- Must hold an active entitlement for the lesson's course
  IF NOT EXISTS (
    SELECT 1 FROM public.course_entitlements e
    WHERE e.user_id = p_user_id
      AND e.course_id = v_lesson.course_id
      AND e.status = 'active'
  ) THEN
    RETURN FALSE;
  END IF;

  -- Non-sequential lessons or Day 1 are unlocked with active entitlement
  IF NOT v_lesson.require_sequential OR v_lesson.day_number IS NULL OR v_lesson.day_number <= 1 THEN
    RETURN TRUE;
  END IF;

  -- Every earlier published sequential day must be verified complete
  SELECT COUNT(*) INTO v_incomplete_prior
  FROM public.course_lessons prior
  LEFT JOIN public.lesson_progress lp
    ON lp.lesson_id = prior.id AND lp.user_id = p_user_id AND lp.completed = true
  WHERE prior.course_id = v_lesson.course_id
    AND prior.is_published = true
    AND prior.day_number IS NOT NULL
    AND prior.day_number < v_lesson.day_number
    AND lp.id IS NULL;

  RETURN v_incomplete_prior = 0;
END;
$$;

-- Tighten course_lessons RLS: non-admin students see metadata only if preview OR entitled,
-- and locked sequential lessons are blocked via RPC for content/media retrieval.
-- Storage-level signed URLs should be fetched via get_authorized_lesson_manifest RPC below!
DROP POLICY IF EXISTS "Authorized read lessons" ON public.course_lessons;
CREATE POLICY "Authorized read lessons" ON public.course_lessons
  FOR SELECT USING (
    public.is_admin()
    OR (is_published = true AND is_preview = true)
    OR (is_published = true AND public.has_course_entitlement(course_id) AND public.is_lesson_unlocked(auth.uid(), id))
  );

-- Lock down direct client writes to lesson_progress so users cannot forge completion!
DROP POLICY IF EXISTS "Users upsert own entitled progress" ON public.lesson_progress;
DROP POLICY IF EXISTS "Users update own entitled progress" ON public.lesson_progress;

-- Safe read-only curriculum outline RPC (exposes titles/day numbers/lock state, NEVER storage_path for locked lessons)
CREATE OR REPLACE FUNCTION public.get_course_learning_manifest(p_course_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_course public.courses;
  v_has_access BOOLEAN;
  v_modules JSONB;
  v_lessons JSONB;
  v_progress JSONB;
  v_cert JSONB;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object('has_access', false, 'reason', 'unauthenticated');
  END IF;

  SELECT * INTO v_course FROM public.courses WHERE id = p_course_id;
  IF v_course.id IS NULL THEN
    RETURN jsonb_build_object('has_access', false, 'reason', 'not_found');
  END IF;

  v_has_access := public.has_course_entitlement(v_course.id);
  IF NOT v_has_access THEN
    RETURN jsonb_build_object('has_access', false, 'reason', 'no_entitlement', 'course', to_jsonb(v_course));
  END IF;

  SELECT COALESCE(jsonb_agg(to_jsonb(m) ORDER BY m.sort_order), '[]'::jsonb)
  INTO v_modules
  FROM public.course_modules m
  WHERE m.course_id = v_course.id AND m.is_published = true;

  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'id', l.id,
      'course_id', l.course_id,
      'module_id', l.module_id,
      'title', l.title,
      'description', l.description,
      'lesson_type', l.lesson_type,
      'day_number', l.day_number,
      'min_watch_percentage', l.min_watch_percentage,
      'require_sequential', l.require_sequential,
      'duration_seconds', l.duration_seconds,
      'is_preview', l.is_preview,
      'is_published', l.is_published,
      'sort_order', l.sort_order,
      'is_unlocked', public.is_lesson_unlocked(v_user_id, l.id),
      'storage_path', CASE WHEN public.is_lesson_unlocked(v_user_id, l.id) THEN l.storage_path ELSE NULL END,
      'attachments', CASE WHEN public.is_lesson_unlocked(v_user_id, l.id) THEN l.attachments ELSE '[]'::jsonb END
    ) ORDER BY COALESCE(l.day_number, l.sort_order), l.sort_order
  ), '[]'::jsonb)
  INTO v_lessons
  FROM public.course_lessons l
  WHERE l.course_id = v_course.id AND l.is_published = true;

  SELECT COALESCE(jsonb_agg(to_jsonb(p)), '[]'::jsonb)
  INTO v_progress
  FROM public.lesson_progress p
  WHERE p.user_id = v_user_id AND p.course_id = v_course.id;

  SELECT to_jsonb(c) INTO v_cert
  FROM public.course_certificates c
  WHERE c.user_id = v_user_id AND c.course_id = v_course.id AND c.status = 'valid'
  ORDER BY c.issued_at DESC
  LIMIT 1;

  RETURN jsonb_build_object(
    'has_access', true,
    'course', to_jsonb(v_course),
    'modules', v_modules,
    'lessons', v_lessons,
    'progress', v_progress,
    'certificate', v_cert
  );
END;
$$;

-- Server-validated playback heartbeat RPC (blocks jumping past locked lessons or forging watch %)
CREATE OR REPLACE FUNCTION public.record_lesson_playback(
  p_lesson_id UUID,
  p_position_seconds INTEGER,
  p_delta_watched_seconds INTEGER DEFAULT 0
)
RETURNS public.lesson_progress
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_lesson public.course_lessons;
  v_existing public.lesson_progress;
  v_row public.lesson_progress;
  v_elapsed_cap INTEGER;
  v_safe_delta INTEGER;
  v_new_max_watched INTEGER;
  v_safe_pos INTEGER;
  v_pct NUMERIC(5,2);
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF NOT public.is_lesson_unlocked(v_user_id, p_lesson_id) THEN
    RAISE EXCEPTION 'Forbidden: this lesson is locked until the previous day is completed.';
  END IF;

  SELECT * INTO v_lesson FROM public.course_lessons WHERE id = p_lesson_id;
  SELECT * INTO v_existing FROM public.lesson_progress WHERE user_id = v_user_id AND lesson_id = p_lesson_id FOR UPDATE;

  -- Clamp realistic forward watch credit (max 35s per heartbeat + time elapsed)
  IF v_existing.id IS NULL THEN
    v_elapsed_cap := 35;
  ELSE
    v_elapsed_cap := GREATEST(15, LEAST(120, CEIL(EXTRACT(EPOCH FROM (NOW() - v_existing.last_accessed_at)))::integer + 10));
  END IF;

  v_safe_delta := GREATEST(0, LEAST(COALESCE(p_delta_watched_seconds, 0), v_elapsed_cap));
  v_new_max_watched := COALESCE(v_existing.max_watched_seconds, 0) + v_safe_delta;
  v_safe_pos := GREATEST(0, COALESCE(p_position_seconds, 0));

  IF v_lesson.duration_seconds IS NOT NULL AND v_lesson.duration_seconds > 0 THEN
    v_safe_pos := LEAST(v_safe_pos, v_lesson.duration_seconds);
    v_new_max_watched := LEAST(v_new_max_watched, v_lesson.duration_seconds);
    v_pct := LEAST(100.00, ROUND((v_new_max_watched::numeric / v_lesson.duration_seconds::numeric) * 100.0, 2));
  ELSE
    v_pct := COALESCE(v_existing.verified_watch_percentage, 0);
  END IF;

  INSERT INTO public.lesson_progress (
    user_id, course_id, module_id, lesson_id,
    last_position_seconds, max_watched_seconds, verified_watch_percentage,
    completed, last_accessed_at
  ) VALUES (
    v_user_id, v_lesson.course_id, v_lesson.module_id, v_lesson.id,
    v_safe_pos, v_new_max_watched, v_pct,
    false, NOW()
  )
  ON CONFLICT (user_id, lesson_id) DO UPDATE SET
    last_position_seconds = v_safe_pos,
    max_watched_seconds = GREATEST(public.lesson_progress.max_watched_seconds, v_new_max_watched),
    verified_watch_percentage = GREATEST(public.lesson_progress.verified_watch_percentage, v_pct),
    last_accessed_at = NOW()
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

-- Server-validated idempotent lesson completion RPC
CREATE OR REPLACE FUNCTION public.complete_lesson(p_lesson_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_lesson public.course_lessons;
  v_prog public.lesson_progress;
  v_all_done BOOLEAN;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF NOT public.is_lesson_unlocked(v_user_id, p_lesson_id) THEN
    RAISE EXCEPTION 'Forbidden: this lesson is locked until the previous day is completed.';
  END IF;

  SELECT * INTO v_lesson FROM public.course_lessons WHERE id = p_lesson_id;
  SELECT * INTO v_prog FROM public.lesson_progress WHERE user_id = v_user_id AND lesson_id = p_lesson_id FOR UPDATE;

  -- Idempotent return if already completed
  IF v_prog.id IS NOT NULL AND v_prog.completed THEN
    RETURN jsonb_build_object('completed', true, 'already_completed', true, 'lesson_id', p_lesson_id);
  END IF;

  -- Enforce minimum watch percentage when lesson has an uploaded video with duration
  IF v_lesson.lesson_type = 'video' AND v_lesson.duration_seconds IS NOT NULL AND v_lesson.duration_seconds > 0 THEN
    IF COALESCE(v_prog.verified_watch_percentage, 0) < v_lesson.min_watch_percentage THEN
      RAISE EXCEPTION 'Please watch at least %s%% of this lesson before marking it complete (current verified progress: %s%%).',
        v_lesson.min_watch_percentage, ROUND(COALESCE(v_prog.verified_watch_percentage, 0));
    END IF;
  END IF;

  -- Require uploaded video/PDF before allowing completion of video lessons
  IF v_lesson.lesson_type = 'video' AND NULLIF(trim(COALESCE(v_lesson.storage_path, '')), '') IS NULL THEN
    RAISE EXCEPTION 'This lesson video has not been uploaded by the studio yet and cannot be completed.';
  END IF;

  INSERT INTO public.lesson_progress (
    user_id, course_id, module_id, lesson_id,
    last_position_seconds, max_watched_seconds, verified_watch_percentage,
    completed, completed_at, last_accessed_at
  ) VALUES (
    v_user_id, v_lesson.course_id, v_lesson.module_id, v_lesson.id,
    COALESCE(v_prog.last_position_seconds, 0),
    COALESCE(v_prog.max_watched_seconds, 0),
    GREATEST(COALESCE(v_prog.verified_watch_percentage, 0), 100),
    true, NOW(), NOW()
  )
  ON CONFLICT (user_id, lesson_id) DO UPDATE SET
    completed = true,
    completed_at = COALESCE(public.lesson_progress.completed_at, NOW()),
    last_accessed_at = NOW();

  -- Check if all published sequential lessons are now complete
  SELECT NOT EXISTS (
    SELECT 1 FROM public.course_lessons l
    LEFT JOIN public.lesson_progress lp
      ON lp.lesson_id = l.id AND lp.user_id = v_user_id AND lp.completed = true
    WHERE l.course_id = v_lesson.course_id
      AND l.is_published = true
      AND lp.id IS NULL
  ) INTO v_all_done;

  RETURN jsonb_build_object(
    'completed', true,
    'lesson_id', p_lesson_id,
    'course_completed', v_all_done
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 5. COURSE CERTIFICATES (UNIQUE, VERIFIABLE, ADMIN REVOKE/REISSUE + AUDIT)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.course_certificates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  certificate_code TEXT NOT NULL UNIQUE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE RESTRICT,
  student_name TEXT NOT NULL,
  course_title TEXT NOT NULL,
  completion_date DATE NOT NULL DEFAULT CURRENT_DATE,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status TEXT NOT NULL DEFAULT 'valid' CHECK (status IN ('valid', 'revoked')),
  revoked_at TIMESTAMPTZ,
  revoked_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  revocation_reason TEXT,
  reissued_from_id UUID REFERENCES public.course_certificates(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_course_certificates_valid_user_course
  ON public.course_certificates(user_id, course_id) WHERE status = 'valid';
CREATE INDEX IF NOT EXISTS idx_course_certificates_code ON public.course_certificates(certificate_code);

ALTER TABLE public.course_certificates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own certificates" ON public.course_certificates;
CREATE POLICY "Users read own certificates" ON public.course_certificates
  FOR SELECT USING (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Admins manage certificates" ON public.course_certificates;
CREATE POLICY "Admins manage certificates" ON public.course_certificates
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Idempotent student certificate issuance after verified completion of ALL published lessons
CREATE OR REPLACE FUNCTION public.issue_my_course_certificate(p_course_id UUID)
RETURNS public.course_certificates
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_course public.courses;
  v_existing public.course_certificates;
  v_total_lessons INTEGER;
  v_completed_lessons INTEGER;
  v_student_name TEXT;
  v_code TEXT;
  v_cert public.course_certificates;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.course_entitlements
    WHERE user_id = v_user_id AND course_id = p_course_id AND status = 'active'
  ) THEN
    RAISE EXCEPTION 'Forbidden: active course entitlement required.';
  END IF;

  SELECT * INTO v_course FROM public.courses WHERE id = p_course_id;
  IF v_course.id IS NULL THEN
    RAISE EXCEPTION 'Course not found.';
  END IF;

  -- Return existing valid certificate idempotently
  SELECT * INTO v_existing
  FROM public.course_certificates
  WHERE user_id = v_user_id AND course_id = p_course_id AND status = 'valid'
  LIMIT 1;
  IF v_existing.id IS NOT NULL THEN
    RETURN v_existing;
  END IF;

  SELECT COUNT(*) INTO v_total_lessons
  FROM public.course_lessons
  WHERE course_id = p_course_id AND is_published = true;

  IF v_course.course_type = 'video' AND v_total_lessons < 7 THEN
    RAISE EXCEPTION 'Course curriculum is not yet complete (requires 7 published days).';
  END IF;

  IF v_total_lessons = 0 THEN
    RAISE EXCEPTION 'No published lessons exist for this course.';
  END IF;

  SELECT COUNT(*) INTO v_completed_lessons
  FROM public.course_lessons l
  JOIN public.lesson_progress lp
    ON lp.lesson_id = l.id AND lp.user_id = v_user_id AND lp.completed = true
  WHERE l.course_id = p_course_id AND l.is_published = true;

  IF v_completed_lessons < v_total_lessons THEN
    RAISE EXCEPTION 'Complete all % lessons before claiming your certificate (% completed).', v_total_lessons, v_completed_lessons;
  END IF;

  SELECT COALESCE(NULLIF(trim(p.full_name), ''), o.customer_name, 'Valued Student')
  INTO v_student_name
  FROM public.profiles p
  LEFT JOIN LATERAL (
    SELECT customer_name FROM public.course_orders
    WHERE user_id = v_user_id AND course_id = p_course_id AND payment_status = 'approved'
    ORDER BY verified_at DESC NULLS LAST LIMIT 1
  ) o ON true
  WHERE p.id = v_user_id;

  v_code := 'LR-CERT-' || to_char(NOW(), 'YYYYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));

  INSERT INTO public.course_certificates (
    certificate_code, user_id, course_id, student_name, course_title, completion_date, status
  ) VALUES (
    v_code, v_user_id, p_course_id, COALESCE(v_student_name, 'Valued Student'), v_course.title, CURRENT_DATE, 'valid'
  )
  RETURNING * INTO v_cert;

  RETURN v_cert;
END;
$$;

-- Minimal public verification endpoint (reveals NO email, phone, user_id, or order info)
CREATE OR REPLACE FUNCTION public.verify_course_certificate(p_certificate_code TEXT)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_cert public.course_certificates;
BEGIN
  SELECT * INTO v_cert
  FROM public.course_certificates
  WHERE upper(trim(certificate_code)) = upper(trim(COALESCE(p_certificate_code, '')));

  IF v_cert.id IS NULL THEN
    RETURN jsonb_build_object('found', false);
  END IF;

  RETURN jsonb_build_object(
    'found', true,
    'certificate_code', v_cert.certificate_code,
    'student_name', v_cert.student_name,
    'course_title', v_cert.course_title,
    'completion_date', v_cert.completion_date,
    'issued_at', v_cert.issued_at,
    'status', v_cert.status,
    'revoked_at', v_cert.revoked_at
  );
END;
$$;

-- Admin revoke certificate with audit trail
CREATE OR REPLACE FUNCTION public.admin_revoke_certificate(
  p_certificate_id UUID,
  p_reason TEXT
)
RETURNS public.course_certificates
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id UUID := auth.uid();
  v_before public.course_certificates;
  v_after public.course_certificates;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: administrator access required.';
  END IF;

  SELECT * INTO v_before FROM public.course_certificates WHERE id = p_certificate_id FOR UPDATE;
  IF v_before.id IS NULL THEN
    RAISE EXCEPTION 'Certificate not found.';
  END IF;

  UPDATE public.course_certificates
  SET status = 'revoked',
      revoked_at = NOW(),
      revoked_by = v_admin_id,
      revocation_reason = COALESCE(NULLIF(trim(p_reason), ''), 'Revoked by administrator')
  WHERE id = p_certificate_id
  RETURNING * INTO v_after;

  INSERT INTO public.admin_audit_logs (
    actor_id, action, entity_type, entity_id, before_state, after_state, reason
  ) VALUES (
    v_admin_id, 'certificate_revoke', 'course_certificate', p_certificate_id::text,
    jsonb_build_object('status', v_before.status, 'certificate_code', v_before.certificate_code),
    jsonb_build_object('status', v_after.status, 'certificate_code', v_after.certificate_code),
    COALESCE(NULLIF(trim(p_reason), ''), 'Revoked by administrator')
  );

  RETURN v_after;
END;
$$;

-- Admin reissue certificate (revokes prior if valid + creates fresh unique code + audits)
CREATE OR REPLACE FUNCTION public.admin_reissue_certificate(
  p_certificate_id UUID,
  p_student_name TEXT DEFAULT NULL,
  p_reason TEXT DEFAULT 'Certificate reissued by administrator'
)
RETURNS public.course_certificates
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id UUID := auth.uid();
  v_old public.course_certificates;
  v_new_code TEXT;
  v_new public.course_certificates;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: administrator access required.';
  END IF;

  SELECT * INTO v_old FROM public.course_certificates WHERE id = p_certificate_id FOR UPDATE;
  IF v_old.id IS NULL THEN
    RAISE EXCEPTION 'Certificate not found.';
  END IF;

  IF v_old.status = 'valid' THEN
    UPDATE public.course_certificates
    SET status = 'revoked', revoked_at = NOW(), revoked_by = v_admin_id,
        revocation_reason = 'Superseded by reissued certificate'
    WHERE id = v_old.id;
  END IF;

  v_new_code := 'LR-CERT-' || to_char(NOW(), 'YYYYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));

  INSERT INTO public.course_certificates (
    certificate_code, user_id, course_id, student_name, course_title,
    completion_date, status, reissued_from_id
  ) VALUES (
    v_new_code, v_old.user_id, v_old.course_id,
    COALESCE(NULLIF(trim(p_student_name), ''), v_old.student_name),
    v_old.course_title, v_old.completion_date, 'valid', v_old.id
  )
  RETURNING * INTO v_new;

  INSERT INTO public.admin_audit_logs (
    actor_id, action, entity_type, entity_id, before_state, after_state, reason
  ) VALUES (
    v_admin_id, 'certificate_reissue', 'course_certificate', v_new.id::text,
    jsonb_build_object('old_certificate_code', v_old.certificate_code, 'old_status', v_old.status),
    jsonb_build_object('new_certificate_code', v_new.certificate_code, 'student_name', v_new.student_name),
    COALESCE(NULLIF(trim(p_reason), ''), 'Certificate reissued by administrator')
  );

  RETURN v_new;
END;
$$;

-- Realtime additions (safe & idempotent)
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.course_certificates;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.inventory_movements;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

NOTIFY pgrst, 'reload schema';
