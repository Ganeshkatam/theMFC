-- MFC V1 Migration: 035_delivery_live_location.sql
--
-- Additive, idempotent migration for real-time delivery tracking maps:
--   - Stores optional validated customer drop-off coordinates on `orders`
--     (`delivery_latitude`, `delivery_longitude`).
--   - Stores the active rider's latest GPS fix on `deliveries`
--     (`rider_latitude`, `rider_longitude`, `rider_heading`,
--      `rider_accuracy_m`, `rider_location_updated_at`).
--
-- Privacy:
--   - Application clears rider GPS columns on reassignment and on DELIVERED.
--   - API exposes drop-off and rider coordinates only to authorized callers
--     while the delivery is active.

BEGIN;

-- 1. Optional delivery destination coordinates on orders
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

-- 2. Active rider latest GPS fix on deliveries (overwritten in place, no history bloat)
ALTER TABLE public.deliveries
  ADD COLUMN IF NOT EXISTS rider_latitude DOUBLE PRECISION;

ALTER TABLE public.deliveries
  ADD COLUMN IF NOT EXISTS rider_longitude DOUBLE PRECISION;

ALTER TABLE public.deliveries
  ADD COLUMN IF NOT EXISTS rider_heading DOUBLE PRECISION;

ALTER TABLE public.deliveries
  ADD COLUMN IF NOT EXISTS rider_accuracy_m DOUBLE PRECISION;

ALTER TABLE public.deliveries
  ADD COLUMN IF NOT EXISTS rider_location_updated_at TIMESTAMPTZ;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_deliveries_rider_lat_range'
      AND conrelid = 'public.deliveries'::regclass
  ) THEN
    ALTER TABLE public.deliveries
      ADD CONSTRAINT chk_deliveries_rider_lat_range
      CHECK (rider_latitude IS NULL OR (rider_latitude >= -90 AND rider_latitude <= 90));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_deliveries_rider_lng_range'
      AND conrelid = 'public.deliveries'::regclass
  ) THEN
    ALTER TABLE public.deliveries
      ADD CONSTRAINT chk_deliveries_rider_lng_range
      CHECK (rider_longitude IS NULL OR (rider_longitude >= -180 AND rider_longitude <= 180));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_deliveries_rider_coords_pair'
      AND conrelid = 'public.deliveries'::regclass
  ) THEN
    ALTER TABLE public.deliveries
      ADD CONSTRAINT chk_deliveries_rider_coords_pair
      CHECK ((rider_latitude IS NULL) = (rider_longitude IS NULL));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_deliveries_rider_heading_range'
      AND conrelid = 'public.deliveries'::regclass
  ) THEN
    ALTER TABLE public.deliveries
      ADD CONSTRAINT chk_deliveries_rider_heading_range
      CHECK (rider_heading IS NULL OR (rider_heading >= 0 AND rider_heading <= 360));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_deliveries_rider_accuracy_range'
      AND conrelid = 'public.deliveries'::regclass
  ) THEN
    ALTER TABLE public.deliveries
      ADD CONSTRAINT chk_deliveries_rider_accuracy_range
      CHECK (rider_accuracy_m IS NULL OR (rider_accuracy_m >= 0 AND rider_accuracy_m <= 5000));
  END IF;
END $$;

COMMIT;
