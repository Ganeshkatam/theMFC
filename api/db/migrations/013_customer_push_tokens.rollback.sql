-- Rollback for 013_customer_push_tokens.sql
BEGIN;

DROP TABLE IF EXISTS customer_device_tokens;

COMMIT;
