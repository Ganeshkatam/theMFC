-- Rollback for 020_multi_branch_order_orchestration.sql
-- Refuses rollback automatically if multi-branch orders, delivery stops,
-- multiple kitchen tickets per order, or CANCELLED orchestration records exist.

BEGIN;

DO $$
BEGIN
  IF to_regclass('public.orders') IS NOT NULL
     AND EXISTS (SELECT 1 FROM public.orders WHERE is_multi_branch = TRUE LIMIT 1) THEN
    RAISE EXCEPTION 'Refusing rollback of 020_multi_branch_order_orchestration: multi-branch orders exist.';
  END IF;

  IF to_regclass('public.delivery_stops') IS NOT NULL
     AND EXISTS (SELECT 1 FROM public.delivery_stops LIMIT 1) THEN
    RAISE EXCEPTION 'Refusing rollback of 020_multi_branch_order_orchestration: delivery_stops contain records.';
  END IF;

  IF to_regclass('public.kitchen_tickets') IS NOT NULL
     AND EXISTS (
       SELECT 1 FROM public.kitchen_tickets
       GROUP BY order_id HAVING COUNT(*) > 1
       LIMIT 1
     ) THEN
    RAISE EXCEPTION 'Refusing rollback of 020_multi_branch_order_orchestration: multiple kitchen tickets exist for a single order.';
  END IF;

  IF to_regclass('public.kitchen_tickets') IS NOT NULL
     AND EXISTS (SELECT 1 FROM public.kitchen_tickets WHERE status = 'CANCELLED' LIMIT 1) THEN
    RAISE EXCEPTION 'Refusing rollback of 020_multi_branch_order_orchestration: CANCELLED kitchen tickets exist.';
  END IF;

  IF to_regclass('public.kitchen_ticket_events') IS NOT NULL
     AND EXISTS (SELECT 1 FROM public.kitchen_ticket_events WHERE to_status = 'CANCELLED' LIMIT 1) THEN
    RAISE EXCEPTION 'Refusing rollback of 020_multi_branch_order_orchestration: CANCELLED kitchen ticket events exist.';
  END IF;

  IF to_regclass('public.deliveries') IS NOT NULL
     AND EXISTS (SELECT 1 FROM public.deliveries WHERE status = 'CANCELLED' LIMIT 1) THEN
    RAISE EXCEPTION 'Refusing rollback of 020_multi_branch_order_orchestration: CANCELLED deliveries exist.';
  END IF;

  IF to_regclass('public.delivery_events') IS NOT NULL
     AND EXISTS (SELECT 1 FROM public.delivery_events WHERE to_status = 'CANCELLED' OR stop_id IS NOT NULL LIMIT 1) THEN
    RAISE EXCEPTION 'Refusing rollback of 020_multi_branch_order_orchestration: CANCELLED or stop-linked delivery events exist.';
  END IF;
END $$;

ALTER TABLE public.delivery_events DROP COLUMN IF EXISTS stop_branch_id;
ALTER TABLE public.delivery_events DROP COLUMN IF EXISTS stop_id;

DROP TABLE IF EXISTS public.delivery_stops;

-- Restore pre-020 kitchen_tickets constraints and drop branch_group_id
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

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'kitchen_tickets_order_id_key'
      AND conrelid = 'public.kitchen_tickets'::regclass
  ) THEN
    ALTER TABLE public.kitchen_tickets
      ADD CONSTRAINT kitchen_tickets_order_id_key UNIQUE (order_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'fk_kitchen_tickets_order_branch'
      AND conrelid = 'public.kitchen_tickets'::regclass
  ) THEN
    ALTER TABLE public.kitchen_tickets
      ADD CONSTRAINT fk_kitchen_tickets_order_branch
      FOREIGN KEY (order_id, branch_id)
      REFERENCES public.orders(id, branch_id)
      ON DELETE RESTRICT;
  END IF;
END $$;

-- Restore pre-020 CHECK constraints (removing CANCELLED)
ALTER TABLE public.kitchen_tickets DROP CONSTRAINT IF EXISTS kitchen_tickets_status_check;
ALTER TABLE public.kitchen_tickets
  ADD CONSTRAINT kitchen_tickets_status_check
  CHECK (status IN ('QUEUED', 'IN_PREPARATION', 'READY'));

ALTER TABLE public.kitchen_ticket_events DROP CONSTRAINT IF EXISTS kitchen_ticket_events_to_status_check;
ALTER TABLE public.kitchen_ticket_events
  ADD CONSTRAINT kitchen_ticket_events_to_status_check
  CHECK (to_status IN ('QUEUED', 'IN_PREPARATION', 'READY'));

ALTER TABLE public.deliveries DROP CONSTRAINT IF EXISTS deliveries_status_check;
ALTER TABLE public.deliveries
  ADD CONSTRAINT deliveries_status_check
  CHECK (status IN ('UNASSIGNED', 'ASSIGNED', 'ACCEPTED', 'PICKED_UP', 'DELIVERED'));

ALTER TABLE public.delivery_events DROP CONSTRAINT IF EXISTS delivery_events_to_status_check;
ALTER TABLE public.delivery_events
  ADD CONSTRAINT delivery_events_to_status_check
  CHECK (to_status IN ('UNASSIGNED', 'ASSIGNED', 'ACCEPTED', 'PICKED_UP', 'DELIVERED'));

DROP TABLE IF EXISTS public.branch_group_items;
DROP TABLE IF EXISTS public.order_branch_groups;

ALTER TABLE public.orders DROP COLUMN IF EXISTS completed_at;
ALTER TABLE public.orders DROP COLUMN IF EXISTS is_multi_branch;

UPDATE public.branches
SET active = TRUE, updated_at = NOW()
WHERE id NOT IN ('thagarapuvalasa', 'sangivalasa');

COMMIT;
