-- Rollback for 034_branch_inventory_stock.sql

BEGIN;

DROP TRIGGER IF EXISTS trg_branch_inv_movements_no_update ON public.branch_inventory_movements;
DROP FUNCTION IF EXISTS public.prevent_branch_inventory_movement_mutation();
DROP TABLE IF EXISTS public.branch_inventory_movements;

DROP INDEX IF EXISTS public.idx_branch_variant_overrides_low_stock;
ALTER TABLE public.branch_variant_overrides
  DROP CONSTRAINT IF EXISTS chk_branch_variant_low_stock_nonneg;
ALTER TABLE public.branch_variant_overrides
  DROP CONSTRAINT IF EXISTS chk_branch_variant_stock_qty_nonneg;
ALTER TABLE public.branch_variant_overrides
  DROP COLUMN IF EXISTS low_stock_threshold;
ALTER TABLE public.branch_variant_overrides
  DROP COLUMN IF EXISTS stock_qty;

DROP INDEX IF EXISTS public.idx_branch_item_overrides_low_stock;
ALTER TABLE public.branch_menu_item_overrides
  DROP CONSTRAINT IF EXISTS chk_branch_item_low_stock_nonneg;
ALTER TABLE public.branch_menu_item_overrides
  DROP CONSTRAINT IF EXISTS chk_branch_item_stock_qty_nonneg;
ALTER TABLE public.branch_menu_item_overrides
  DROP COLUMN IF EXISTS low_stock_threshold;
ALTER TABLE public.branch_menu_item_overrides
  DROP COLUMN IF EXISTS stock_qty;

COMMIT;
