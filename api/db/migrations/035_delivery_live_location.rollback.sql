-- Rollback for 035_delivery_live_location.sql

BEGIN;

ALTER TABLE public.orders
  DROP CONSTRAINT IF EXISTS chk_orders_delivery_coords_pair;
ALTER TABLE public.orders
  DROP CONSTRAINT IF EXISTS chk_orders_delivery_lng_range;
ALTER TABLE public.orders
  DROP CONSTRAINT IF EXISTS chk_orders_delivery_lat_range;
ALTER TABLE public.orders
  DROP COLUMN IF EXISTS delivery_longitude;
ALTER TABLE public.orders
  DROP COLUMN IF EXISTS delivery_latitude;

COMMIT;
