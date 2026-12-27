-- ============================================================================
-- LENO-RAA — SECURE VIDEO PUBLISHING & SUBSCRIBER-ONLY CONTENT ACCESS
-- Date: 2026-12-27
-- Safe, backward-compatible migration:
--   1. Adds explicit 'unverified' status to video_validation_status CHECK
--      so verified vs unverified (missing API key) vs error are strictly distinct.
--   2. Masks raw pdf_storage_path, storage_path, provider_asset_id, and provider_url
--      in get_course_learning_manifest so paid URLs/paths are never leaked directly.
--   3. Preserves all existing orders, entitlements, progress, and certificates.
-- ============================================================================

-- 1. Update CHECK constraint on course_lessons.video_validation_status
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.course_lessons'::regclass
      AND conname = 'course_lessons_video_validation_status_check'
  ) THEN
    ALTER TABLE public.course_lessons
      DROP CONSTRAINT course_lessons_video_validation_status_check;
  END IF;

  ALTER TABLE public.course_lessons
    ADD CONSTRAINT course_lessons_video_validation_status_check
    CHECK (video_validation_status IN ('unconfigured', 'pending', 'unverified', 'valid', 'warning', 'error'));
END $$;

-- 2. Harden get_course_learning_manifest: NEVER expose raw storage paths or provider URLs
--    to students (media playback goes through /api/academy/playback-token & /api/academy/pdf-stream).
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
  v_course_safe JSONB;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object('has_access', false, 'reason', 'unauthenticated');
  END IF;

  SELECT * INTO v_course FROM public.courses WHERE id = p_course_id;
  IF v_course.id IS NULL THEN
    RETURN jsonb_build_object('has_access', false, 'reason', 'not_found');
  END IF;

  v_course_safe := (to_jsonb(v_course) - 'pdf_storage_path') || jsonb_build_object(
    'has_pdf_document', NULLIF(trim(COALESCE(v_course.pdf_storage_path, '')), '') IS NOT NULL
  );

  v_has_access := public.has_course_entitlement(v_course.id);
  IF NOT v_has_access THEN
    RETURN jsonb_build_object(
      'has_access', false,
      'reason', 'no_entitlement',
      'course', v_course_safe
    );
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
      'has_media', (
        NULLIF(trim(COALESCE(l.storage_path, '')), '') IS NOT NULL
        OR NULLIF(trim(COALESCE(l.provider_asset_id, '')), '') IS NOT NULL
      ),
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
    'course', v_course_safe,
    'modules', v_modules,
    'lessons', v_lessons,
    'progress', v_progress,
    'certificate', v_cert
  );
END;
$$;

-- 3. Ensure private buckets stay non-public
UPDATE storage.buckets
SET public = false
WHERE id IN ('course-media-private', 'course-payment-proofs');

NOTIFY pgrst, 'reload schema';
