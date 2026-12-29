-- Rollback for 035_delivery_live_location.sql

BEGIN;

ALTER TABLE public.deliveries
  DROP CONSTRAINT IF EXISTS chk_deliveries_rider_accuracy_range;
ALTER TABLE public.deliveries
  DROP CONSTRAINT IF EXISTS chk_deliveries_rider_heading_range;
ALTER TABLE public.deliveries
  DROP CONSTRAINT IF EXISTS chk_deliveries_rider_coords_pair;
ALTER TABLE public.deliveries
  DROP CONSTRAINT IF EXISTS chk_deliveries_rider_lng_range;
ALTER TABLE public.deliveries
  DROP CONSTRAINT IF EXISTS chk_deliveries_rider_lat_range;
ALTER TABLE public.deliveries
  DROP COLUMN IF EXISTS rider_location_updated_at;
ALTER TABLE public.deliveries
  DROP COLUMN IF EXISTS rider_accuracy_m;
ALTER TABLE public.deliveries
  DROP COLUMN IF EXISTS rider_heading;
ALTER TABLE public.deliveries
  DROP COLUMN IF EXISTS rider_longitude;
ALTER TABLE public.deliveries
  DROP COLUMN IF EXISTS rider_latitude;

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
