-- MFC V1 Batch 5 Migration: 005_kitchen_and_dine_in.sql
-- Additive, repeatable, idempotent migration for:
--   - Branch-scoped dining tables (`dining_tables`)
--   - Dine-in sessions with active-session uniqueness (`dine_in_sessions`)
--   - Kitchen tickets with unique order association (`kitchen_tickets`)
--   - Kitchen ticket item snapshots (`kitchen_ticket_items`)
--   - Immutable append-only kitchen ticket events (`kitchen_ticket_events`)
--   - Extending `orders.fulfillment` CHECK constraint to include `'dine_in'`
--   - Linking `orders.dine_in_session_id`

BEGIN;

-- 1. Branch-scoped dining tables (B5.2)
CREATE TABLE IF NOT EXISTS dining_tables (
  id TEXT PRIMARY KEY,
  branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE RESTRICT,
  table_code TEXT NOT NULL CHECK (btrim(table_code) <> ''),
  label TEXT NOT NULL CHECK (btrim(label) <> ''),
  capacity INTEGER NOT NULL CHECK (capacity > 0 AND capacity <= 50),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  available BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (branch_id, table_code)
);

CREATE INDEX IF NOT EXISTS idx_dining_tables_branch ON dining_tables(branch_id, table_code ASC);

-- 2. Dine-in sessions with strict active-session uniqueness per table (B5.3)
CREATE TABLE IF NOT EXISTS dine_in_sessions (
  id TEXT PRIMARY KEY,
  branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE RESTRICT,
  table_id TEXT NOT NULL REFERENCES dining_tables(id) ON DELETE RESTRICT,
  customer_id TEXT REFERENCES customers(id) ON DELETE SET NULL,
  status TEXT NOT NULL CHECK (status IN ('OPEN', 'CLOSED')),
  guest_count INTEGER NOT NULL DEFAULT 1 CHECK (guest_count > 0 AND guest_count <= 50),
  opened_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  closed_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  notes TEXT,
  opened_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  closed_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_dine_in_sessions_active_table
  ON dine_in_sessions(table_id)
  WHERE status = 'OPEN';
CREATE INDEX IF NOT EXISTS idx_dine_in_sessions_branch_status
  ON dine_in_sessions(branch_id, status, opened_at DESC);

-- 3. Additive `orders` support for dine-in fulfillment and session association
ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_fulfillment_check;
ALTER TABLE orders
  ADD CONSTRAINT orders_fulfillment_check
  CHECK (fulfillment IN ('pickup', 'delivery', 'dine_in'));

ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS dine_in_session_id TEXT REFERENCES dine_in_sessions(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_orders_dine_in_session
  ON orders(dine_in_session_id)
  WHERE dine_in_session_id IS NOT NULL;

-- 4. Kitchen tickets — unique ticket-to-order association (B5.4 & B5.5)
CREATE TABLE IF NOT EXISTS kitchen_tickets (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL UNIQUE REFERENCES orders(id) ON DELETE RESTRICT,
  branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE RESTRICT,
  fulfillment TEXT NOT NULL CHECK (fulfillment IN ('pickup', 'delivery', 'dine_in')),
  dine_in_session_id TEXT REFERENCES dine_in_sessions(id) ON DELETE SET NULL,
  status TEXT NOT NULL CHECK (status IN ('QUEUED', 'IN_PREPARATION', 'READY')),
  priority INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_kitchen_tickets_branch_status
  ON kitchen_tickets(branch_id, status, created_at ASC);

-- 5. Kitchen ticket item snapshots (B5.4)
CREATE TABLE IF NOT EXISTS kitchen_ticket_items (
  id BIGSERIAL PRIMARY KEY,
  ticket_id TEXT NOT NULL REFERENCES kitchen_tickets(id) ON DELETE CASCADE,
  order_item_id BIGINT REFERENCES order_items(id) ON DELETE SET NULL,
  product_id TEXT NOT NULL,
  name TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit TEXT NOT NULL,
  note TEXT
);

CREATE INDEX IF NOT EXISTS idx_kitchen_ticket_items_ticket ON kitchen_ticket_items(ticket_id);

-- 6. Immutable append-only kitchen ticket events & audit log (B5.7)
CREATE TABLE IF NOT EXISTS kitchen_ticket_events (
  id TEXT PRIMARY KEY,
  ticket_id TEXT NOT NULL REFERENCES kitchen_tickets(id) ON DELETE RESTRICT,
  branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE RESTRICT,
  actor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  actor_email TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  from_status TEXT,
  to_status TEXT NOT NULL CHECK (to_status IN ('QUEUED', 'IN_PREPARATION', 'READY')),
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_kitchen_ticket_events_ticket_created
  ON kitchen_ticket_events(ticket_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_kitchen_ticket_events_branch_created
  ON kitchen_ticket_events(branch_id, created_at DESC);

CREATE OR REPLACE FUNCTION prevent_kitchen_ticket_event_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'kitchen_ticket_events is append-only and immutable';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_kitchen_ticket_events_immutable ON kitchen_ticket_events;
CREATE TRIGGER trg_kitchen_ticket_events_immutable
  BEFORE UPDATE OR DELETE ON kitchen_ticket_events
  FOR EACH ROW EXECUTE FUNCTION prevent_kitchen_ticket_event_mutation();

-- 7. Enable RLS on all new Batch 5 tables
ALTER TABLE dining_tables ENABLE ROW LEVEL SECURITY;
ALTER TABLE dine_in_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE kitchen_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE kitchen_ticket_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE kitchen_ticket_events ENABLE ROW LEVEL SECURITY;

COMMIT;
