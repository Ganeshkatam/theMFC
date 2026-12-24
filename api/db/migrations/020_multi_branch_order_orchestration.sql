-- MFC V1 Migration: 020_multi_branch_order_orchestration.sql
--
-- Additive, idempotent migration implementing the approved MFC V1 multi-branch
-- single-order orchestration contract (FE-GAP-010) and V1 branch scope:
--   - Participating V1 branches: `thagarapuvalasa`, `sangivalasa` ONLY.
--   - `pydibhimavaram` is marked inactive (`active = FALSE`); row and historical
--     records are preserved (never deleted).
--   - One parent `orders` row with one customer payment lifecycle.
--   - `order_branch_groups` + `branch_group_items` for per-branch fulfilment.
--   - `kitchen_tickets` updated from `UNIQUE(order_id)` to `UNIQUE(order_id, branch_id)`
--     linked to `order_branch_groups`, with `CANCELLED` state support.
--   - `deliveries` stays `UNIQUE(order_id)` (one rider per parent order) with
--     `CANCELLED` state support and new `delivery_stops` table for multi-branch pickup.
--   - `delivery_events` gains nullable `stop_id` and `stop_branch_id`.
--   - Does NOT modify migrations 004-019.

BEGIN;

-- 1. V1 Branch Scope: mark excluded branch inactive (preserve historical row/FKs)
UPDATE public.branches
SET active = FALSE, updated_at = NOW()
WHERE id = 'pydibhimavaram';

-- 2. Additive columns on parent `orders`
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS is_multi_branch BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ;

-- 3. Branch fulfilment groups (one row per participating branch per parent order)
CREATE TABLE IF NOT EXISTS public.order_branch_groups (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  branch_id TEXT NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
  branch_name TEXT NOT NULL,
  branch_phone TEXT NOT NULL,
  fulfillment TEXT NOT NULL CHECK (fulfillment IN ('pickup', 'delivery', 'dine_in')),
  status TEXT NOT NULL CHECK (status IN ('SUBMITTED', 'ACCEPTED', 'READY', 'REJECTED', 'CANCELLED')),
  known_subtotal INTEGER NOT NULL DEFAULT 0 CHECK (known_subtotal >= 0),
  has_unlisted_rates BOOLEAN NOT NULL DEFAULT FALSE,
  rejection_reason TEXT,
  reviewed_by TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  ready_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_order_branch_groups_order_branch UNIQUE (order_id, branch_id),
  CONSTRAINT uq_order_branch_groups_id_order_branch UNIQUE (id, order_id, branch_id)
);

CREATE INDEX IF NOT EXISTS idx_order_branch_groups_branch_status
  ON public.order_branch_groups(branch_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_order_branch_groups_order
  ON public.order_branch_groups(order_id);

-- 4. Allocation mapping every order_item to exactly one branch group
CREATE TABLE IF NOT EXISTS public.branch_group_items (
  id BIGSERIAL PRIMARY KEY,
  branch_group_id TEXT NOT NULL,
  order_id TEXT NOT NULL,
  branch_id TEXT NOT NULL,
  order_item_id BIGINT NOT NULL UNIQUE REFERENCES public.order_items(id) ON DELETE CASCADE,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  CONSTRAINT fk_branch_group_items_group
    FOREIGN KEY (branch_group_id, order_id, branch_id)
    REFERENCES public.order_branch_groups(id, order_id, branch_id)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_branch_group_items_group
  ON public.branch_group_items(branch_group_id);

-- 5. Backfill single branch group for any existing pre-020 orders
INSERT INTO public.order_branch_groups (
  id, order_id, branch_id, branch_name, branch_phone, fulfillment,
  status, known_subtotal, has_unlisted_rates, rejection_reason,
  reviewed_by, reviewed_at, created_at, updated_at
)
SELECT
  'obg_' || substr(md5(o.id || ':' || o.branch_id), 1, 16),
  o.id,
  o.branch_id,
  o.branch_name,
  o.branch_phone,
  o.fulfillment,
  CASE
    WHEN o.status IN ('SUBMITTED', 'ACCEPTED', 'REJECTED') THEN o.status
    ELSE 'SUBMITTED'
  END,
  o.known_subtotal,
  o.has_unlisted_rates,
  o.rejection_reason,
  o.reviewed_by,
  o.reviewed_at,
  o.created_at,
  o.updated_at
FROM public.orders o
ON CONFLICT (order_id, branch_id) DO NOTHING;

INSERT INTO public.branch_group_items (
  branch_group_id, order_id, branch_id, order_item_id, quantity
)
SELECT
  g.id,
  oi.order_id,
  g.branch_id,
  oi.id,
  oi.quantity
FROM public.order_items oi
JOIN public.order_branch_groups g ON g.order_id = oi.order_id
ON CONFLICT (order_item_id) DO NOTHING;

-- 6. Update `kitchen_tickets` for multi-branch per-order tickets & CANCELLED state
ALTER TABLE public.kitchen_tickets
  ADD COLUMN IF NOT EXISTS branch_group_id TEXT;

UPDATE public.kitchen_tickets kt
SET branch_group_id = g.id
FROM public.order_branch_groups g
WHERE g.order_id = kt.order_id
  AND g.branch_id = kt.branch_id
  AND kt.branch_group_id IS NULL;

-- Ensure composite FK fk_kitchen_tickets_group_order_branch cannot be bypassed via NULL (MATCH SIMPLE)
ALTER TABLE public.kitchen_tickets
  ALTER COLUMN branch_group_id SET NOT NULL;

-- Drop old single-ticket-per-order UNIQUE constraint and branch-parent FK
DO $$
DECLARE
  con_name TEXT;
BEGIN
  FOR con_name IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname = 'public'
      AND t.relname = 'kitchen_tickets'
      AND c.contype = 'u'
      AND pg_get_constraintdef(c.oid) = 'UNIQUE (order_id)'
  LOOP
    EXECUTE format('ALTER TABLE public.kitchen_tickets DROP CONSTRAINT %I', con_name);
  END LOOP;

  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'fk_kitchen_tickets_order_branch'
      AND conrelid = 'public.kitchen_tickets'::regclass
  ) THEN
    ALTER TABLE public.kitchen_tickets DROP CONSTRAINT fk_kitchen_tickets_order_branch;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'uq_kitchen_tickets_order_branch'
      AND conrelid = 'public.kitchen_tickets'::regclass
  ) THEN
    ALTER TABLE public.kitchen_tickets
      ADD CONSTRAINT uq_kitchen_tickets_order_branch UNIQUE (order_id, branch_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'fk_kitchen_tickets_group_order_branch'
      AND conrelid = 'public.kitchen_tickets'::regclass
  ) THEN
    ALTER TABLE public.kitchen_tickets
      ADD CONSTRAINT fk_kitchen_tickets_group_order_branch
      FOREIGN KEY (branch_group_id, order_id, branch_id)
      REFERENCES public.order_branch_groups(id, order_id, branch_id)
      ON DELETE RESTRICT;
  END IF;
END $$;

-- Widen kitchen_tickets.status and kitchen_ticket_events.to_status CHECKs to include CANCELLED
DO $$
DECLARE
  con_name TEXT;
BEGIN
  SELECT c.conname INTO con_name
  FROM pg_constraint c
  JOIN pg_class t ON t.oid = c.conrelid
  JOIN pg_namespace n ON n.oid = t.relnamespace
  WHERE n.nspname = 'public' AND t.relname = 'kitchen_tickets'
    AND c.contype = 'c' AND pg_get_constraintdef(c.oid) LIKE '%status%';
  IF con_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.kitchen_tickets DROP CONSTRAINT %I', con_name);
  END IF;

  ALTER TABLE public.kitchen_tickets
    ADD CONSTRAINT kitchen_tickets_status_check
    CHECK (status IN ('QUEUED', 'IN_PREPARATION', 'READY', 'CANCELLED'));

  SELECT c.conname INTO con_name
  FROM pg_constraint c
  JOIN pg_class t ON t.oid = c.conrelid
  JOIN pg_namespace n ON n.oid = t.relnamespace
  WHERE n.nspname = 'public' AND t.relname = 'kitchen_ticket_events'
    AND c.contype = 'c' AND pg_get_constraintdef(c.oid) LIKE '%to_status%';
  IF con_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.kitchen_ticket_events DROP CONSTRAINT %I', con_name);
  END IF;

  ALTER TABLE public.kitchen_ticket_events
    ADD CONSTRAINT kitchen_ticket_events_to_status_check
    CHECK (to_status IN ('QUEUED', 'IN_PREPARATION', 'READY', 'CANCELLED'));
END $$;

-- 7. Delivery stops (one row per participating branch per single parent delivery)
CREATE TABLE IF NOT EXISTS public.delivery_stops (
  id TEXT PRIMARY KEY,
  delivery_id TEXT NOT NULL REFERENCES public.deliveries(id) ON DELETE RESTRICT,
  order_id TEXT NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  branch_group_id TEXT NOT NULL,
  branch_id TEXT NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
  stop_sequence INTEGER NOT NULL CHECK (stop_sequence > 0),
  status TEXT NOT NULL CHECK (status IN ('PENDING', 'READY_FOR_PICKUP', 'COLLECTED', 'CANCELLED')),
  collected_at TIMESTAMPTZ,
  collected_by_rider_id TEXT REFERENCES public.riders(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_delivery_stops_delivery_branch UNIQUE (delivery_id, branch_id),
  CONSTRAINT uq_delivery_stops_delivery_seq UNIQUE (delivery_id, stop_sequence),
  CONSTRAINT uq_delivery_stops_delivery_group UNIQUE (delivery_id, branch_group_id),
  CONSTRAINT fk_delivery_stops_group_order_branch
    FOREIGN KEY (branch_group_id, order_id, branch_id)
    REFERENCES public.order_branch_groups(id, order_id, branch_id)
    ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_delivery_stops_delivery_seq
  ON public.delivery_stops(delivery_id, stop_sequence ASC);
CREATE INDEX IF NOT EXISTS idx_delivery_stops_branch_status
  ON public.delivery_stops(branch_id, status);

-- Backfill single stop for any existing pre-020 deliveries
INSERT INTO public.delivery_stops (
  id, delivery_id, order_id, branch_group_id, branch_id, stop_sequence, status, created_at, updated_at
)
SELECT
  'dst_' || substr(md5(d.id || ':' || d.branch_id), 1, 16),
  d.id,
  d.order_id,
  g.id,
  d.branch_id,
  1,
  CASE
    WHEN d.status IN ('PICKED_UP', 'DELIVERED') THEN 'COLLECTED'
    WHEN g.status = 'READY' THEN 'READY_FOR_PICKUP'
    WHEN g.status IN ('REJECTED', 'CANCELLED') THEN 'CANCELLED'
    ELSE 'PENDING'
  END,
  d.created_at,
  d.updated_at
FROM public.deliveries d
JOIN public.order_branch_groups g
  ON g.order_id = d.order_id AND g.branch_id = d.branch_id
ON CONFLICT (delivery_id, branch_id) DO NOTHING;

-- 8. Widen deliveries.status and delivery_events.to_status CHECKs to include CANCELLED
--    and add nullable stop context columns on delivery_events
ALTER TABLE public.delivery_events
  ADD COLUMN IF NOT EXISTS stop_id TEXT REFERENCES public.delivery_stops(id) ON DELETE RESTRICT;
ALTER TABLE public.delivery_events
  ADD COLUMN IF NOT EXISTS stop_branch_id TEXT REFERENCES public.branches(id) ON DELETE RESTRICT;

DO $$
DECLARE
  con_name TEXT;
BEGIN
  SELECT c.conname INTO con_name
  FROM pg_constraint c
  JOIN pg_class t ON t.oid = c.conrelid
  JOIN pg_namespace n ON n.oid = t.relnamespace
  WHERE n.nspname = 'public' AND t.relname = 'deliveries'
    AND c.contype = 'c' AND pg_get_constraintdef(c.oid) LIKE '%status%';
  IF con_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.deliveries DROP CONSTRAINT %I', con_name);
  END IF;

  ALTER TABLE public.deliveries
    ADD CONSTRAINT deliveries_status_check
    CHECK (status IN ('UNASSIGNED', 'ASSIGNED', 'ACCEPTED', 'PICKED_UP', 'DELIVERED', 'CANCELLED'));

  SELECT c.conname INTO con_name
  FROM pg_constraint c
  JOIN pg_class t ON t.oid = c.conrelid
  JOIN pg_namespace n ON n.oid = t.relnamespace
  WHERE n.nspname = 'public' AND t.relname = 'delivery_events'
    AND c.contype = 'c' AND pg_get_constraintdef(c.oid) LIKE '%to_status%';
  IF con_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.delivery_events DROP CONSTRAINT %I', con_name);
  END IF;

  ALTER TABLE public.delivery_events
    ADD CONSTRAINT delivery_events_to_status_check
    CHECK (to_status IN ('UNASSIGNED', 'ASSIGNED', 'ACCEPTED', 'PICKED_UP', 'DELIVERED', 'CANCELLED'));
END $$;

-- 9. RLS & least-privilege grants for new operational tables
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['order_branch_groups', 'branch_group_items', 'delivery_stops']
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM mfc_app_role', tbl);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO mfc_app_role', tbl);
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
      EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon', tbl);
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
      EXECUTE format('REVOKE ALL ON TABLE public.%I FROM authenticated', tbl);
    END IF;
    EXECUTE format('DROP POLICY IF EXISTS mfc_app_role_all ON public.%I', tbl);
    EXECUTE format('CREATE POLICY mfc_app_role_all ON public.%I FOR ALL TO mfc_app_role USING (TRUE) WITH CHECK (TRUE)', tbl);
  END LOOP;
END $$;

GRANT USAGE, SELECT ON SEQUENCE public.branch_group_items_id_seq TO mfc_app_role;

COMMIT;
