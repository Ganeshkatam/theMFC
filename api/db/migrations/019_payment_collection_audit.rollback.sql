-- Rollback for 019_payment_collection_audit.sql
-- WARNING: Dropping payment_events removes recorded cash collection audit history.
-- Refuses to execute automatically when payment_events contains any rows.

BEGIN;

DO $$
BEGIN
  IF to_regclass('public.payment_events') IS NOT NULL AND EXISTS (SELECT 1 FROM public.payment_events LIMIT 1) THEN
    RAISE EXCEPTION 'Refusing rollback of 019_payment_collection_audit: payment_events contains audit records. Export and archive before any manual rollback.';
  END IF;
END $$;

DROP POLICY IF EXISTS mfc_app_role_audit_select ON public.payment_events;
DROP POLICY IF EXISTS mfc_app_role_audit_insert ON public.payment_events;

DROP TRIGGER IF EXISTS trg_payment_events_immutable ON public.payment_events;
DROP FUNCTION IF EXISTS public.prevent_payment_events_mutation();

DROP INDEX IF EXISTS public.idx_payment_events_branch_order;
DROP INDEX IF EXISTS public.idx_payment_events_single_paid;
DROP TABLE IF EXISTS public.payment_events;

ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_payment_collected_amount_inr_check;
ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_payment_collected_by_type_check;
ALTER TABLE public.orders DROP COLUMN IF EXISTS payment_note;
ALTER TABLE public.orders DROP COLUMN IF EXISTS payment_collected_amount_inr;
ALTER TABLE public.orders DROP COLUMN IF EXISTS payment_collected_by_email;
ALTER TABLE public.orders DROP COLUMN IF EXISTS payment_collected_by_id;
ALTER TABLE public.orders DROP COLUMN IF EXISTS payment_collected_by_type;
ALTER TABLE public.orders DROP COLUMN IF EXISTS paid_at;

COMMIT;
