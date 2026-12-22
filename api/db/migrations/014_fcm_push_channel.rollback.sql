-- Rollback for 014_fcm_push_channel.sql
-- Note: removes `'push'` delivery tracking rows before restoring the narrower CHECK constraint.
BEGIN;

DELETE FROM public.notification_deliveries WHERE channel = 'push';

ALTER TABLE public.notification_deliveries
  DROP CONSTRAINT IF EXISTS notification_deliveries_channel_check;

ALTER TABLE public.notification_deliveries
  ADD CONSTRAINT notification_deliveries_channel_check
  CHECK (channel IN ('email', 'sms', 'in_app'));

COMMIT;
