-- MFC V1 Batch 7 Migration: 007_tracking_notifications_outbox.sql
-- Additive, repeatable, idempotent migration for:
--   - Transactional outbox (`outbox_events`) with idempotency, leases, retries, dead-letter
--   - Customer notification preferences (`customer_notification_preferences`)
--   - Notification templates (`notification_templates`)
--   - Notification delivery attempt history (`notification_deliveries`) with dedup_key

BEGIN;

-- 1. Transactional Outbox Events (B7.2)
CREATE TABLE IF NOT EXISTS outbox_events (
  id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL CHECK (event_type IN (
    'ORDER_SUBMITTED',
    'ORDER_ACCEPTED',
    'ORDER_REJECTED',
    'KITCHEN_READY',
    'RIDER_ASSIGNED',
    'RIDER_REASSIGNED',
    'DELIVERY_ACCEPTED',
    'DELIVERY_PICKED_UP',
    'DELIVERY_DELIVERED',
    'PICKUP_COMPLETED'
  )),
  aggregate_type TEXT NOT NULL,
  aggregate_id TEXT NOT NULL,
  branch_id TEXT REFERENCES branches(id) ON DELETE RESTRICT,
  customer_id TEXT REFERENCES customers(id) ON DELETE SET NULL,
  idempotency_key TEXT NOT NULL UNIQUE,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN (
    'PENDING',
    'PROCESSING',
    'SENT',
    'FAILED',
    'DEAD_LETTER'
  )),
  attempt_count INTEGER NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  max_attempts INTEGER NOT NULL DEFAULT 5 CHECK (max_attempts > 0 AND max_attempts <= 20),
  next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  locked_by TEXT,
  locked_until TIMESTAMPTZ,
  last_error TEXT,
  dead_lettered_at TIMESTAMPTZ,
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_outbox_claimable
  ON outbox_events(status, next_attempt_at ASC)
  WHERE status IN ('PENDING', 'FAILED');
CREATE INDEX IF NOT EXISTS idx_outbox_expired_lease
  ON outbox_events(locked_until ASC)
  WHERE status = 'PROCESSING';
CREATE INDEX IF NOT EXISTS idx_outbox_branch_status
  ON outbox_events(branch_id, status, created_at DESC);

-- 2. Customer Notification Preferences (B7.7)
CREATE TABLE IF NOT EXISTS customer_notification_preferences (
  customer_id TEXT PRIMARY KEY REFERENCES customers(id) ON DELETE CASCADE,
  email_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  sms_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  in_app_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Notification Templates (B7.7)
CREATE TABLE IF NOT EXISTS notification_templates (
  template_key TEXT NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('email', 'sms', 'in_app')),
  subject_template TEXT,
  body_template TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (template_key, channel)
);

-- Seed default templates idempotently
INSERT INTO notification_templates (template_key, channel, subject_template, body_template)
VALUES
  ('ORDER_SUBMITTED', 'in_app', 'Order Submitted', 'Your order {{orderId}} has been submitted and is awaiting branch review.'),
  ('ORDER_SUBMITTED', 'email', 'MFC Order {{orderId}} Received', 'We have received your order {{orderId}} at {{branchName}}.'),
  ('ORDER_ACCEPTED', 'in_app', 'Order Accepted', 'Great news! Your order {{orderId}} has been accepted and queued for preparation.'),
  ('ORDER_ACCEPTED', 'email', 'MFC Order {{orderId}} Accepted', 'Your order {{orderId}} has been accepted by {{branchName}}.'),
  ('ORDER_REJECTED', 'in_app', 'Order Rejected', 'Your order {{orderId}} could not be fulfilled: {{reason}}.'),
  ('ORDER_REJECTED', 'email', 'MFC Order {{orderId}} Update', 'Your order {{orderId}} was rejected by {{branchName}}. Reason: {{reason}}.'),
  ('KITCHEN_READY', 'in_app', 'Order Ready', 'Your order {{orderId}} is freshly prepared and ready!'),
  ('RIDER_ASSIGNED', 'in_app', 'Delivery Partner Assigned', 'A delivery partner has been assigned to your order {{orderId}}.'),
  ('RIDER_REASSIGNED', 'in_app', 'Delivery Partner Updated', 'A new delivery partner has been assigned to your order {{orderId}}.'),
  ('DELIVERY_PICKED_UP', 'in_app', 'Out for Delivery', 'Your order {{orderId}} has been picked up and is on the way.'),
  ('DELIVERY_DELIVERED', 'in_app', 'Order Delivered', 'Your order {{orderId}} has been delivered. Enjoy your meal!'),
  ('PICKUP_COMPLETED', 'in_app', 'Order Picked Up', 'Your pickup order {{orderId}} has been handed over. Thank you!')
ON CONFLICT (template_key, channel) DO NOTHING;

-- 4. Notification Delivery Attempt History with duplicate protection (B7.7)
CREATE TABLE IF NOT EXISTS notification_deliveries (
  id TEXT PRIMARY KEY,
  outbox_event_id TEXT NOT NULL REFERENCES outbox_events(id) ON DELETE RESTRICT,
  customer_id TEXT REFERENCES customers(id) ON DELETE SET NULL,
  order_id TEXT REFERENCES orders(id) ON DELETE SET NULL,
  channel TEXT NOT NULL CHECK (channel IN ('email', 'sms', 'in_app')),
  dedup_key TEXT NOT NULL UNIQUE,
  template_key TEXT NOT NULL,
  subject TEXT,
  body TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('PENDING', 'SENT', 'FAILED', 'SKIPPED')),
  provider_name TEXT,
  provider_message_id TEXT,
  error_message TEXT,
  attempt_count INTEGER NOT NULL DEFAULT 0,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notif_deliveries_customer_channel
  ON notification_deliveries(customer_id, channel, created_at DESC)
  WHERE customer_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_notif_deliveries_outbox
  ON notification_deliveries(outbox_event_id);

-- 5. Enable RLS on all Batch 7 tables
ALTER TABLE outbox_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE customer_notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification_deliveries ENABLE ROW LEVEL SECURITY;

COMMIT;
