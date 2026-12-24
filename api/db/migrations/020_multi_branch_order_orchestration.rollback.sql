-- Rollback for 020_multi_branch_order_orchestration.sql
-- Refuses rollback automatically if multi-branch orders or delivery stops contain data.

BEGIN;

DO $$
BEGIN
  IF to_regclass('public.orders') IS NOT NULL
     AND EXISTS (SELECT 1 FROM public.orders WHERE is_multi_branch = TRUE LIMIT 1) THEN
    RAISE EXCEPTION 'Refusing rollback of 020_multi_branch_order_orchestration: multi-branch orders exist.';
  END IF;
END $$;

ALTER TABLE public.delivery_events DROP COLUMN IF EXISTS stop_branch_id;
ALTER TABLE public.delivery_events DROP COLUMN IF EXISTS stop_id;

DROP TABLE IF EXISTS public.delivery_stops;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'fk_kitchen_tickets_group_order_branch'
      AND conrelid = 'public.kitchen_tickets'::regclass
  ) THEN
    ALTER TABLE public.kitchen_tickets DROP CONSTRAINT fk_kitchen_tickets_group_order_branch;
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'uq_kitchen_tickets_order_branch'
      AND conrelid = 'public.kitchen_tickets'::regclass
  ) THEN
    ALTER TABLE public.kitchen_tickets DROP CONSTRAINT uq_kitchen_tickets_order_branch;
  END IF;
END $$;

ALTER TABLE public.kitchen_tickets DROP COLUMN IF EXISTS branch_group_id;
DROP TABLE IF EXISTS public.branch_group_items;
DROP TABLE IF EXISTS public.order_branch_groups;

ALTER TABLE public.orders DROP COLUMN IF EXISTS completed_at;
ALTER TABLE public.orders DROP COLUMN IF EXISTS is_multi_branch;

UPDATE public.branches
SET active = TRUE, updated_at = NOW()
WHERE id = 'pydibhimavaram';

COMMIT;
