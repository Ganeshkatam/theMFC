-- Rollback for 031_customer_profile_and_preferences.sql

BEGIN;

DROP POLICY IF EXISTS customer_preferences_backend_all ON public.customer_preferences;
DROP INDEX IF EXISTS public.idx_customer_addresses_customer_default;
DROP INDEX IF EXISTS public.idx_customer_preferences_branch;
DROP TABLE IF EXISTS public.customer_preferences;

ALTER TABLE public.customer_notification_preferences
  DROP COLUMN IF EXISTS promotional_offers_enabled,
  DROP COLUMN IF EXISTS reservation_updates_enabled,
  DROP COLUMN IF EXISTS order_updates_enabled;

ALTER TABLE public.customer_addresses
  DROP COLUMN IF EXISTS delivery_instructions,
  DROP COLUMN IF EXISTS state,
  DROP COLUMN IF EXISTS city,
  DROP COLUMN IF EXISTS address_line_2,
  DROP COLUMN IF EXISTS contact_number,
  DROP COLUMN IF EXISTS recipient_name;

ALTER TABLE public.customers
  DROP COLUMN IF EXISTS city,
  DROP COLUMN IF EXISTS gender,
  DROP COLUMN IF EXISTS date_of_birth,
  DROP COLUMN IF EXISTS phone_verified_at,
  DROP COLUMN IF EXISTS phone_verified,
  DROP COLUMN IF EXISTS phone;

COMMIT;
