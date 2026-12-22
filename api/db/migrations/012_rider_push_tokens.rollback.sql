-- Rollback for 012_rider_push_tokens.sql
BEGIN;

DROP TABLE IF EXISTS rider_device_tokens;

COMMIT;
