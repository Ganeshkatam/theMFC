-- MFC V1 Migration: 012_rider_push_tokens.sql
--
-- Stores FCM device push tokens for native Android/iOS Rider app assignment alerts.
-- Strictly isolated from staff `users` and customer `customers` tables.

BEGIN;

CREATE TABLE IF NOT EXISTS rider_device_tokens (
  id TEXT PRIMARY KEY,
  rider_id TEXT NOT NULL REFERENCES riders(id) ON DELETE CASCADE,
  platform TEXT NOT NULL CHECK (platform IN ('android', 'ios', 'web')),
  token TEXT NOT NULL UNIQUE,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_rider_device_tokens_rider_active
  ON rider_device_tokens(rider_id, active)
  WHERE active = TRUE;

ALTER TABLE rider_device_tokens ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS mfc_app_role_all ON rider_device_tokens;
CREATE POLICY mfc_app_role_all ON rider_device_tokens
  FOR ALL TO mfc_app_role
  USING (TRUE) WITH CHECK (TRUE);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE rider_device_tokens TO mfc_app_role;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE rider_device_tokens FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE rider_device_tokens FROM authenticated;
  END IF;
END $$;

COMMIT;
