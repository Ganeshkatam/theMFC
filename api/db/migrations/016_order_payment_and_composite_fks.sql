-- MFC V1 Migration: 016_order_payment_and_composite_fks.sql
--
-- Additive, idempotent migration addressing approved Batch 20 gaps:
--   - DB-GAP-001: Separate `orders.payment_method` and `orders.payment_status`
--   - DB-GAP-002: Composite branch-consistent FKs across orders, kitchen,
--                 deliveries, delivery_assignments, pickup_handovers, delivery_events
--   - DB-GAP-003: Variant & price_source snapshot columns on `order_items`
--   - DB-GAP-004: Order fulfillment/address/rejection invariants (NOT VALID for legacy safety)
--   - DB-GAP-010: Delivery completion invariant (NOT VALID) & invitation expiry/uniqueness

BEGIN;

-- 1. DB-GAP-001: Separate payment_method and payment_status on orders
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS payment_method TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS payment_status TEXT;

UPDATE public.orders
SET payment_method = CASE
  WHEN fulfillment = 'delivery' THEN 'cod'
  ELSE 'pay_at_counter'
END
WHERE payment_method IS NULL;

UPDATE public.orders
SET payment_status = 'unpaid'
WHERE payment_status IS NULL;

ALTER TABLE public.orders
  ALTER COLUMN payment_method SET DEFAULT 'pay_at_counter',
  ALTER COLUMN payment_method SET NOT NULL,
  ALTER COLUMN payment_status SET DEFAULT 'unpaid',
  ALTER COLUMN payment_status SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'orders_payment_method_check' AND conrelid = 'public.orders'::regclass
  ) THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT orders_payment_method_check
      CHECK (payment_method IN ('cod', 'pay_at_counter'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'orders_payment_status_check' AND conrelid = 'public.orders'::regclass
  ) THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT orders_payment_status_check
      CHECK (payment_status IN ('unpaid', 'pending', 'paid', 'refunded', 'failed'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'orders_payment_fulfillment_check' AND conrelid = 'public.orders'::regclass
  ) THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT orders_payment_fulfillment_check
      CHECK (
        (fulfillment = 'delivery' AND payment_method = 'cod')
        OR (fulfillment IN ('pickup', 'dine_in') AND payment_method = 'pay_at_counter')
      ) NOT VALID;
  END IF;
END $$;

-- 2. DB-GAP-003: Variant & price_source snapshot columns on order_items
ALTER TABLE public.order_items
  ADD COLUMN IF NOT EXISTS variant_id BIGINT REFERENCES public.menu_item_variants(id) ON DELETE SET NULL;
ALTER TABLE public.order_items
  ADD COLUMN IF NOT EXISTS pack_multiplier DOUBLE PRECISION;
ALTER TABLE public.order_items
  ADD COLUMN IF NOT EXISTS price_source TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'order_items_pack_multiplier_check' AND conrelid = 'public.order_items'::regclass
  ) THEN
    ALTER TABLE public.order_items
      ADD CONSTRAINT order_items_pack_multiplier_check
      CHECK (pack_multiplier IS NULL OR (pack_multiplier > 0 AND pack_multiplier <= 20));
  END IF;
END $$;

-- 3. DB-GAP-002: Composite branch-consistent UNIQUE keys & FKs
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'uq_dine_in_sessions_id_branch' AND conrelid = 'public.dine_in_sessions'::regclass
  ) THEN
    ALTER TABLE public.dine_in_sessions
      ADD CONSTRAINT uq_dine_in_sessions_id_branch UNIQUE (id, branch_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'uq_orders_id_branch' AND conrelid = 'public.orders'::regclass
  ) THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT uq_orders_id_branch UNIQUE (id, branch_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'uq_deliveries_id_order_branch' AND conrelid = 'public.deliveries'::regclass
  ) THEN
    ALTER TABLE public.deliveries
      ADD CONSTRAINT uq_deliveries_id_order_branch UNIQUE (id, order_id, branch_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'fk_orders_dine_in_session_branch' AND conrelid = 'public.orders'::regclass
  ) THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT fk_orders_dine_in_session_branch
      FOREIGN KEY (dine_in_session_id, branch_id)
      REFERENCES public.dine_in_sessions(id, branch_id)
      ON DELETE RESTRICT;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'fk_kitchen_tickets_order_branch' AND conrelid = 'public.kitchen_tickets'::regclass
  ) THEN
    ALTER TABLE public.kitchen_tickets
      ADD CONSTRAINT fk_kitchen_tickets_order_branch
      FOREIGN KEY (order_id, branch_id)
      REFERENCES public.orders(id, branch_id)
      ON DELETE RESTRICT;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'fk_deliveries_order_branch' AND conrelid = 'public.deliveries'::regclass
  ) THEN
    ALTER TABLE public.deliveries
      ADD CONSTRAINT fk_deliveries_order_branch
      FOREIGN KEY (order_id, branch_id)
      REFERENCES public.orders(id, branch_id)
      ON DELETE RESTRICT;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'fk_pickup_handovers_order_branch' AND conrelid = 'public.pickup_handovers'::regclass
  ) THEN
    ALTER TABLE public.pickup_handovers
      ADD CONSTRAINT fk_pickup_handovers_order_branch
      FOREIGN KEY (order_id, branch_id)
      REFERENCES public.orders(id, branch_id)
      ON DELETE RESTRICT;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'fk_delivery_assignments_delivery_order_branch' AND conrelid = 'public.delivery_assignments'::regclass
  ) THEN
    ALTER TABLE public.delivery_assignments
      ADD CONSTRAINT fk_delivery_assignments_delivery_order_branch
      FOREIGN KEY (delivery_id, order_id, branch_id)
      REFERENCES public.deliveries(id, order_id, branch_id)
      ON DELETE RESTRICT;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'fk_delivery_events_delivery_order_branch' AND conrelid = 'public.delivery_events'::regclass
  ) THEN
    ALTER TABLE public.delivery_events
      ADD CONSTRAINT fk_delivery_events_delivery_order_branch
      FOREIGN KEY (delivery_id, order_id, branch_id)
      REFERENCES public.deliveries(id, order_id, branch_id)
      ON DELETE RESTRICT;
  END IF;
END $$;

-- 4. DB-GAP-004 & DB-GAP-010: Domain invariants (NOT VALID for historical row safety)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'orders_dine_in_session_consistency_check' AND conrelid = 'public.orders'::regclass
  ) THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT orders_dine_in_session_consistency_check
      CHECK (
        (fulfillment = 'dine_in' AND dine_in_session_id IS NOT NULL)
        OR (fulfillment <> 'dine_in' AND dine_in_session_id IS NULL)
      ) NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'orders_delivery_address_required_check' AND conrelid = 'public.orders'::regclass
  ) THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT orders_delivery_address_required_check
      CHECK (
        fulfillment <> 'delivery' OR btrim(coalesce(delivery_address, '')) <> ''
      ) NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'orders_rejected_reason_required_check' AND conrelid = 'public.orders'::regclass
  ) THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT orders_rejected_reason_required_check
      CHECK (
        status <> 'REJECTED' OR btrim(coalesce(rejection_reason, '')) <> ''
      ) NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'deliveries_completed_timestamps_check' AND conrelid = 'public.deliveries'::regclass
  ) THEN
    ALTER TABLE public.deliveries
      ADD CONSTRAINT deliveries_completed_timestamps_check
      CHECK (
        status <> 'DELIVERED' OR (delivered_at IS NOT NULL AND verified_at IS NOT NULL)
      ) NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'staff_invitations_expiry_after_create_check' AND conrelid = 'public.staff_invitations'::regclass
  ) THEN
    ALTER TABLE public.staff_invitations
      ADD CONSTRAINT staff_invitations_expiry_after_create_check
      CHECK (expires_at > created_at) NOT VALID;
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_staff_invitations_pending_unique
  ON public.staff_invitations(user_id, branch_id)
  WHERE accepted_at IS NULL AND revoked_at IS NULL;

COMMIT;
