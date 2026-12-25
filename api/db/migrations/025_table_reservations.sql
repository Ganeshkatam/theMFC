-- MFC V1 Migration: 025_table_reservations.sql
--
-- Additive, idempotent migration introducing customer table reservations
-- (distinct from physical tables and active dine-in sessions):
--   - btree_gist exclusion constraint preventing overlapping active reservations
--     on the same table at the PostgreSQL database level (code 23P01).
--   - Composite FK ensuring table_id always belongs to branch_id.
--   - Append-only immutable public.reservation_audit_logs with trigger protection
--     and INSERT/SELECT-only grants for mfc_app_role.

BEGIN;

CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE IF NOT EXISTS public.table_reservations (
  id TEXT PRIMARY KEY,
  reference_code TEXT NOT NULL UNIQUE,
  customer_id TEXT NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  branch_id TEXT NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
  table_id TEXT,
  dine_in_session_id TEXT REFERENCES public.dine_in_sessions(id) ON DELETE SET NULL,
  guest_count INTEGER NOT NULL CHECK (guest_count >= 1 AND guest_count <= 20),
  reservation_start TIMESTAMPTZ NOT NULL,
  reservation_end TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING'
    CHECK (status IN ('PENDING', 'CONFIRMED', 'REJECTED', 'CANCELLED', 'CHECKED_IN', 'COMPLETED', 'NO_SHOW')),
  notes TEXT,
  decision_reason TEXT,
  cancellation_reason TEXT,
  decided_by TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  checked_in_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  cancelled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_reservation_window CHECK (reservation_end > reservation_start),
  CONSTRAINT fk_table_reservations_table_branch
    FOREIGN KEY (table_id, branch_id)
    REFERENCES public.dining_tables(id, branch_id)
    ON DELETE RESTRICT,
  CONSTRAINT excl_table_reservations_no_overlap
    EXCLUDE USING gist (
      table_id WITH =,
      tstzrange(reservation_start, reservation_end, '[)') WITH &&
    )
    WHERE (table_id IS NOT NULL AND status IN ('PENDING', 'CONFIRMED', 'CHECKED_IN'))
);

CREATE INDEX IF NOT EXISTS idx_table_reservations_customer_created
  ON public.table_reservations(customer_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_table_reservations_branch_status_start
  ON public.table_reservations(branch_id, status, reservation_start ASC);

CREATE INDEX IF NOT EXISTS idx_table_reservations_table_start
  ON public.table_reservations(table_id, reservation_start ASC)
  WHERE table_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.reservation_audit_logs (
  id TEXT PRIMARY KEY,
  reservation_id TEXT NOT NULL REFERENCES public.table_reservations(id) ON DELETE RESTRICT,
  branch_id TEXT NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
  actor_type TEXT NOT NULL CHECK (actor_type IN ('customer', 'staff', 'system')),
  actor_id TEXT,
  actor_label TEXT,
  action TEXT NOT NULL,
  previous_status TEXT,
  new_status TEXT NOT NULL,
  reason TEXT,
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reservation_audit_logs_reservation
  ON public.reservation_audit_logs(reservation_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_reservation_audit_logs_branch
  ON public.reservation_audit_logs(branch_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.prevent_reservation_audit_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'reservation_audit_logs is append-only and cannot be modified or deleted';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_prevent_reservation_audit_mutation ON public.reservation_audit_logs;
CREATE TRIGGER trg_prevent_reservation_audit_mutation
  BEFORE UPDATE OR DELETE ON public.reservation_audit_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_reservation_audit_mutation();

ALTER TABLE public.table_reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reservation_audit_logs ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'mfc_app_role') THEN
    REVOKE ALL ON TABLE public.table_reservations FROM PUBLIC;
    REVOKE ALL ON TABLE public.reservation_audit_logs FROM PUBLIC;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
      REVOKE ALL ON TABLE public.table_reservations FROM anon;
      REVOKE ALL ON TABLE public.reservation_audit_logs FROM anon;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
      REVOKE ALL ON TABLE public.table_reservations FROM authenticated;
      REVOKE ALL ON TABLE public.reservation_audit_logs FROM authenticated;
    END IF;

    REVOKE ALL ON TABLE public.table_reservations FROM mfc_app_role;
    REVOKE ALL ON TABLE public.reservation_audit_logs FROM mfc_app_role;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.table_reservations TO mfc_app_role;
    GRANT SELECT, INSERT ON TABLE public.reservation_audit_logs TO mfc_app_role;

    IF NOT EXISTS (
      SELECT 1 FROM pg_policies
      WHERE schemaname = 'public' AND tablename = 'table_reservations' AND policyname = 'table_reservations_backend_all'
    ) THEN
      CREATE POLICY table_reservations_backend_all ON public.table_reservations
        FOR ALL TO mfc_app_role
        USING (true)
        WITH CHECK (true);
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_policies
      WHERE schemaname = 'public' AND tablename = 'reservation_audit_logs' AND policyname = 'reservation_audit_logs_backend_select'
    ) THEN
      CREATE POLICY reservation_audit_logs_backend_select ON public.reservation_audit_logs
        FOR SELECT TO mfc_app_role
        USING (true);
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_policies
      WHERE schemaname = 'public' AND tablename = 'reservation_audit_logs' AND policyname = 'reservation_audit_logs_backend_insert'
    ) THEN
      CREATE POLICY reservation_audit_logs_backend_insert ON public.reservation_audit_logs
        FOR INSERT TO mfc_app_role
        WITH CHECK (true);
    END IF;
  END IF;
END $$;

COMMIT;
