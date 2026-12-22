-- MFC V1 Batch 4 Migration: 004_canonical_order_lifecycle.sql
-- Additive, repeatable, idempotent migration to the canonical V1 order lifecycle:
--   SUBMITTED -> ACCEPTED | REJECTED
--
-- Preserves all existing order IDs, records, price snapshots, and pre-migration
-- statuses in `legacy_status` for lossless rollback/audit.

BEGIN;

-- 1. Additive columns on `orders`
ALTER TABLE orders ADD COLUMN IF NOT EXISTS customer_id TEXT REFERENCES customers(id) ON DELETE SET NULL;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS legacy_status TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS rejection_reason TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS reviewed_by TEXT REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_orders_customer_id ON orders(customer_id, created_at DESC) WHERE customer_id IS NOT NULL;

-- 2. Additive columns on `order_status_events`
ALTER TABLE order_status_events ADD COLUMN IF NOT EXISTS from_status TEXT;
ALTER TABLE order_status_events ADD COLUMN IF NOT EXISTS actor_id TEXT;
ALTER TABLE order_status_events ADD COLUMN IF NOT EXISTS actor_role TEXT;
ALTER TABLE order_status_events ADD COLUMN IF NOT EXISTS actor_email TEXT;
ALTER TABLE order_status_events ADD COLUMN IF NOT EXISTS reason TEXT;
ALTER TABLE order_status_events ADD COLUMN IF NOT EXISTS legacy_status TEXT;

-- 3. Drop legacy check constraints before remapping statuses
ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_status_check;
ALTER TABLE order_status_events DROP CONSTRAINT IF EXISTS order_status_events_status_check;

-- 4. Preserve original legacy statuses before remapping (idempotent: only when legacy_status IS NULL)
UPDATE orders
SET legacy_status = status
WHERE legacy_status IS NULL
  AND status NOT IN ('SUBMITTED', 'ACCEPTED', 'REJECTED');

UPDATE orders
SET status = CASE status
  WHEN 'ORDER_PLACED' THEN 'SUBMITTED'
  WHEN 'CONFIRMED' THEN 'ACCEPTED'
  WHEN 'PREPARING' THEN 'ACCEPTED'
  WHEN 'READY_FOR_PICKUP' THEN 'ACCEPTED'
  WHEN 'OUT_FOR_DELIVERY' THEN 'ACCEPTED'
  WHEN 'DELIVERED' THEN 'ACCEPTED'
  WHEN 'CANCELLED' THEN 'REJECTED'
  ELSE status
END
WHERE status NOT IN ('SUBMITTED', 'ACCEPTED', 'REJECTED');

UPDATE order_status_events
SET legacy_status = status
WHERE legacy_status IS NULL
  AND status NOT IN ('SUBMITTED', 'ACCEPTED', 'REJECTED');

UPDATE order_status_events
SET status = CASE status
  WHEN 'ORDER_PLACED' THEN 'SUBMITTED'
  WHEN 'CONFIRMED' THEN 'ACCEPTED'
  WHEN 'PREPARING' THEN 'ACCEPTED'
  WHEN 'READY_FOR_PICKUP' THEN 'ACCEPTED'
  WHEN 'OUT_FOR_DELIVERY' THEN 'ACCEPTED'
  WHEN 'DELIVERED' THEN 'ACCEPTED'
  WHEN 'CANCELLED' THEN 'REJECTED'
  ELSE status
END
WHERE status NOT IN ('SUBMITTED', 'ACCEPTED', 'REJECTED');

-- 5. Enforce canonical V1 status CHECK constraints
ALTER TABLE orders
  ADD CONSTRAINT orders_status_check
  CHECK (status IN ('SUBMITTED', 'ACCEPTED', 'REJECTED'));

ALTER TABLE order_status_events
  ADD CONSTRAINT order_status_events_status_check
  CHECK (status IN ('SUBMITTED', 'ACCEPTED', 'REJECTED'));

-- 6. Immutable append-only order lifecycle audit table
CREATE TABLE IF NOT EXISTS order_lifecycle_audit_logs (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
  branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE RESTRICT,
  actor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  actor_email TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  from_status TEXT,
  to_status TEXT NOT NULL CHECK (to_status IN ('SUBMITTED', 'ACCEPTED', 'REJECTED')),
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_order_lifecycle_audit_branch_created
  ON order_lifecycle_audit_logs(branch_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_order_lifecycle_audit_order_created
  ON order_lifecycle_audit_logs(order_id, created_at DESC);

CREATE OR REPLACE FUNCTION prevent_order_lifecycle_audit_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'order_lifecycle_audit_logs is append-only and immutable';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_order_lifecycle_audit_immutable ON order_lifecycle_audit_logs;
CREATE TRIGGER trg_order_lifecycle_audit_immutable
  BEFORE UPDATE OR DELETE ON order_lifecycle_audit_logs
  FOR EACH ROW EXECUTE FUNCTION prevent_order_lifecycle_audit_mutation();

ALTER TABLE order_lifecycle_audit_logs ENABLE ROW LEVEL SECURITY;

COMMIT;
