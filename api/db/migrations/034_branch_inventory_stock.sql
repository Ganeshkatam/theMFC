-- MFC V1 Migration: 034_branch_inventory_stock.sql
--
-- Extends existing branch catalogue override tables (`branch_menu_item_overrides`,
-- `branch_variant_overrides`) with per-branch numeric stock tracking and adds an
-- append-only `branch_inventory_movements` ledger for assortment, availability,
-- manual stock adjustments, order reservations, and idempotent cancellation restores.
--
-- Semantics:
--   stock_qty IS NULL -> unlimited / untracked stock at this branch
--   stock_qty = 0     -> out of stock (effective available becomes FALSE)
--   stock_qty > 0     -> exact remaining sellable quantity at this branch
--
-- Does NOT create duplicate product or pricing tables.

BEGIN;

-- 1. Branch item stock columns
ALTER TABLE public.branch_menu_item_overrides
  ADD COLUMN IF NOT EXISTS stock_qty INTEGER;

ALTER TABLE public.branch_menu_item_overrides
  ADD COLUMN IF NOT EXISTS low_stock_threshold INTEGER NOT NULL DEFAULT 5;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_branch_item_stock_qty_nonneg'
      AND conrelid = 'public.branch_menu_item_overrides'::regclass
  ) THEN
    ALTER TABLE public.branch_menu_item_overrides
      ADD CONSTRAINT chk_branch_item_stock_qty_nonneg
      CHECK (stock_qty IS NULL OR stock_qty >= 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_branch_item_low_stock_nonneg'
      AND conrelid = 'public.branch_menu_item_overrides'::regclass
  ) THEN
    ALTER TABLE public.branch_menu_item_overrides
      ADD CONSTRAINT chk_branch_item_low_stock_nonneg
      CHECK (low_stock_threshold >= 0);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_branch_item_overrides_low_stock
  ON public.branch_menu_item_overrides(branch_id, stock_qty)
  WHERE visible = TRUE AND stock_qty IS NOT NULL;

-- 2. Branch variant stock columns
ALTER TABLE public.branch_variant_overrides
  ADD COLUMN IF NOT EXISTS stock_qty INTEGER;

ALTER TABLE public.branch_variant_overrides
  ADD COLUMN IF NOT EXISTS low_stock_threshold INTEGER NOT NULL DEFAULT 5;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_branch_variant_stock_qty_nonneg'
      AND conrelid = 'public.branch_variant_overrides'::regclass
  ) THEN
    ALTER TABLE public.branch_variant_overrides
      ADD CONSTRAINT chk_branch_variant_stock_qty_nonneg
      CHECK (stock_qty IS NULL OR stock_qty >= 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_branch_variant_low_stock_nonneg'
      AND conrelid = 'public.branch_variant_overrides'::regclass
  ) THEN
    ALTER TABLE public.branch_variant_overrides
      ADD CONSTRAINT chk_branch_variant_low_stock_nonneg
      CHECK (low_stock_threshold >= 0);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_branch_variant_overrides_low_stock
  ON public.branch_variant_overrides(branch_id, stock_qty)
  WHERE stock_qty IS NOT NULL;

-- 3. Immutable branch inventory movement ledger (audit append-only)
CREATE TABLE IF NOT EXISTS public.branch_inventory_movements (
  id TEXT PRIMARY KEY,
  branch_id TEXT NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  menu_item_id TEXT NOT NULL REFERENCES public.menu_items(id) ON DELETE CASCADE,
  variant_id BIGINT REFERENCES public.menu_item_variants(id) ON DELETE SET NULL,
  order_id TEXT REFERENCES public.orders(id) ON DELETE SET NULL,
  movement_type TEXT NOT NULL CHECK (
    movement_type IN (
      'manual_set',
      'manual_adjust',
      'order_reserved',
      'order_restored',
      'assortment_changed',
      'availability_changed'
    )
  ),
  delta INTEGER,
  previous_qty INTEGER,
  new_qty INTEGER,
  previous_visible BOOLEAN,
  new_visible BOOLEAN,
  previous_available BOOLEAN,
  new_available BOOLEAN,
  actor_id TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  actor_email TEXT NOT NULL DEFAULT 'system',
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Prevent double-restoration of the same reserved order line
CREATE UNIQUE INDEX IF NOT EXISTS uq_branch_inv_order_restore
  ON public.branch_inventory_movements(order_id, branch_id, menu_item_id, COALESCE(variant_id, 0))
  WHERE order_id IS NOT NULL AND movement_type = 'order_restored';

CREATE INDEX IF NOT EXISTS idx_branch_inv_movements_branch_created
  ON public.branch_inventory_movements(branch_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_branch_inv_movements_item_created
  ON public.branch_inventory_movements(menu_item_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_branch_inv_movements_order
  ON public.branch_inventory_movements(order_id)
  WHERE order_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.prevent_branch_inventory_movement_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  RAISE EXCEPTION 'branch_inventory_movements is append-only and immutable';
END;
$$;

DROP TRIGGER IF EXISTS trg_branch_inv_movements_no_update ON public.branch_inventory_movements;
CREATE TRIGGER trg_branch_inv_movements_no_update
  BEFORE UPDATE OR DELETE ON public.branch_inventory_movements
  FOR EACH ROW EXECUTE FUNCTION public.prevent_branch_inventory_movement_mutation();

ALTER TABLE public.branch_inventory_movements ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'mfc_app_role') THEN
    REVOKE ALL ON TABLE public.branch_inventory_movements FROM mfc_app_role;
    GRANT SELECT, INSERT ON TABLE public.branch_inventory_movements TO mfc_app_role;

    DROP POLICY IF EXISTS mfc_app_role_audit_select ON public.branch_inventory_movements;
    CREATE POLICY mfc_app_role_audit_select
      ON public.branch_inventory_movements
      FOR SELECT TO mfc_app_role USING (TRUE);

    DROP POLICY IF EXISTS mfc_app_role_audit_insert ON public.branch_inventory_movements;
    CREATE POLICY mfc_app_role_audit_insert
      ON public.branch_inventory_movements
      FOR INSERT TO mfc_app_role WITH CHECK (TRUE);
  END IF;
END $$;

COMMIT;
