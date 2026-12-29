-- MFC V1 Migration: 035_delivery_live_location.sql
--
-- Additive, idempotent migration storing ONLY durable order drop-off
-- coordinates (`delivery_latitude`, `delivery_longitude`) on `orders`.
--
-- Ephemeral live rider GPS location (latitude, longitude, heading, accuracy,
-- timestamp) is stored strictly in Redis with a short TTL (`180s`) and is
-- intentionally NOT stored in PostgreSQL.

BEGIN;

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS delivery_latitude DOUBLE PRECISION;

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS delivery_longitude DOUBLE PRECISION;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_orders_delivery_lat_range'
      AND conrelid = 'public.orders'::regclass
  ) THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT chk_orders_delivery_lat_range
      CHECK (delivery_latitude IS NULL OR (delivery_latitude >= -90 AND delivery_latitude <= 90));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_orders_delivery_lng_range'
      AND conrelid = 'public.orders'::regclass
  ) THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT chk_orders_delivery_lng_range
      CHECK (delivery_longitude IS NULL OR (delivery_longitude >= -180 AND delivery_longitude <= 180));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_orders_delivery_coords_pair'
      AND conrelid = 'public.orders'::regclass
  ) THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT chk_orders_delivery_coords_pair
      CHECK ((delivery_latitude IS NULL) = (delivery_longitude IS NULL));
  END IF;
END $$;

COMMIT;
