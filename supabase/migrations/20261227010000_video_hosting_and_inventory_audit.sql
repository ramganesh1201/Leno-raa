-- ============================================================================
-- LENO-RAA — PROVIDER-INDEPENDENT VIDEO HOSTING & PLAYBACK DIAGNOSTICS
-- Date: 2026-12-27
-- Safe, additive migration extending public.course_lessons for:
--   - Google Drive (file ID + validation status + honest warnings)
--   - Cloudflare Stream (asset UID + adaptive bitrate streaming metadata)
--   - Supabase Private Storage (optional legacy fallback)
--
-- Does NOT require uploading large video binaries to Supabase Storage.
-- Replacing a video does NOT delete student lesson_progress records.
-- ============================================================================

ALTER TABLE public.course_lessons
  ADD COLUMN IF NOT EXISTS video_provider TEXT NOT NULL DEFAULT 'google_drive'
    CHECK (video_provider IN ('google_drive', 'cloudflare_stream', 'supabase_private')),
  ADD COLUMN IF NOT EXISTS provider_asset_id TEXT,
  ADD COLUMN IF NOT EXISTS provider_url TEXT,
  ADD COLUMN IF NOT EXISTS video_validation_status TEXT NOT NULL DEFAULT 'unconfigured'
    CHECK (video_validation_status IN ('unconfigured', 'pending', 'valid', 'warning', 'error')),
  ADD COLUMN IF NOT EXISTS video_validation_message TEXT,
  ADD COLUMN IF NOT EXISTS video_last_validated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS video_metadata JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS idx_course_lessons_provider
  ON public.course_lessons(video_provider, video_validation_status);

-- Safe playback diagnostics table (NO secrets, tokens, or signed URLs stored)
CREATE TABLE IF NOT EXISTS public.course_playback_diagnostics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  course_id UUID REFERENCES public.courses(id) ON DELETE CASCADE,
  lesson_id UUID REFERENCES public.course_lessons(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  error_code TEXT,
  error_message TEXT,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_playback_diagnostics_lesson
  ON public.course_playback_diagnostics(lesson_id, created_at DESC);

ALTER TABLE public.course_playback_diagnostics ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users insert own playback diagnostics" ON public.course_playback_diagnostics;
CREATE POLICY "Users insert own playback diagnostics" ON public.course_playback_diagnostics
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Admins read playback diagnostics" ON public.course_playback_diagnostics;
CREATE POLICY "Admins read playback diagnostics" ON public.course_playback_diagnostics
  FOR SELECT USING (public.is_admin());

-- Update manifest RPC: expose video provider fields ONLY for unlocked lessons!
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
      'video_provider', l.video_provider,
      'video_validation_status', l.video_validation_status,
      'is_unlocked', public.is_lesson_unlocked(v_user_id, l.id),
      'storage_path', CASE WHEN public.is_lesson_unlocked(v_user_id, l.id) THEN l.storage_path ELSE NULL END,
      'provider_asset_id', CASE WHEN public.is_lesson_unlocked(v_user_id, l.id) THEN l.provider_asset_id ELSE NULL END,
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

-- Update complete_lesson RPC to support provider-hosted videos (Google Drive / Cloudflare Stream)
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
  v_has_media BOOLEAN;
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

  IF v_prog.id IS NOT NULL AND v_prog.completed THEN
    RETURN jsonb_build_object('completed', true, 'already_completed', true, 'lesson_id', p_lesson_id);
  END IF;

  v_has_media := (
    NULLIF(trim(COALESCE(v_lesson.storage_path, '')), '') IS NOT NULL
    OR NULLIF(trim(COALESCE(v_lesson.provider_asset_id, '')), '') IS NOT NULL
  );

  IF v_lesson.lesson_type = 'video' AND NOT v_has_media THEN
    RAISE EXCEPTION 'This lesson video has not been configured by the studio yet and cannot be completed.';
  END IF;

  -- Enforce minimum watch percentage when lesson uses direct/adaptive playback with verified duration
  IF v_lesson.lesson_type = 'video'
     AND v_lesson.video_provider = 'supabase_private'
     AND v_lesson.duration_seconds IS NOT NULL
     AND v_lesson.duration_seconds > 0 THEN
    IF COALESCE(v_prog.verified_watch_percentage, 0) < v_lesson.min_watch_percentage THEN
      RAISE EXCEPTION 'Please watch at least %s%% of this lesson before marking it complete (current verified progress: %s%%).',
        v_lesson.min_watch_percentage, ROUND(COALESCE(v_prog.verified_watch_percentage, 0));
    END IF;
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

NOTIFY pgrst, 'reload schema';
