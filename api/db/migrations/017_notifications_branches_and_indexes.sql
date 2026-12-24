-- MFC V1 Migration: 017_notifications_branches_and_indexes.sql
--
-- Additive, idempotent migration addressing approved Batch 20 gaps:
--   - DB-GAP-005: Independent `push_enabled` customer preference + `'push'` channel
--                 on `notification_templates` (retains `sms_enabled` untouched)
--   - DB-GAP-006: Operational metadata columns on `branches`
--   - DB-GAP-009: Default-address uniqueness & hot-query indexes

BEGIN;

-- 1. DB-GAP-005: Independent push_enabled preference (does not depend on in_app_enabled)
ALTER TABLE public.customer_notification_preferences
  ADD COLUMN IF NOT EXISTS push_enabled BOOLEAN NOT NULL DEFAULT TRUE;

DO $$
DECLARE
  con_name TEXT;
BEGIN
  SELECT c.conname INTO con_name
  FROM pg_constraint c
  JOIN pg_class t ON t.oid = c.conrelid
  JOIN pg_namespace n ON n.oid = t.relnamespace
  WHERE n.nspname = 'public'
    AND t.relname = 'notification_templates'
    AND c.contype = 'c'
    AND pg_get_constraintdef(c.oid) LIKE '%channel%';

  IF con_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.notification_templates DROP CONSTRAINT %I', con_name);
  END IF;
END $$;

ALTER TABLE public.notification_templates
  ADD CONSTRAINT notification_templates_channel_check
  CHECK (channel IN ('email', 'sms', 'in_app', 'push'));

-- 2. DB-GAP-006: Branch operational columns
ALTER TABLE public.branches
  ADD COLUMN IF NOT EXISTS active BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE public.branches
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE public.branches
  ADD COLUMN IF NOT EXISTS cod_enabled BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE public.branches
  ADD COLUMN IF NOT EXISTS delivery_radius_km DOUBLE PRECISION;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'branches_delivery_radius_km_check' AND conrelid = 'public.branches'::regclass
  ) THEN
    ALTER TABLE public.branches
      ADD CONSTRAINT branches_delivery_radius_km_check
      CHECK (delivery_radius_km IS NULL OR (delivery_radius_km > 0 AND delivery_radius_km <= 200));
  END IF;
END $$;

-- 3. DB-GAP-009: Integrity & performance indexes
CREATE UNIQUE INDEX IF NOT EXISTS idx_customer_addresses_default_unique
  ON public.customer_addresses(customer_id)
  WHERE is_default = TRUE;

CREATE INDEX IF NOT EXISTS idx_sessions_expires_at
  ON public.sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_customer_sessions_expires_at
  ON public.customer_sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_rider_sessions_expires_at
  ON public.rider_sessions(expires_at);

CREATE INDEX IF NOT EXISTS idx_orders_created_at
  ON public.orders(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_status_created_at
  ON public.orders(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_deliveries_rider_delivered
  ON public.deliveries(current_rider_id, status, delivered_at DESC NULLS LAST)
  WHERE current_rider_id IS NOT NULL;

COMMIT;
