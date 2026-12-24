-- Rollback for 017_notifications_branches_and_indexes.sql
BEGIN;

DROP INDEX IF EXISTS public.idx_deliveries_rider_delivered;
DROP INDEX IF EXISTS public.idx_orders_status_created_at;
DROP INDEX IF EXISTS public.idx_orders_created_at;
DROP INDEX IF EXISTS public.idx_rider_sessions_expires_at;
DROP INDEX IF EXISTS public.idx_customer_sessions_expires_at;
DROP INDEX IF EXISTS public.idx_sessions_expires_at;
DROP INDEX IF EXISTS public.idx_customer_addresses_default_unique;

ALTER TABLE public.branches DROP CONSTRAINT IF EXISTS branches_delivery_radius_km_check;
ALTER TABLE public.branches DROP COLUMN IF EXISTS delivery_radius_km;
ALTER TABLE public.branches DROP COLUMN IF EXISTS cod_enabled;
ALTER TABLE public.branches DROP COLUMN IF EXISTS created_at;
ALTER TABLE public.branches DROP COLUMN IF EXISTS active;

DELETE FROM public.notification_templates WHERE channel = 'push';
ALTER TABLE public.notification_templates DROP CONSTRAINT IF EXISTS notification_templates_channel_check;
ALTER TABLE public.notification_templates
  ADD CONSTRAINT notification_templates_channel_check
  CHECK (channel IN ('email', 'sms', 'in_app'));

ALTER TABLE public.customer_notification_preferences DROP COLUMN IF EXISTS push_enabled;

COMMIT;
