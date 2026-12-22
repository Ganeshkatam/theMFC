-- MFC V1 Migration: 010_runtime_role_governance.sql
--
-- Addresses DEF-020:
--   1. Explicitly verifies/corrects security attributes on `mfc_app_role` even if the role
--      already existed prior to migration 008 (without modifying LOGIN/NOLOGIN so operator
--      and CI credential setup is preserved).
--   2. Establishes default privileges for future operational tables and sequences created by
--      the migration role so `mfc_app_role` receives DML automatically.
--      IMPORTANT: Append-only audit tables introduced in future migrations MUST still revoke
--      UPDATE/DELETE/TRUNCATE, add an immutability trigger, and define SELECT/INSERT-only
--      RLS policies (enforced by `api/scripts/verify-privileges.mjs` and `privilege-manifest.json`).
--
-- Note (DEF-021):
--   Current RLS policies use `USING (TRUE) WITH CHECK (TRUE)` (trusted-backend isolation model).
--   Branch and customer tenant isolation is enforced by API authorization middleware and scoped
--   repository queries — see `docs/database-security-boundary.md`.

BEGIN;

DO $$
DECLARE
  r RECORD;
BEGIN
  SELECT rolsuper, rolcreatedb, rolcreaterole, rolinherit, rolbypassrls
  INTO r
  FROM pg_roles
  WHERE rolname = 'mfc_app_role';

  IF NOT FOUND THEN
    CREATE ROLE mfc_app_role NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
  ELSIF r.rolsuper OR r.rolcreatedb OR r.rolcreaterole OR r.rolinherit OR r.rolbypassrls THEN
    -- Attempt remediation on superuser Postgres; raises explicitly on managed Postgres (e.g. Supabase)
    -- if a pre-existing role holds unsafe attributes instead of silently ignoring them.
    ALTER ROLE mfc_app_role NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
  END IF;
END $$;

GRANT USAGE ON SCHEMA public TO mfc_app_role;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO mfc_app_role;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO mfc_app_role;

-- Re-assert append-only restrictions on the 5 canonical audit tables
DO $$
DECLARE
  tbl TEXT;
  audit_tables TEXT[] := ARRAY[
    'authorization_audit_logs',
    'catalogue_price_audit_logs',
    'order_lifecycle_audit_logs',
    'kitchen_ticket_events',
    'delivery_events'
  ];
BEGIN
  FOREACH tbl IN ARRAY audit_tables
  LOOP
    IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = tbl) THEN
      EXECUTE format('REVOKE ALL ON TABLE public.%I FROM mfc_app_role', tbl);
      EXECUTE format('GRANT SELECT, INSERT ON TABLE public.%I TO mfc_app_role', tbl);
    END IF;
  END LOOP;
END $$;

COMMIT;
