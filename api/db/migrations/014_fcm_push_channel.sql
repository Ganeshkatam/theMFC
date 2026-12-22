-- MFC V1 Migration: 014_fcm_push_channel.sql
--
-- Additive, idempotent migration widening `notification_deliveries.channel` CHECK
-- constraint to allow `'push'` rows for deduplicated FCM delivery tracking and
-- retry safety (never stores raw device tokens; uses hashed dedup_key).
-- Preserves all existing rows and does not change table grants or RLS policies.

BEGIN;

DO $$
DECLARE
  con_name TEXT;
BEGIN
  SELECT c.conname INTO con_name
  FROM pg_constraint c
  JOIN pg_class t ON t.oid = c.conrelid
  JOIN pg_namespace n ON n.oid = t.relnamespace
  WHERE n.nspname = 'public'
    AND t.relname = 'notification_deliveries'
    AND c.contype = 'c'
    AND pg_get_constraintdef(c.oid) LIKE '%channel%';

  IF con_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.notification_deliveries DROP CONSTRAINT %I', con_name);
  END IF;
END $$;

ALTER TABLE public.notification_deliveries
  ADD CONSTRAINT notification_deliveries_channel_check
  CHECK (channel IN ('email', 'sms', 'in_app', 'push'));

COMMIT;
