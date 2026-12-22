-- MFC V1 Rollback Script: 008_database_privilege_hardening.sql
-- Removes mfc_app_role policies (keeps role revocations conservative; restore Supabase defaults manually if ever needed).

BEGIN;

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOR tbl IN
    SELECT tablename FROM pg_tables WHERE schemaname = 'public'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS mfc_app_role_all ON public.%I', tbl);
    EXECUTE format('DROP POLICY IF EXISTS mfc_app_role_audit_select ON public.%I', tbl);
    EXECUTE format('DROP POLICY IF EXISTS mfc_app_role_audit_insert ON public.%I', tbl);
  END LOOP;
END $$;

COMMIT;
