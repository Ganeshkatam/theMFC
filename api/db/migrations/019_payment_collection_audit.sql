-- MFC V1 Migration: 019_payment_collection_audit.sql
--
-- Additive, idempotent migration for V1 cash collection recording (Batch 22B):
--   - Adds collection audit columns to `public.orders` (nullable for unpaid orders)
--   - Creates append-only `public.payment_events` audit table with composite FK to
--     `public.orders(id, branch_id)`, partial unique index preventing duplicate `paid`
--     collection events per order, immutability trigger, RLS, and least-privilege
--     `mfc_app_role` grants (SELECT, INSERT only).
--   - Refunds remain explicitly deferred to post-V1.

BEGIN;

-- 1. Collection metadata columns on orders
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ;
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS payment_collected_by_type TEXT;
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS payment_collected_by_id TEXT;
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS payment_collected_by_email TEXT;
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS payment_collected_amount_inr INTEGER;
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS payment_note TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'orders_payment_collected_by_type_check'
      AND conrelid = 'public.orders'::regclass
  ) THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT orders_payment_collected_by_type_check
      CHECK (
        payment_collected_by_type IS NULL
        OR payment_collected_by_type IN ('staff', 'rider')
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'orders_payment_collected_amount_inr_check'
      AND conrelid = 'public.orders'::regclass
  ) THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT orders_payment_collected_amount_inr_check
      CHECK (payment_collected_amount_inr IS NULL OR payment_collected_amount_inr >= 0);
  END IF;
END $$;

-- 2. Immutable append-only payment_events table
CREATE TABLE IF NOT EXISTS public.payment_events (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL,
  branch_id TEXT NOT NULL,
  actor_type TEXT NOT NULL CHECK (actor_type IN ('staff', 'rider')),
  actor_id TEXT NOT NULL,
  actor_email TEXT NOT NULL,
  payment_method TEXT NOT NULL CHECK (payment_method IN ('cod', 'pay_at_counter')),
  from_status TEXT NOT NULL CHECK (from_status IN ('unpaid', 'pending', 'paid', 'refunded', 'failed')),
  to_status TEXT NOT NULL CHECK (to_status IN ('unpaid', 'pending', 'paid', 'refunded', 'failed')),
  amount_inr INTEGER NOT NULL CHECK (amount_inr >= 0),
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_payment_events_order_branch
    FOREIGN KEY (order_id, branch_id)
    REFERENCES public.orders(id, branch_id)
    ON DELETE RESTRICT
);

-- Enforce at most one successful payment collection event per order
CREATE UNIQUE INDEX IF NOT EXISTS idx_payment_events_single_paid
  ON public.payment_events(order_id)
  WHERE to_status = 'paid';

CREATE INDEX IF NOT EXISTS idx_payment_events_branch_order
  ON public.payment_events(branch_id, order_id, created_at ASC);

-- Immutability trigger blocking UPDATE / DELETE even for table owner
CREATE OR REPLACE FUNCTION public.prevent_payment_events_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'payment_events is append-only and immutable';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_payment_events_immutable ON public.payment_events;
CREATE TRIGGER trg_payment_events_immutable
  BEFORE UPDATE OR DELETE ON public.payment_events
  FOR EACH ROW EXECUTE FUNCTION public.prevent_payment_events_mutation();

REVOKE EXECUTE ON FUNCTION public.prevent_payment_events_mutation() FROM PUBLIC;

-- RLS & least-privilege grants
ALTER TABLE public.payment_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.payment_events FROM mfc_app_role;
GRANT SELECT, INSERT ON TABLE public.payment_events TO mfc_app_role;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE public.payment_events FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE public.payment_events FROM authenticated;
  END IF;
END $$;

DROP POLICY IF EXISTS mfc_app_role_audit_select ON public.payment_events;
DROP POLICY IF EXISTS mfc_app_role_audit_insert ON public.payment_events;

CREATE POLICY mfc_app_role_audit_select ON public.payment_events
  FOR SELECT TO mfc_app_role USING (TRUE);
CREATE POLICY mfc_app_role_audit_insert ON public.payment_events
  FOR INSERT TO mfc_app_role WITH CHECK (TRUE);

COMMIT;
