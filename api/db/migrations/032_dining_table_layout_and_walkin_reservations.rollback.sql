-- Rollback for 032_dining_table_layout_and_walkin_reservations.sql
-- Only restores NOT NULL on customer_id if no staff walk-in rows exist.

BEGIN;

DROP INDEX IF EXISTS idx_table_reservations_branch_start;
ALTER TABLE public.table_reservations DROP CONSTRAINT IF EXISTS chk_table_reservations_identity_present;
ALTER TABLE public.table_reservations DROP CONSTRAINT IF EXISTS chk_table_reservations_source;
ALTER TABLE public.table_reservations DROP COLUMN IF EXISTS source;
ALTER TABLE public.table_reservations DROP COLUMN IF EXISTS guest_phone;
ALTER TABLE public.table_reservations DROP COLUMN IF EXISTS guest_name;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.table_reservations WHERE customer_id IS NULL) THEN
    ALTER TABLE public.table_reservations ALTER COLUMN customer_id SET NOT NULL;
  END IF;
END $$;

DROP INDEX IF EXISTS idx_dining_tables_branch_floor_order;
ALTER TABLE public.dining_tables DROP CONSTRAINT IF EXISTS chk_dining_tables_pos_y_range;
ALTER TABLE public.dining_tables DROP CONSTRAINT IF EXISTS chk_dining_tables_pos_x_range;
ALTER TABLE public.dining_tables DROP CONSTRAINT IF EXISTS chk_dining_tables_floor_order_range;
ALTER TABLE public.dining_tables DROP CONSTRAINT IF EXISTS chk_dining_tables_section_nonempty;
ALTER TABLE public.dining_tables DROP COLUMN IF EXISTS pos_y;
ALTER TABLE public.dining_tables DROP COLUMN IF EXISTS pos_x;
ALTER TABLE public.dining_tables DROP COLUMN IF EXISTS floor_order;
ALTER TABLE public.dining_tables DROP COLUMN IF EXISTS section;

COMMIT;
