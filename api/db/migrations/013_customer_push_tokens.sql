-- MFC V1 Migration: 013_customer_push_tokens.sql
--
-- Stores FCM Web/Mobile push tokens for customer order lifecycle alerts.
-- Strictly isolated from `rider_device_tokens`, `customers`, and staff `users`.

BEGIN;

CREATE TABLE IF NOT EXISTS customer_device_tokens (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  platform TEXT NOT NULL CHECK (platform IN ('web', 'android', 'ios')),
  token TEXT NOT NULL UNIQUE,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_customer_device_tokens_customer_active
  ON customer_device_tokens(customer_id, active)
  WHERE active = TRUE;

ALTER TABLE customer_device_tokens ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS mfc_app_role_all ON customer_device_tokens;
CREATE POLICY mfc_app_role_all ON customer_device_tokens
  FOR ALL TO mfc_app_role
  USING (TRUE) WITH CHECK (TRUE);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE customer_device_tokens TO mfc_app_role;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE customer_device_tokens FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE customer_device_tokens FROM authenticated;
  END IF;
END $$;

COMMIT;
