-- MFC V1 Remediation Migration: 008_database_privilege_hardening.sql
--
-- Based on live Supabase PostgreSQL 17.12 grant inventory:
--   - `anon` and `authenticated` held DELETE,INSERT,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE
--     on all 38 public tables, USAGE on all 6 sequences, and EXECUTE on all 6 trigger functions.
--   - `PUBLIC` held EXECUTE on all 6 trigger functions.
--   - No least-privilege non-BYPASSRLS application role existed.
--
-- Safety:
--   - Never touches `auth`, `storage`, `service_role`, or `authenticator`.
--   - Uses role-existence guards so this runs identically on Supabase and disposable Docker PG17.
--   - Creates `mfc_app_role` as NOLOGIN (no embedded credentials); operators assign LOGIN/password
--     separately in secrets management when migrating DATABASE_URL off `postgres`.

BEGIN;

-- 1. Least-privilege application role (non-superuser, non-BYPASSRLS)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'mfc_app_role') THEN
    CREATE ROLE mfc_app_role NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
  END IF;
END $$;

GRANT USAGE ON SCHEMA public TO mfc_app_role;

-- Operational tables: DML only (NO TRUNCATE, TRIGGER, REFERENCES, DDL)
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
  FOR tbl IN
    SELECT tablename FROM pg_tables WHERE schemaname = 'public'
  LOOP
    IF tbl = ANY(audit_tables) THEN
      EXECUTE format('REVOKE ALL ON TABLE public.%I FROM mfc_app_role', tbl);
      EXECUTE format('GRANT SELECT, INSERT ON TABLE public.%I TO mfc_app_role', tbl);
    ELSE
      EXECUTE format('REVOKE ALL ON TABLE public.%I FROM mfc_app_role', tbl);
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO mfc_app_role', tbl);
    END IF;
  END LOOP;
END $$;

GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO mfc_app_role;

-- 2. Explicit RLS policies for mfc_app_role so non-BYPASSRLS connections operate under RLS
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
  FOR tbl IN
    SELECT tablename FROM pg_tables WHERE schemaname = 'public'
  LOOP
    IF tbl = ANY(audit_tables) THEN
      EXECUTE format('DROP POLICY IF EXISTS mfc_app_role_audit_select ON public.%I', tbl);
      EXECUTE format('CREATE POLICY mfc_app_role_audit_select ON public.%I FOR SELECT TO mfc_app_role USING (TRUE)', tbl);
      EXECUTE format('DROP POLICY IF EXISTS mfc_app_role_audit_insert ON public.%I', tbl);
      EXECUTE format('CREATE POLICY mfc_app_role_audit_insert ON public.%I FOR INSERT TO mfc_app_role WITH CHECK (TRUE)', tbl);
    ELSE
      EXECUTE format('DROP POLICY IF EXISTS mfc_app_role_all ON public.%I', tbl);
      EXECUTE format('CREATE POLICY mfc_app_role_all ON public.%I FOR ALL TO mfc_app_role USING (TRUE) WITH CHECK (TRUE)', tbl);
    END IF;
  END LOOP;
END $$;

-- 3. Revoke unintended public-schema privileges from Supabase browser roles (`anon`, `authenticated`)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
    REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon;
    REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON ALL TABLES IN SCHEMA public FROM authenticated;
    REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM authenticated;
    REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM authenticated;
  END IF;
END $$;

-- Revoke PUBLIC execute on trigger functions (Postgres still invokes triggers as table owner/context)
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC;

-- 4. Prevent future tables/sequences created by current migration role from auto-granting to anon/authenticated
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM authenticated;
  END IF;
END $$;

COMMIT;
