-- MFC Supabase PostgreSQL Schema
-- All tables enable Row Level Security (RLS) with no public policies so browser clients
-- cannot query Postgres directly via Supabase PostgREST; the standalone API connects
-- using the privileged server role via DATABASE_URL.

CREATE TABLE IF NOT EXISTS brand_settings (
  id TEXT PRIMARY KEY DEFAULT 'default',
  data JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS branches (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  short_name TEXT NOT NULL,
  badge TEXT NOT NULL,
  address TEXT NOT NULL,
  pin TEXT NOT NULL,
  primary_phone TEXT NOT NULL,
  whatsapp_phone TEXT NOT NULL,
  secondary_phones JSONB NOT NULL DEFAULT '[]'::jsonb,
  hours_summary TEXT NOT NULL,
  hours_detail TEXT NOT NULL,
  is_hours_verified BOOLEAN NOT NULL DEFAULT FALSE,
  open_hour INTEGER NOT NULL CHECK (open_hour BETWEEN 0 AND 23),
  open_minute INTEGER NOT NULL CHECK (open_minute BETWEEN 0 AND 59),
  close_hour INTEGER NOT NULL CHECK (close_hour BETWEEN 0 AND 23),
  close_minute INTEGER NOT NULL CHECK (close_minute BETWEEN 0 AND 59),
  floors JSONB NOT NULL DEFAULT '[]'::jsonb,
  ratings_summary TEXT NOT NULL,
  google_maps_query TEXT NOT NULL,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  image_url TEXT,
  note TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  floor TEXT NOT NULL CHECK (floor IN ('ground', 'first')),
  subtitle TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS menu_items (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  floor TEXT NOT NULL CHECK (floor IN ('ground', 'first')),
  dietary TEXT NOT NULL CHECK (dietary IN ('veg', 'non-veg')),
  rate INTEGER CHECK (rate IS NULL OR rate >= 0),
  unit TEXT NOT NULL DEFAULT 'in-store',
  rate_source TEXT NOT NULL DEFAULT 'unlisted' CHECK (rate_source IN ('indiamart-ref', 'in-store-confirmed', 'unlisted')),
  available BOOLEAN NOT NULL DEFAULT TRUE,
  featured BOOLEAN NOT NULL DEFAULT FALSE,
  description TEXT,
  note TEXT,
  image_url TEXT NOT NULL CHECK (btrim(image_url) <> ''),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_menu_items_category ON menu_items(category_id);
CREATE INDEX IF NOT EXISTS idx_menu_items_available ON menu_items(available);

CREATE TABLE IF NOT EXISTS menu_item_variants (
  id BIGSERIAL PRIMARY KEY,
  menu_item_id TEXT NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  short_label TEXT NOT NULL,
  multiplier DOUBLE PRECISION NOT NULL CHECK (multiplier > 0 AND multiplier <= 20),
  override_rate INTEGER CHECK (override_rate IS NULL OR override_rate >= 0),
  available BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  UNIQUE (menu_item_id, label)
);

CREATE INDEX IF NOT EXISTS idx_menu_item_variants_item ON menu_item_variants(menu_item_id, sort_order ASC);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner', 'manager')),
  branch_id TEXT REFERENCES branches(id) ON DELETE SET NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_token_hash ON sessions(token_hash);
CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);

-- B1.4: Separate Customer Identity Domain (isolated from staff `users`)
CREATE TABLE IF NOT EXISTS customers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  email_verified_at TIMESTAMPTZ,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_customers_email ON customers(email);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE RESTRICT,
  branch_name TEXT NOT NULL,
  branch_phone TEXT NOT NULL,
  fulfillment TEXT NOT NULL CHECK (fulfillment IN ('pickup', 'delivery', 'dine_in')),
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  delivery_address TEXT,
  instructions TEXT,
  known_subtotal INTEGER NOT NULL DEFAULT 0 CHECK (known_subtotal >= 0),
  has_unlisted_rates BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL CHECK (status IN (
    'SUBMITTED',
    'ACCEPTED',
    'REJECTED'
  )),
  customer_message TEXT NOT NULL,
  customer_id TEXT REFERENCES customers(id) ON DELETE SET NULL,
  legacy_status TEXT,
  rejection_reason TEXT,
  reviewed_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  idempotency_key TEXT UNIQUE,
  idempotency_fingerprint TEXT,
  access_token_hash TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_orders_branch_status ON orders(branch_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS order_items (
  id BIGSERIAL PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES menu_items(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_rate INTEGER,
  unit TEXT NOT NULL,
  rate_label TEXT NOT NULL,
  line_subtotal INTEGER
);

CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON order_items(order_id);

CREATE TABLE IF NOT EXISTS order_status_events (
  id BIGSERIAL PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  from_status TEXT,
  message TEXT NOT NULL,
  actor_id TEXT,
  actor_role TEXT,
  actor_email TEXT,
  reason TEXT,
  legacy_status TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_order_events_order_id ON order_status_events(order_id);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  actor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  actor_email TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  target_id TEXT,
  details TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at DESC);

CREATE TABLE IF NOT EXISTS customer_sessions (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  csrf_token_hash TEXT NOT NULL,
  user_agent TEXT,
  ip_address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_customer_sessions_token_hash ON customer_sessions(token_hash);
CREATE INDEX IF NOT EXISTS idx_customer_sessions_customer_id ON customer_sessions(customer_id);

CREATE TABLE IF NOT EXISTS customer_addresses (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  tag TEXT NOT NULL CHECK (tag IN ('Home', 'Work', 'Other')),
  door_no TEXT NOT NULL,
  street TEXT NOT NULL,
  locality TEXT,
  pin TEXT NOT NULL CHECK (pin ~ '^[0-9]{6}$'),
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_customer_addresses_customer_id ON customer_addresses(customer_id);

CREATE TABLE IF NOT EXISTS customer_tokens (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  purpose TEXT NOT NULL CHECK (purpose IN ('email_verify', 'password_reset')),
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_customer_tokens_customer_purpose ON customer_tokens(customer_id, purpose);
CREATE INDEX IF NOT EXISTS idx_customer_tokens_hash ON customer_tokens(token_hash);

-- B2.2 & B2.7: Branch-scoped staff memberships, invitations, and immutable authorization audit logs
CREATE TABLE IF NOT EXISTS staff_branch_memberships (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE RESTRICT,
  role TEXT NOT NULL CHECK (role IN ('branch_manager', 'order_handover_staff', 'kitchen_staff')),
  status TEXT NOT NULL CHECK (status IN ('invited', 'active', 'suspended', 'revoked')),
  extra_permissions JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, branch_id)
);

CREATE INDEX IF NOT EXISTS idx_staff_memberships_branch ON staff_branch_memberships(branch_id, status);
CREATE INDEX IF NOT EXISTS idx_staff_memberships_user ON staff_branch_memberships(user_id);

CREATE TABLE IF NOT EXISTS staff_invitations (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE RESTRICT,
  role TEXT NOT NULL CHECK (role IN ('branch_manager', 'order_handover_staff', 'kitchen_staff')),
  token_hash TEXT NOT NULL UNIQUE,
  invited_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  accepted_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_staff_invitations_branch ON staff_invitations(branch_id);
CREATE INDEX IF NOT EXISTS idx_staff_invitations_token_hash ON staff_invitations(token_hash);

CREATE TABLE IF NOT EXISTS authorization_audit_logs (
  id TEXT PRIMARY KEY,
  actor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  actor_email TEXT NOT NULL,
  target_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  branch_id TEXT REFERENCES branches(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  previous_state JSONB,
  new_state JSONB,
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_authz_audit_branch_created ON authorization_audit_logs(branch_id, created_at DESC);

-- B3.2–B3.4 & B3.7: Branch-specific catalogue item/variant overrides and immutable price-change audit logs
CREATE TABLE IF NOT EXISTS branch_menu_item_overrides (
  id BIGSERIAL PRIMARY KEY,
  branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  menu_item_id TEXT NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
  override_rate INTEGER CHECK (override_rate IS NULL OR override_rate >= 0),
  available BOOLEAN,
  visible BOOLEAN NOT NULL DEFAULT TRUE,
  stock_qty INTEGER CHECK (stock_qty IS NULL OR stock_qty >= 0),
  low_stock_threshold INTEGER NOT NULL DEFAULT 5 CHECK (low_stock_threshold >= 0),
  updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (branch_id, menu_item_id)
);

CREATE INDEX IF NOT EXISTS idx_branch_item_overrides_branch ON branch_menu_item_overrides(branch_id);
CREATE INDEX IF NOT EXISTS idx_branch_item_overrides_item ON branch_menu_item_overrides(menu_item_id);

CREATE TABLE IF NOT EXISTS branch_variant_overrides (
  id BIGSERIAL PRIMARY KEY,
  branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  variant_id BIGINT NOT NULL REFERENCES menu_item_variants(id) ON DELETE CASCADE,
  override_rate INTEGER CHECK (override_rate IS NULL OR override_rate >= 0),
  available BOOLEAN,
  stock_qty INTEGER CHECK (stock_qty IS NULL OR stock_qty >= 0),
  low_stock_threshold INTEGER NOT NULL DEFAULT 5 CHECK (low_stock_threshold >= 0),
  updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (branch_id, variant_id)
);

CREATE INDEX IF NOT EXISTS idx_branch_variant_overrides_branch ON branch_variant_overrides(branch_id);
CREATE INDEX IF NOT EXISTS idx_branch_variant_overrides_variant ON branch_variant_overrides(variant_id);

CREATE TABLE IF NOT EXISTS catalogue_price_audit_logs (
  id TEXT PRIMARY KEY,
  actor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  actor_email TEXT NOT NULL,
  branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('item', 'variant')),
  entity_id TEXT NOT NULL,
  action TEXT NOT NULL,
  previous_state JSONB,
  new_state JSONB,
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cat_price_audit_branch_created ON catalogue_price_audit_logs(branch_id, created_at DESC);

CREATE OR REPLACE FUNCTION prevent_catalogue_audit_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'catalogue_price_audit_logs is append-only and immutable';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_cat_price_audit_immutable ON catalogue_price_audit_logs;
CREATE TRIGGER trg_cat_price_audit_immutable
  BEFORE UPDATE OR DELETE ON catalogue_price_audit_logs
  FOR EACH ROW EXECUTE FUNCTION prevent_catalogue_audit_mutation();

CREATE OR REPLACE FUNCTION prevent_authz_audit_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'authorization_audit_logs is append-only and immutable';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_authz_audit_immutable ON authorization_audit_logs;
CREATE TRIGGER trg_authz_audit_immutable
  BEFORE UPDATE OR DELETE ON authorization_audit_logs
  FOR EACH ROW EXECUTE FUNCTION prevent_authz_audit_mutation();

-- Enable RLS on every table (deny all direct browser/anon PostgREST access)
ALTER TABLE brand_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE menu_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE menu_item_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE customer_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE customer_addresses ENABLE ROW LEVEL SECURITY;
ALTER TABLE customer_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE staff_branch_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE staff_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE authorization_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE branch_menu_item_overrides ENABLE ROW LEVEL SECURITY;
ALTER TABLE branch_variant_overrides ENABLE ROW LEVEL SECURITY;
ALTER TABLE catalogue_price_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_status_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS customer_reviews (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL UNIQUE REFERENCES orders(id) ON DELETE RESTRICT,
  customer_id TEXT REFERENCES customers(id) ON DELETE SET NULL,
  reviewer_name TEXT NOT NULL CHECK (char_length(btrim(reviewer_name)) BETWEEN 1 AND 80),
  rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT CHECK (comment IS NULL OR char_length(comment) <= 600),
  visible BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_customer_reviews_visible_created
  ON customer_reviews(visible, created_at DESC);

ALTER TABLE customer_reviews ENABLE ROW LEVEL SECURITY;

-- Offers & Promotions (Migration 022)
CREATE TABLE IF NOT EXISTS offers (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL CHECK (char_length(btrim(title)) BETWEEN 2 AND 120),
  description TEXT CHECK (description IS NULL OR char_length(description) <= 400),
  badge_label TEXT CHECK (badge_label IS NULL OR char_length(btrim(badge_label)) BETWEEN 1 AND 32),
  coupon_code TEXT CHECK (coupon_code IS NULL OR coupon_code ~ '^[A-Z0-9_-]{3,32}$'),
  discount_type TEXT NOT NULL CHECK (discount_type IN ('percentage', 'fixed_amount')),
  discount_value NUMERIC(10, 2) NOT NULL CHECK (discount_value > 0),
  scope TEXT NOT NULL CHECK (scope IN ('product', 'category', 'cart')),
  min_order_inr INTEGER NOT NULL DEFAULT 0 CHECK (min_order_inr >= 0),
  max_discount_inr INTEGER CHECK (max_discount_inr IS NULL OR max_discount_inr > 0),
  total_usage_limit INTEGER CHECK (total_usage_limit IS NULL OR total_usage_limit > 0),
  per_customer_usage_limit INTEGER CHECK (per_customer_usage_limit IS NULL OR per_customer_usage_limit > 0),
  used_count INTEGER NOT NULL DEFAULT 0 CHECK (used_count >= 0),
  customer_eligibility TEXT NOT NULL DEFAULT 'all' CHECK (customer_eligibility IN ('all', 'authenticated', 'new_customer')),
  branch_ids JSONB,
  stackable BOOLEAN NOT NULL DEFAULT FALSE CHECK (stackable = FALSE),
  show_banner BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('draft', 'active', 'paused', 'expired')),
  starts_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ends_at TIMESTAMPTZ,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_offers_percentage_cap CHECK (discount_type <> 'percentage' OR discount_value <= 100),
  CONSTRAINT chk_offers_date_window CHECK (ends_at IS NULL OR ends_at > starts_at),
  CONSTRAINT chk_offers_usage_cap CHECK (total_usage_limit IS NULL OR used_count <= total_usage_limit)
);

CREATE TABLE IF NOT EXISTS offer_products (
  offer_id TEXT NOT NULL REFERENCES offers(id) ON DELETE CASCADE,
  menu_item_id TEXT NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
  PRIMARY KEY (offer_id, menu_item_id)
);

CREATE TABLE IF NOT EXISTS offer_categories (
  offer_id TEXT NOT NULL REFERENCES offers(id) ON DELETE CASCADE,
  category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  PRIMARY KEY (offer_id, category_id)
);

CREATE TABLE IF NOT EXISTS offer_redemptions (
  id TEXT PRIMARY KEY,
  offer_id TEXT NOT NULL REFERENCES offers(id) ON DELETE RESTRICT,
  order_id TEXT NOT NULL UNIQUE REFERENCES orders(id) ON DELETE RESTRICT,
  customer_id TEXT REFERENCES customers(id) ON DELETE SET NULL,
  guest_identity_hash TEXT,
  coupon_code TEXT,
  discount_amount_inr INTEGER NOT NULL CHECK (discount_amount_inr >= 0),
  order_subtotal_inr INTEGER NOT NULL CHECK (order_subtotal_inr >= 0),
  status TEXT NOT NULL DEFAULT 'applied' CHECK (status IN ('applied', 'reversed')),
  reversal_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reversed_at TIMESTAMPTZ
);

ALTER TABLE offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE offer_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE offer_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE offer_redemptions ENABLE ROW LEVEL SECURITY;

-- Phase 1: Authenticated-only PostgreSQL customer carts (no guest carts)
CREATE TABLE IF NOT EXISTS carts (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'converted', 'abandoned')),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_carts_single_active_per_customer
  ON carts(customer_id)
  WHERE status = 'active';

CREATE TABLE IF NOT EXISTS cart_items (
  id TEXT PRIMARY KEY,
  cart_id TEXT NOT NULL REFERENCES carts(id) ON DELETE CASCADE,
  menu_item_id TEXT NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
  variant_id BIGINT REFERENCES menu_item_variants(id) ON DELETE SET NULL,
  pack_multiplier DOUBLE PRECISION NOT NULL DEFAULT 1
    CHECK (pack_multiplier > 0 AND pack_multiplier <= 20),
  quantity INTEGER NOT NULL CHECK (quantity >= 1 AND quantity <= 50),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_cart_items_unique_line
  ON cart_items(cart_id, menu_item_id, COALESCE(variant_id, -1), pack_multiplier);

CREATE INDEX IF NOT EXISTS idx_cart_items_cart_id ON cart_items(cart_id);
CREATE INDEX IF NOT EXISTS idx_cart_items_menu_item_id ON cart_items(menu_item_id);

ALTER TABLE carts ENABLE ROW LEVEL SECURITY;
ALTER TABLE cart_items ENABLE ROW LEVEL SECURITY;
