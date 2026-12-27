-- MFC V1 Migration: 032_dining_table_layout_and_walkin_reservations.sql
--
-- Additive, idempotent migration extending existing dine-in tables without
-- duplicating entities or breaking existing customer/QR API contracts:
--   1. Adds floor layout attributes to public.dining_tables (section, floor_order, pos_x, pos_y).
--   2. Allows staff-created walk-in/phone reservations in public.table_reservations
--      without fabricating fake customer accounts (source = 'staff', guest_name, guest_phone).
--      Existing customer rows remain source = 'customer' with non-null customer_id.
--   3. Preserves all existing RLS policies, triggers, composite FKs, and exclusion constraints.

BEGIN;

-- 1. Dining table floor layout columns
ALTER TABLE public.dining_tables
  ADD COLUMN IF NOT EXISTS section TEXT NOT NULL DEFAULT 'Main Floor';

ALTER TABLE public.dining_tables
  ADD COLUMN IF NOT EXISTS floor_order INTEGER NOT NULL DEFAULT 0;

ALTER TABLE public.dining_tables
  ADD COLUMN IF NOT EXISTS pos_x INTEGER;

ALTER TABLE public.dining_tables
  ADD COLUMN IF NOT EXISTS pos_y INTEGER;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_dining_tables_section_nonempty'
      AND conrelid = 'public.dining_tables'::regclass
  ) THEN
    ALTER TABLE public.dining_tables
      ADD CONSTRAINT chk_dining_tables_section_nonempty
      CHECK (btrim(section) <> '');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_dining_tables_floor_order_range'
      AND conrelid = 'public.dining_tables'::regclass
  ) THEN
    ALTER TABLE public.dining_tables
      ADD CONSTRAINT chk_dining_tables_floor_order_range
      CHECK (floor_order >= 0 AND floor_order <= 9999);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_dining_tables_pos_x_range'
      AND conrelid = 'public.dining_tables'::regclass
  ) THEN
    ALTER TABLE public.dining_tables
      ADD CONSTRAINT chk_dining_tables_pos_x_range
      CHECK (pos_x IS NULL OR (pos_x >= 0 AND pos_x <= 100));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_dining_tables_pos_y_range'
      AND conrelid = 'public.dining_tables'::regclass
  ) THEN
    ALTER TABLE public.dining_tables
      ADD CONSTRAINT chk_dining_tables_pos_y_range
      CHECK (pos_y IS NULL OR (pos_y >= 0 AND pos_y <= 100));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_dining_tables_branch_floor_order
  ON public.dining_tables(branch_id, floor_order ASC, table_code ASC);

-- 2. Staff walk-in / phone reservation support (no fake customer accounts)
ALTER TABLE public.table_reservations
  ALTER COLUMN customer_id DROP NOT NULL;

ALTER TABLE public.table_reservations
  ADD COLUMN IF NOT EXISTS guest_name TEXT;

ALTER TABLE public.table_reservations
  ADD COLUMN IF NOT EXISTS guest_phone TEXT;

ALTER TABLE public.table_reservations
  ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'customer';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_table_reservations_source'
      AND conrelid = 'public.table_reservations'::regclass
  ) THEN
    ALTER TABLE public.table_reservations
      ADD CONSTRAINT chk_table_reservations_source
      CHECK (source IN ('customer', 'staff'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_table_reservations_identity_present'
      AND conrelid = 'public.table_reservations'::regclass
  ) THEN
    ALTER TABLE public.table_reservations
      ADD CONSTRAINT chk_table_reservations_identity_present
      CHECK (
        (source = 'customer' AND customer_id IS NOT NULL)
        OR (source = 'staff' AND (customer_id IS NOT NULL OR btrim(COALESCE(guest_name, '')) <> ''))
      );
  END IF;
END $$;

-- 3. Ensure open-session lookups stay fast for table status calculation
CREATE INDEX IF NOT EXISTS idx_table_reservations_branch_start
  ON public.table_reservations(branch_id, reservation_start ASC)
  WHERE status IN ('PENDING', 'CONFIRMED', 'CHECKED_IN');

COMMIT;
