-- MFC V1 Batch 6 Migration: 006_pickup_and_rider_operations.sql
-- Additive, repeatable, idempotent migration for:
--   - Separate rider identity domain (`riders`, `rider_sessions`, `rider_branch_memberships`)
--   - Delivery lifecycle & atomic assignments (`deliveries`, `delivery_assignments`)
--   - Immutable delivery event history (`delivery_events`)
--   - Secure pickup handover records (`pickup_handovers`)

BEGIN;

-- 1. Separate Rider Identity Domain (isolated from staff `users` and `customers`)
CREATE TABLE IF NOT EXISTS riders (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK (btrim(name) <> ''),
  email TEXT NOT NULL UNIQUE,
  phone TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'revoked')),
  available BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_riders_email ON riders(email);
CREATE INDEX IF NOT EXISTS idx_riders_status_avail ON riders(status, available);

CREATE TABLE IF NOT EXISTS rider_sessions (
  id TEXT PRIMARY KEY,
  rider_id TEXT NOT NULL REFERENCES riders(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  user_agent TEXT,
  ip_address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_rider_sessions_token_hash ON rider_sessions(token_hash);
CREATE INDEX IF NOT EXISTS idx_rider_sessions_rider_id ON rider_sessions(rider_id);

CREATE TABLE IF NOT EXISTS rider_branch_memberships (
  id TEXT PRIMARY KEY,
  rider_id TEXT NOT NULL REFERENCES riders(id) ON DELETE CASCADE,
  branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE RESTRICT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'revoked')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (rider_id, branch_id)
);

CREATE INDEX IF NOT EXISTS idx_rider_branch_memberships_branch ON rider_branch_memberships(branch_id, status);

-- 2. Deliveries (one delivery record per delivery order)
CREATE TABLE IF NOT EXISTS deliveries (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL UNIQUE REFERENCES orders(id) ON DELETE RESTRICT,
  branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE RESTRICT,
  status TEXT NOT NULL CHECK (status IN ('UNASSIGNED', 'ASSIGNED', 'ACCEPTED', 'PICKED_UP', 'DELIVERED')),
  current_rider_id TEXT REFERENCES riders(id) ON DELETE SET NULL,
  verification_code_hash TEXT,
  verification_expires_at TIMESTAMPTZ,
  verified_at TIMESTAMPTZ,
  accepted_at TIMESTAMPTZ,
  picked_up_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_deliveries_branch_status ON deliveries(branch_id, status, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_deliveries_rider_status ON deliveries(current_rider_id, status) WHERE current_rider_id IS NOT NULL;

-- 3. Delivery Assignments (at most ONE ACTIVE assignment per delivery)
CREATE TABLE IF NOT EXISTS delivery_assignments (
  id TEXT PRIMARY KEY,
  delivery_id TEXT NOT NULL REFERENCES deliveries(id) ON DELETE RESTRICT,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
  branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE RESTRICT,
  rider_id TEXT NOT NULL REFERENCES riders(id) ON DELETE RESTRICT,
  status TEXT NOT NULL CHECK (status IN ('ACTIVE', 'REASSIGNED', 'COMPLETED', 'CANCELLED')),
  assigned_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  reason TEXT,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_delivery_assignments_active_unique
  ON delivery_assignments(delivery_id)
  WHERE status = 'ACTIVE';
CREATE INDEX IF NOT EXISTS idx_delivery_assignments_rider_status
  ON delivery_assignments(rider_id, status, assigned_at DESC);
CREATE INDEX IF NOT EXISTS idx_delivery_assignments_branch
  ON delivery_assignments(branch_id, assigned_at DESC);

-- 4. Immutable append-only delivery events & history
CREATE TABLE IF NOT EXISTS delivery_events (
  id TEXT PRIMARY KEY,
  delivery_id TEXT NOT NULL REFERENCES deliveries(id) ON DELETE RESTRICT,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
  branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE RESTRICT,
  actor_type TEXT NOT NULL CHECK (actor_type IN ('staff', 'rider', 'system')),
  actor_id TEXT,
  actor_email TEXT NOT NULL,
  action TEXT NOT NULL,
  from_status TEXT,
  to_status TEXT NOT NULL CHECK (to_status IN ('UNASSIGNED', 'ASSIGNED', 'ACCEPTED', 'PICKED_UP', 'DELIVERED')),
  rider_id TEXT REFERENCES riders(id) ON DELETE SET NULL,
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_delivery_events_delivery_created
  ON delivery_events(delivery_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_delivery_events_branch_created
  ON delivery_events(branch_id, created_at DESC);

CREATE OR REPLACE FUNCTION prevent_delivery_event_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'delivery_events is append-only and immutable';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_delivery_events_immutable ON delivery_events;
CREATE TRIGGER trg_delivery_events_immutable
  BEFORE UPDATE OR DELETE ON delivery_events
  FOR EACH ROW EXECUTE FUNCTION prevent_delivery_event_mutation();

-- 5. Secure Pickup Handover Records (unique per order, immutable after COMPLETED)
CREATE TABLE IF NOT EXISTS pickup_handovers (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL UNIQUE REFERENCES orders(id) ON DELETE RESTRICT,
  branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE RESTRICT,
  status TEXT NOT NULL CHECK (status IN ('PENDING', 'COMPLETED')),
  verification_code_hash TEXT,
  verification_expires_at TIMESTAMPTZ,
  handed_over_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  handed_over_at TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pickup_handovers_branch_status
  ON pickup_handovers(branch_id, status, created_at ASC);

CREATE OR REPLACE FUNCTION prevent_completed_handover_mutation()
RETURNS TRIGGER AS $$
BEGIN
  IF OLD.status = 'COMPLETED' THEN
    RAISE EXCEPTION 'Completed pickup_handovers records are immutable';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_pickup_handovers_immutable ON pickup_handovers;
CREATE TRIGGER trg_pickup_handovers_immutable
  BEFORE UPDATE OR DELETE ON pickup_handovers
  FOR EACH ROW EXECUTE FUNCTION prevent_completed_handover_mutation();

-- 6. Enable RLS on all Batch 6 tables
ALTER TABLE riders ENABLE ROW LEVEL SECURITY;
ALTER TABLE rider_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE rider_branch_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE deliveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE delivery_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE delivery_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE pickup_handovers ENABLE ROW LEVEL SECURITY;

COMMIT;
