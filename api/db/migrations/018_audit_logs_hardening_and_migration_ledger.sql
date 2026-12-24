-- MFC V1 Migration: 018_audit_logs_hardening_and_migration_ledger.sql
--
-- Additive, idempotent migration addressing approved Batch 20 gaps:
--   - DB-GAP-008: Harden legacy `audit_logs` to append-only (SELECT, INSERT only for
--                 mfc_app_role + immutability trigger blocking UPDATE/DELETE).
--                 Preserves all existing rows and meaning.
--   - DB-GAP-013: Add `schema_migrations` ledger table (migration-role only;
--                 no access for anon, authenticated, or mfc_app_role).

BEGIN;

-- 1. DB-GAP-008: Legacy audit_logs immutability trigger & least-privilege grants
CREATE OR REPLACE FUNCTION public.prevent_audit_logs_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only and immutable';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON public.audit_logs;
CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_audit_logs_mutation();

REVOKE EXECUTE ON FUNCTION public.prevent_audit_logs_mutation() FROM PUBLIC;

REVOKE ALL ON TABLE public.audit_logs FROM mfc_app_role;
GRANT SELECT, INSERT ON TABLE public.audit_logs TO mfc_app_role;

DROP POLICY IF EXISTS mfc_app_role_all ON public.audit_logs;
DROP POLICY IF EXISTS mfc_app_role_audit_select ON public.audit_logs;
DROP POLICY IF EXISTS mfc_app_role_audit_insert ON public.audit_logs;

CREATE POLICY mfc_app_role_audit_select ON public.audit_logs
  FOR SELECT TO mfc_app_role USING (TRUE);
CREATE POLICY mfc_app_role_audit_insert ON public.audit_logs
  FOR INSERT TO mfc_app_role WITH CHECK (TRUE);

-- 2. DB-GAP-013: Migration ledger table (migration-owner only)
CREATE TABLE IF NOT EXISTS public.schema_migrations (
  version TEXT PRIMARY KEY,
  filename TEXT NOT NULL UNIQUE,
  checksum TEXT NOT NULL CHECK (checksum ~ '^[0-9a-f]{64}$'),
  status TEXT NOT NULL DEFAULT 'applied' CHECK (status IN ('applied', 'failed')),
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.schema_migrations ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.schema_migrations FROM mfc_app_role;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE public.schema_migrations FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE public.schema_migrations FROM authenticated;
  END IF;
END $$;

COMMIT;
