# Rollback Plan — `20261227000000_safe_production_upgrade.sql`

> Run only if you need to revert the upgrade cleanly without deleting existing orders, payments, or customer accounts.

```sql
-- 1. Drop new RPCs
DROP FUNCTION IF EXISTS public.admin_reissue_certificate(UUID, TEXT, TEXT);
DROP FUNCTION IF EXISTS public.admin_revoke_certificate(UUID, TEXT);
DROP FUNCTION IF EXISTS public.verify_course_certificate(TEXT);
DROP FUNCTION IF EXISTS public.issue_my_course_certificate(UUID);
DROP FUNCTION IF EXISTS public.complete_lesson(UUID);
DROP FUNCTION IF EXISTS public.record_lesson_playback(UUID, INTEGER, INTEGER);
DROP FUNCTION IF EXISTS public.get_course_learning_manifest(UUID);
DROP FUNCTION IF EXISTS public.is_lesson_unlocked(UUID, UUID);
DROP FUNCTION IF EXISTS public.admin_adjust_product_stock(UUID, INTEGER, TEXT, TEXT);

-- 2. Restore original lesson & progress RLS policies from 20261226030000
DROP POLICY IF EXISTS "Authorized read lessons" ON public.course_lessons;
CREATE POLICY "Authorized read lessons" ON public.course_lessons
  FOR SELECT USING (
    public.is_admin()
    OR (is_published = true AND is_preview = true)
    OR (is_published = true AND public.has_course_entitlement(course_id))
  );

-- 3. Optional table drops (ONLY if no certificates/audit data need retention)
-- DROP TABLE IF EXISTS public.course_certificates;
-- DROP TABLE IF EXISTS public.inventory_movements;
-- DROP TABLE IF EXISTS public.admin_audit_logs;

-- 4. Optional Aloe Vera Gel weight revert
-- UPDATE public.products
-- SET ui_metadata = ui_metadata - 'weight'
-- WHERE id = '5175244d-6a5f-4e55-bc36-8d4f3f4e4ae2';

NOTIFY pgrst, 'reload schema';
```
