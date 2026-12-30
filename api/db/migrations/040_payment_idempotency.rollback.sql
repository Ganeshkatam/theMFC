-- MFC V1 Rollback: 040_payment_idempotency.rollback.sql

BEGIN;

DROP INDEX IF EXISTS public.idx_payment_events_idempotency_key;

ALTER TABLE public.payment_events
  DROP CONSTRAINT IF EXISTS payment_events_request_fingerprint_len_check;

ALTER TABLE public.payment_events
  DROP CONSTRAINT IF EXISTS payment_events_idempotency_key_len_check;

ALTER TABLE public.payment_events
  DROP COLUMN IF EXISTS request_fingerprint;

ALTER TABLE public.payment_events
  DROP COLUMN IF EXISTS idempotency_key;

COMMIT;
