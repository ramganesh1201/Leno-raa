# Rollback Plan — `20261227020000_academy_secure_video_pdf.sql`

```sql
-- 1. Convert any 'unverified' rows back to 'warning' before narrowing CHECK constraint
UPDATE public.course_lessons
SET video_validation_status = 'warning'
WHERE video_validation_status = 'unverified';

ALTER TABLE public.course_lessons
  DROP CONSTRAINT IF EXISTS course_lessons_video_validation_status_check;

ALTER TABLE public.course_lessons
  ADD CONSTRAINT course_lessons_video_validation_status_check
  CHECK (video_validation_status IN ('unconfigured', 'pending', 'valid', 'warning', 'error'));

NOTIFY pgrst, 'reload schema';
```
