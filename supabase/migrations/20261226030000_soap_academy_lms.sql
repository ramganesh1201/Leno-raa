-- ============================================================================
-- LENO-RAA SOAP ACADEMY LMS – SAFE, ADDITIVE SUPABASE MIGRATION
-- Does NOT alter or delete any existing e-commerce tables or records.
-- ============================================================================

-- Helper: reliable server-side admin check (reuses existing profiles.role)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  );
$$;

-- 1. COURSES
CREATE TABLE IF NOT EXISTS public.courses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  subtitle TEXT,
  description TEXT NOT NULL DEFAULT '',
  course_type TEXT NOT NULL CHECK (course_type IN ('video', 'pdf')),
  price NUMERIC(10, 2) NOT NULL CHECK (price > 0),
  cover_image TEXT,
  preview_url TEXT,
  learning_outcomes JSONB NOT NULL DEFAULT '[]'::jsonb,
  benefits JSONB NOT NULL DEFAULT '[]'::jsonb,
  duration_label TEXT, -- NULL unless actual duration data is provided
  pdf_storage_path TEXT, -- Private bucket path for PDF course deliverable
  is_published BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. COURSE MODULES
CREATE TABLE IF NOT EXISTS public.course_modules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_published BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_course_modules_course_id ON public.course_modules(course_id, sort_order);

-- 3. COURSE LESSONS
CREATE TABLE IF NOT EXISTS public.course_lessons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  module_id UUID NOT NULL REFERENCES public.course_modules(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  lesson_type TEXT NOT NULL CHECK (lesson_type IN ('video', 'pdf', 'resource')),
  storage_path TEXT, -- Private bucket object path (NEVER exposed publicly)
  duration_seconds INTEGER, -- NULL unless actual video duration is known
  attachments JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_preview BOOLEAN NOT NULL DEFAULT false,
  is_published BOOLEAN NOT NULL DEFAULT false,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_course_lessons_module_id ON public.course_lessons(module_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_course_lessons_course_id ON public.course_lessons(course_id);

-- 4. COURSE ORDERS
CREATE TABLE IF NOT EXISTS public.course_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number TEXT NOT NULL UNIQUE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE RESTRICT,
  customer_name TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  customer_phone TEXT,
  amount NUMERIC(10, 2) NOT NULL CHECK (amount > 0),
  payment_method TEXT NOT NULL DEFAULT 'UPI_QR',
  payment_status TEXT NOT NULL DEFAULT 'awaiting_payment'
    CHECK (payment_status IN ('awaiting_payment', 'submitted', 'approved', 'rejected', 'cancelled', 'refunded')),
  verified_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  verified_at TIMESTAMPTZ,
  rejection_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_course_orders_user_id ON public.course_orders(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_course_orders_course_id ON public.course_orders(course_id);
CREATE INDEX IF NOT EXISTS idx_course_orders_status ON public.course_orders(payment_status, created_at DESC);

-- 5. COURSE PAYMENTS (screenshot + UPI reference submissions)
CREATE TABLE IF NOT EXISTS public.course_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.course_orders(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  amount NUMERIC(10, 2) NOT NULL CHECK (amount > 0),
  utr_reference TEXT NOT NULL,
  screenshot_path TEXT NOT NULL, -- Private bucket path in course-payment-proofs
  status TEXT NOT NULL DEFAULT 'submitted'
    CHECK (status IN ('submitted', 'approved', 'rejected')),
  reviewed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  rejection_reason TEXT,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_course_payments_order_id ON public.course_payments(order_id, submitted_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS uq_course_payments_active_submission
  ON public.course_payments(order_id) WHERE status = 'submitted';

-- 6. COURSE ENTITLEMENTS (strict per-user, per-course access control)
CREATE TABLE IF NOT EXISTS public.course_entitlements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE RESTRICT,
  order_id UUID REFERENCES public.course_orders(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'suspended', 'revoked')),
  granted_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  granted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, course_id)
);
CREATE INDEX IF NOT EXISTS idx_course_entitlements_user ON public.course_entitlements(user_id, status);

-- 7. LESSON PROGRESS
CREATE TABLE IF NOT EXISTS public.lesson_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  module_id UUID NOT NULL REFERENCES public.course_modules(id) ON DELETE CASCADE,
  lesson_id UUID NOT NULL REFERENCES public.course_lessons(id) ON DELETE CASCADE,
  last_position_seconds INTEGER NOT NULL DEFAULT 0 CHECK (last_position_seconds >= 0),
  completed BOOLEAN NOT NULL DEFAULT false,
  completed_at TIMESTAMPTZ,
  last_accessed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, lesson_id)
);
CREATE INDEX IF NOT EXISTS idx_lesson_progress_user_course ON public.lesson_progress(user_id, course_id);

-- 8. ADMIN NOTIFICATIONS (strictly admin-only)
CREATE TABLE IF NOT EXISTS public.admin_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  order_id UUID REFERENCES public.course_orders(id) ON DELETE CASCADE,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_read BOOLEAN NOT NULL DEFAULT false,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_admin_notifications_unread ON public.admin_notifications(is_read, created_at DESC);

-- Helper: check if current user holds an active entitlement for a course
CREATE OR REPLACE FUNCTION public.has_course_entitlement(p_course_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_admin() OR EXISTS (
    SELECT 1
    FROM public.course_entitlements
    WHERE user_id = auth.uid()
      AND course_id = p_course_id
      AND status = 'active'
  );
$$;

-- ============================================================================
-- SEED EXACTLY TWO INITIAL PAID COURSES (NO INVENTED LESSONS/DURATIONS)
-- ============================================================================
INSERT INTO public.courses (
  id, slug, title, subtitle, description, course_type, price,
  learning_outcomes, benefits, duration_label, is_published, sort_order
)
VALUES
  (
    'a1000000-0000-4000-8000-000000000001',
    'complete-soap-making-video-course',
    'Complete Soap Making Video Course',
    'Step-by-step guided video learning from Leno-Raa',
    'A structured video-based soap making course by Leno-Raa. Course modules and uploaded videos become accessible immediately once your enrollment payment is verified by our team.',
    'video',
    2500.00,
    '["Structured video-based learning modules", "Guided access with resume-playback progress tracking", "Lifetime learning portal access inside My Learning after verification"]'::jsonb,
    '["Learn directly through recorded Leno-Raa lessons", "Track completed lessons across devices", "Dedicated support for enrolled students"]'::jsonb,
    NULL,
    true,
    1
  ),
  (
    'a1000000-0000-4000-8000-000000000002',
    'soap-making-pdf-course',
    'Soap Making PDF Course',
    'Comprehensive digital reference manual from Leno-Raa',
    'A digital PDF-based soap making course by Leno-Raa. View inside your private PDF reader or download your authorized copy inside My Learning once your payment is verified.',
    'pdf',
    1400.00,
    '["Structured digital PDF learning guide", "Private in-app reader and authorized temporary download links", "Access stored securely inside My Learning"]'::jsonb,
    '["Read at your own pace on mobile, tablet, or desktop", "Private protected document delivery", "Dedicated support for enrolled students"]'::jsonb,
    NULL,
    true,
    2
  )
ON CONFLICT (slug) DO UPDATE SET
  price = EXCLUDED.price,
  course_type = EXCLUDED.course_type,
  updated_at = NOW();

-- ============================================================================
-- ROW LEVEL SECURITY POLICIES
-- ============================================================================
ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_modules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_lessons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_entitlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lesson_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_notifications ENABLE ROW LEVEL SECURITY;

-- courses
DROP POLICY IF EXISTS "Public read published courses" ON public.courses;
CREATE POLICY "Public read published courses" ON public.courses
  FOR SELECT USING (is_published = true OR public.is_admin());

DROP POLICY IF EXISTS "Admins manage courses" ON public.courses;
CREATE POLICY "Admins manage courses" ON public.courses
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- course_modules (titles visible on published courses; admin manages all)
DROP POLICY IF EXISTS "Public read published modules" ON public.course_modules;
CREATE POLICY "Public read published modules" ON public.course_modules
  FOR SELECT USING (
    public.is_admin() OR (
      is_published = true AND EXISTS (
        SELECT 1 FROM public.courses c WHERE c.id = course_id AND c.is_published = true
      )
    )
  );

DROP POLICY IF EXISTS "Admins manage modules" ON public.course_modules;
CREATE POLICY "Admins manage modules" ON public.course_modules
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- course_lessons (only entitled users or admins see protected lesson rows; preview rows are visible)
DROP POLICY IF EXISTS "Authorized read lessons" ON public.course_lessons;
CREATE POLICY "Authorized read lessons" ON public.course_lessons
  FOR SELECT USING (
    public.is_admin()
    OR (is_published = true AND is_preview = true)
    OR (is_published = true AND public.has_course_entitlement(course_id))
  );

DROP POLICY IF EXISTS "Admins manage lessons" ON public.course_lessons;
CREATE POLICY "Admins manage lessons" ON public.course_lessons
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- course_orders (users read own only; writes go through SECURITY DEFINER RPCs)
DROP POLICY IF EXISTS "Users read own course orders" ON public.course_orders;
CREATE POLICY "Users read own course orders" ON public.course_orders
  FOR SELECT USING (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Admins manage course orders" ON public.course_orders;
CREATE POLICY "Admins manage course orders" ON public.course_orders
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- course_payments (users read own only; writes go through RPCs)
DROP POLICY IF EXISTS "Users read own course payments" ON public.course_payments;
CREATE POLICY "Users read own course payments" ON public.course_payments
  FOR SELECT USING (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Admins manage course payments" ON public.course_payments;
CREATE POLICY "Admins manage course payments" ON public.course_payments
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- course_entitlements (users read own only; customers can NEVER insert/update/approve)
DROP POLICY IF EXISTS "Users read own entitlements" ON public.course_entitlements;
CREATE POLICY "Users read own entitlements" ON public.course_entitlements
  FOR SELECT USING (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Admins manage entitlements" ON public.course_entitlements;
CREATE POLICY "Admins manage entitlements" ON public.course_entitlements
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- lesson_progress (strictly own records AND must hold active entitlement)
DROP POLICY IF EXISTS "Users read own lesson progress" ON public.lesson_progress;
CREATE POLICY "Users read own lesson progress" ON public.lesson_progress
  FOR SELECT USING (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Users upsert own entitled progress" ON public.lesson_progress;
CREATE POLICY "Users upsert own entitled progress" ON public.lesson_progress
  FOR INSERT WITH CHECK (user_id = auth.uid() AND public.has_course_entitlement(course_id));

DROP POLICY IF EXISTS "Users update own entitled progress" ON public.lesson_progress;
CREATE POLICY "Users update own entitled progress" ON public.lesson_progress
  FOR UPDATE USING (user_id = auth.uid() AND public.has_course_entitlement(course_id))
  WITH CHECK (user_id = auth.uid() AND public.has_course_entitlement(course_id));

-- admin_notifications (strictly admin-only)
DROP POLICY IF EXISTS "Only admins read admin notifications" ON public.admin_notifications;
CREATE POLICY "Only admins read admin notifications" ON public.admin_notifications
  FOR SELECT USING (public.is_admin());

DROP POLICY IF EXISTS "Only admins update admin notifications" ON public.admin_notifications;
CREATE POLICY "Only admins update admin notifications" ON public.admin_notifications
  FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());

-- ============================================================================
-- ATOMIC, SERVER-VALIDATED POSTGRESQL RPCs
-- ============================================================================

-- A. Create Course Order (uses authoritative courses.price; prevents duplicate active/pending)
CREATE OR REPLACE FUNCTION public.create_course_order(
  p_course_id UUID,
  p_customer_name TEXT,
  p_customer_email TEXT,
  p_customer_phone TEXT DEFAULT NULL
)
RETURNS public.course_orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_course public.courses;
  v_existing public.course_orders;
  v_order public.course_orders;
  v_order_number TEXT;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required to enroll in a course.';
  END IF;

  SELECT * INTO v_course FROM public.courses WHERE id = p_course_id AND is_published = true;
  IF v_course.id IS NULL THEN
    RAISE EXCEPTION 'Course not found or not currently published.';
  END IF;

  -- Block purchase if user already has active entitlement
  IF EXISTS (
    SELECT 1 FROM public.course_entitlements
    WHERE user_id = v_user_id AND course_id = p_course_id AND status = 'active'
  ) THEN
    RAISE EXCEPTION 'You already have active access to this course.';
  END IF;

  -- Reuse existing open order instead of creating duplicates
  SELECT * INTO v_existing
  FROM public.course_orders
  WHERE user_id = v_user_id
    AND course_id = p_course_id
    AND payment_status IN ('awaiting_payment', 'submitted')
  ORDER BY created_at DESC
  LIMIT 1;

  IF v_existing.id IS NOT NULL THEN
    RETURN v_existing;
  END IF;

  v_order_number := 'ACAD-' || to_char(NOW(), 'YYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));

  INSERT INTO public.course_orders (
    order_number, user_id, course_id, customer_name, customer_email, customer_phone,
    amount, payment_method, payment_status
  ) VALUES (
    v_order_number,
    v_user_id,
    v_course.id,
    COALESCE(NULLIF(trim(p_customer_name), ''), 'Student'),
    trim(p_customer_email),
    NULLIF(trim(COALESCE(p_customer_phone, '')), ''),
    v_course.price,
    'UPI_QR',
    'awaiting_payment'
  )
  RETURNING * INTO v_order;

  RETURN v_order;
END;
$$;

-- B. Submit Course Payment Proof (records submission + creates real-time admin notification)
CREATE OR REPLACE FUNCTION public.submit_course_payment(
  p_order_id UUID,
  p_utr_reference TEXT,
  p_screenshot_path TEXT
)
RETURNS public.course_payments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_order public.course_orders;
  v_course public.courses;
  v_payment public.course_payments;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF NULLIF(trim(COALESCE(p_utr_reference, '')), '') IS NULL THEN
    RAISE EXCEPTION 'UPI transaction / reference ID is required.';
  END IF;

  IF NULLIF(trim(COALESCE(p_screenshot_path, '')), '') IS NULL THEN
    RAISE EXCEPTION 'Payment screenshot upload is required.';
  END IF;

  SELECT * INTO v_order FROM public.course_orders WHERE id = p_order_id FOR UPDATE;
  IF v_order.id IS NULL OR v_order.user_id <> v_user_id THEN
    RAISE EXCEPTION 'Order not found.';
  END IF;

  IF v_order.payment_status = 'approved' THEN
    RAISE EXCEPTION 'This order has already been approved.';
  END IF;

  IF v_order.payment_status = 'submitted' THEN
    RAISE EXCEPTION 'Payment proof has already been submitted and is under verification.';
  END IF;

  SELECT * INTO v_course FROM public.courses WHERE id = v_order.course_id;

  INSERT INTO public.course_payments (
    order_id, user_id, amount, utr_reference, screenshot_path, status
  ) VALUES (
    v_order.id, v_user_id, v_order.amount, trim(p_utr_reference), trim(p_screenshot_path), 'submitted'
  )
  RETURNING * INTO v_payment;

  UPDATE public.course_orders
  SET payment_status = 'submitted', rejection_reason = NULL, updated_at = NOW()
  WHERE id = v_order.id;

  INSERT INTO public.admin_notifications (
    event_type, title, message, order_id, metadata
  ) VALUES (
    'course_payment_submitted',
    'New Course Payment Submitted',
    format('%s submitted ₹%s for %s (Ref: %s)', v_order.customer_name, v_order.amount, v_course.title, trim(p_utr_reference)),
    v_order.id,
    jsonb_build_object(
      'order_number', v_order.order_number,
      'customer_name', v_order.customer_name,
      'customer_email', v_order.customer_email,
      'customer_phone', v_order.customer_phone,
      'course_title', v_course.title,
      'course_type', v_course.course_type,
      'amount', v_order.amount,
      'utr_reference', trim(p_utr_reference),
      'screenshot_path', trim(p_screenshot_path),
      'submitted_at', NOW()
    )
  );

  INSERT INTO public.notifications (user_id, title, message)
  VALUES (
    v_user_id,
    'Course Payment Under Verification',
    format('Your payment for %s (Order %s) has been submitted. Access will be activated after verification.', v_course.title, v_order.order_number)
  );

  RETURN v_payment;
END;
$$;

-- C. Atomic Admin Payment Approval / Rejection + Automatic Course Entitlement
CREATE OR REPLACE FUNCTION public.admin_review_course_payment(
  p_order_id UUID,
  p_payment_id UUID,
  p_decision TEXT,
  p_rejection_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id UUID := auth.uid();
  v_order public.course_orders;
  v_payment public.course_payments;
  v_course public.courses;
  v_entitlement_id UUID;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: administrator access required.';
  END IF;

  IF p_decision NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Invalid decision. Must be approved or rejected.';
  END IF;

  SELECT * INTO v_order FROM public.course_orders WHERE id = p_order_id FOR UPDATE;
  IF v_order.id IS NULL THEN
    RAISE EXCEPTION 'Course order not found.';
  END IF;

  SELECT * INTO v_payment FROM public.course_payments WHERE id = p_payment_id AND order_id = p_order_id FOR UPDATE;
  IF v_payment.id IS NULL THEN
    RAISE EXCEPTION 'Payment submission not found.';
  END IF;

  IF v_payment.status <> 'submitted' THEN
    RAISE EXCEPTION 'This payment submission has already been reviewed.';
  END IF;

  SELECT * INTO v_course FROM public.courses WHERE id = v_order.course_id;
  IF v_course.id IS NULL THEN
    RAISE EXCEPTION 'Associated course not found.';
  END IF;

  IF p_decision = 'approved' THEN
    IF v_order.amount <> v_course.price OR v_payment.amount <> v_course.price THEN
      RAISE EXCEPTION 'Amount mismatch: order/payment amount does not match course price.';
    END IF;

    UPDATE public.course_payments
    SET status = 'approved', reviewed_by = v_admin_id, reviewed_at = NOW(), rejection_reason = NULL
    WHERE id = v_payment.id;

    UPDATE public.course_orders
    SET payment_status = 'approved', verified_by = v_admin_id, verified_at = NOW(), rejection_reason = NULL, updated_at = NOW()
    WHERE id = v_order.id;

    -- Idempotent per-(user_id, course_id) entitlement activation
    INSERT INTO public.course_entitlements (user_id, course_id, order_id, status, granted_by, granted_at, updated_at)
    VALUES (v_order.user_id, v_order.course_id, v_order.id, 'active', v_admin_id, NOW(), NOW())
    ON CONFLICT (user_id, course_id) DO UPDATE
    SET status = 'active', order_id = EXCLUDED.order_id, granted_by = EXCLUDED.granted_by, updated_at = NOW()
    RETURNING id INTO v_entitlement_id;

    INSERT INTO public.notifications (user_id, title, message)
    VALUES (
      v_order.user_id,
      'Course Access Activated',
      format('Your payment for %s (%s) has been verified! Open My Learning to start.', v_course.title, v_order.order_number)
    );

    RETURN jsonb_build_object(
      'status', 'approved',
      'order_id', v_order.id,
      'entitlement_id', v_entitlement_id
    );
  ELSE
    UPDATE public.course_payments
    SET status = 'rejected', reviewed_by = v_admin_id, reviewed_at = NOW(),
        rejection_reason = COALESCE(NULLIF(trim(p_rejection_reason), ''), 'Payment could not be verified.')
    WHERE id = v_payment.id;

    UPDATE public.course_orders
    SET payment_status = 'rejected', verified_by = v_admin_id, verified_at = NOW(),
        rejection_reason = COALESCE(NULLIF(trim(p_rejection_reason), ''), 'Payment could not be verified.'),
        updated_at = NOW()
    WHERE id = v_order.id;

    INSERT INTO public.notifications (user_id, title, message)
    VALUES (
      v_order.user_id,
      'Course Payment Could Not Be Verified',
      format('Your payment for %s (%s) was rejected. Reason: %s', v_course.title, v_order.order_number, COALESCE(NULLIF(trim(p_rejection_reason), ''), 'Payment could not be verified.'))
    );

    RETURN jsonb_build_object(
      'status', 'rejected',
      'order_id', v_order.id
    );
  END IF;
END;
$$;

-- D. Admin suspend/revoke/reactivate entitlement
CREATE OR REPLACE FUNCTION public.admin_set_entitlement_status(
  p_entitlement_id UUID,
  p_status TEXT
)
RETURNS public.course_entitlements
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.course_entitlements;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: administrator access required.';
  END IF;
  IF p_status NOT IN ('active', 'suspended', 'revoked') THEN
    RAISE EXCEPTION 'Invalid entitlement status.';
  END IF;

  UPDATE public.course_entitlements
  SET status = p_status, updated_at = NOW()
  WHERE id = p_entitlement_id
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

-- ============================================================================
-- PRIVATE STORAGE BUCKETS (payment proofs + course videos/PDFs)
-- ============================================================================
INSERT INTO storage.buckets (id, name, public)
VALUES
  ('course-payment-proofs', 'course-payment-proofs', false),
  ('course-media-private', 'course-media-private', false)
ON CONFLICT (id) DO UPDATE SET public = false;

-- Storage policies: course-payment-proofs
DROP POLICY IF EXISTS "Users upload own course payment proof" ON storage.objects;
CREATE POLICY "Users upload own course payment proof" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'course-payment-proofs'
    AND auth.role() = 'authenticated'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Users or admins read course payment proof" ON storage.objects;
CREATE POLICY "Users or admins read course payment proof" ON storage.objects
  FOR SELECT USING (
    bucket_id = 'course-payment-proofs'
    AND (
      public.is_admin()
      OR (storage.foldername(name))[1] = auth.uid()::text
    )
  );

-- Storage policies: course-media-private (path convention: <course_id>/<file>)
DROP POLICY IF EXISTS "Admins manage private course media" ON storage.objects;
CREATE POLICY "Admins manage private course media" ON storage.objects
  FOR ALL USING (bucket_id = 'course-media-private' AND public.is_admin())
  WITH CHECK (bucket_id = 'course-media-private' AND public.is_admin());

DROP POLICY IF EXISTS "Entitled students read private course media" ON storage.objects;
CREATE POLICY "Entitled students read private course media" ON storage.objects
  FOR SELECT USING (
    bucket_id = 'course-media-private'
    AND (
      public.is_admin()
      OR EXISTS (
        SELECT 1 FROM public.course_entitlements e
        WHERE e.user_id = auth.uid()
          AND e.status = 'active'
          AND e.course_id::text = (storage.foldername(name))[1]
      )
    )
  );

-- Realtime publication (safe idempotent adds)
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.course_orders;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.course_payments;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.course_entitlements;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.admin_notifications;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

NOTIFY pgrst, 'reload schema';
