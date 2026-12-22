-- MFC V1 Batch 4 Rollback Script: 004_canonical_order_lifecycle.rollback.sql
-- Lossless recovery script restoring pre-Batch-4 statuses from `legacy_status`
-- (and mapping any new V1 statuses created post-migration to their closest legacy equivalent).
--
-- WARNING: Execute manually only during an approved rollback procedure.
-- Audit records in `order_lifecycle_audit_logs` are preserved for compliance.

BEGIN;

ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_status_check;
ALTER TABLE order_status_events DROP CONSTRAINT IF EXISTS order_status_events_status_check;

UPDATE orders
SET status = COALESCE(
  legacy_status,
  CASE status
    WHEN 'SUBMITTED' THEN 'ORDER_PLACED'
    WHEN 'ACCEPTED' THEN 'CONFIRMED'
    WHEN 'REJECTED' THEN 'CANCELLED'
    ELSE status
  END
);

UPDATE order_status_events
SET status = COALESCE(
  legacy_status,
  CASE status
    WHEN 'SUBMITTED' THEN 'ORDER_PLACED'
    WHEN 'ACCEPTED' THEN 'CONFIRMED'
    WHEN 'REJECTED' THEN 'CANCELLED'
    ELSE status
  END
);

ALTER TABLE orders
  ADD CONSTRAINT orders_status_check
  CHECK (status IN (
    'ORDER_PLACED',
    'CONFIRMED',
    'PREPARING',
    'READY_FOR_PICKUP',
    'OUT_FOR_DELIVERY',
    'DELIVERED',
    'CANCELLED'
  ));

COMMIT;
