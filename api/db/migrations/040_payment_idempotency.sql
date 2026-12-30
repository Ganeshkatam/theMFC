-- MFC V1 Migration: 040_payment_idempotency.sql
--
-- Additive, idempotent migration for COD / cash collection idempotency:
--   - Adds nullable `idempotency_key` and `request_fingerprint` columns to
--     append-only `public.payment_events`
--   - Adds partial unique index enforcing global uniqueness of non-null
--     `idempotency_key` values across orders and branches
--
-- Preserves existing immutability trigger, RLS, and least-privilege
-- `mfc_app_role` grants (SELECT, INSERT only).

BEGIN;

ALTER TABLE public.payment_events
  ADD COLUMN IF NOT EXISTS idempotency_key TEXT;

ALTER TABLE public.payment_events
  ADD COLUMN IF NOT EXISTS request_fingerprint TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'payment_events_idempotency_key_len_check'
      AND conrelid = 'public.payment_events'::regclass
  ) THEN
    ALTER TABLE public.payment_events
      ADD CONSTRAINT payment_events_idempotency_key_len_check
      CHECK (
        idempotency_key IS NULL
        OR (char_length(idempotency_key) BETWEEN 8 AND 128)
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'payment_events_request_fingerprint_len_check'
      AND conrelid = 'public.payment_events'::regclass
  ) THEN
    ALTER TABLE public.payment_events
      ADD CONSTRAINT payment_events_request_fingerprint_len_check
      CHECK (
        request_fingerprint IS NULL
        OR char_length(request_fingerprint) = 64
      );
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_payment_events_idempotency_key
  ON public.payment_events(idempotency_key)
  WHERE idempotency_key IS NOT NULL;

COMMIT;
