# Rollback Plan — `20261227010000_video_hosting_and_inventory_audit.sql`

```sql
-- 1. Optional drop of playback diagnostics table
-- DROP TABLE IF EXISTS public.course_playback_diagnostics;

-- 2. Restore previous course_lessons columns if needed (ONLY if unused)
-- ALTER TABLE public.course_lessons
--   DROP COLUMN IF EXISTS video_metadata,
--   DROP COLUMN IF EXISTS video_last_validated_at,
--   DROP COLUMN IF EXISTS video_validation_message,
--   DROP COLUMN IF EXISTS video_validation_status,
--   DROP COLUMN IF EXISTS provider_url,
--   DROP COLUMN IF EXISTS provider_asset_id,
--   DROP COLUMN IF EXISTS video_provider;

NOTIFY pgrst, 'reload schema';
```
