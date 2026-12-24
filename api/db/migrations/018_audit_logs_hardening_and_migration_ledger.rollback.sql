-- Rollback for 018_audit_logs_hardening_and_migration_ledger.sql
-- WARNING: Restoring mutable grants on audit_logs lowers security posture.
BEGIN;

DROP TABLE IF EXISTS public.schema_migrations;

DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON public.audit_logs;
DROP FUNCTION IF EXISTS public.prevent_audit_logs_mutation();

DROP POLICY IF EXISTS mfc_app_role_audit_select ON public.audit_logs;
DROP POLICY IF EXISTS mfc_app_role_audit_insert ON public.audit_logs;
DROP POLICY IF EXISTS mfc_app_role_all ON public.audit_logs;
CREATE POLICY mfc_app_role_all ON public.audit_logs
  FOR ALL TO mfc_app_role USING (TRUE) WITH CHECK (TRUE);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.audit_logs TO mfc_app_role;

COMMIT;
