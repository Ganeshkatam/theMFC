-- MFC V1 Migration: 022_offers_promotions.sql
--
-- Additive, idempotent migration for first-class Offers & Promotions:
--   - `offers`: authoritative promotion rules, validity windows, usage limits,
--     branch/customer eligibility, and non-stacking (`stackable = FALSE`).
--   - `offer_products`: eligible menu items for product-scoped offers.
--   - `offer_categories`: eligible categories for category-scoped offers.
--   - `offer_redemptions`: immutable-amount redemption ledger (`applied` -> `reversed`
--     allowed only on whole-order cancellation; DELETE forbidden).
--   - Additive discount columns on `orders`.
--   - Does NOT modify migrations 004-021.

BEGIN;

CREATE TABLE IF NOT EXISTS public.offers (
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
  created_by TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  updated_by TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_offers_percentage_cap CHECK (discount_type <> 'percentage' OR discount_value <= 100),
  CONSTRAINT chk_offers_date_window CHECK (ends_at IS NULL OR ends_at > starts_at),
  CONSTRAINT chk_offers_usage_cap CHECK (total_usage_limit IS NULL OR used_count <= total_usage_limit)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_offers_coupon_code_unique
  ON public.offers(UPPER(coupon_code))
  WHERE coupon_code IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_offers_active_window
  ON public.offers(status, scope, starts_at, ends_at);

CREATE TABLE IF NOT EXISTS public.offer_products (
  offer_id TEXT NOT NULL REFERENCES public.offers(id) ON DELETE CASCADE,
  menu_item_id TEXT NOT NULL REFERENCES public.menu_items(id) ON DELETE CASCADE,
  PRIMARY KEY (offer_id, menu_item_id)
);

CREATE INDEX IF NOT EXISTS idx_offer_products_item ON public.offer_products(menu_item_id);

CREATE TABLE IF NOT EXISTS public.offer_categories (
  offer_id TEXT NOT NULL REFERENCES public.offers(id) ON DELETE CASCADE,
  category_id TEXT NOT NULL REFERENCES public.categories(id) ON DELETE CASCADE,
  PRIMARY KEY (offer_id, category_id)
);

CREATE INDEX IF NOT EXISTS idx_offer_categories_category ON public.offer_categories(category_id);

CREATE TABLE IF NOT EXISTS public.offer_redemptions (
  id TEXT PRIMARY KEY,
  offer_id TEXT NOT NULL REFERENCES public.offers(id) ON DELETE RESTRICT,
  order_id TEXT NOT NULL UNIQUE REFERENCES public.orders(id) ON DELETE RESTRICT,
  customer_id TEXT REFERENCES public.customers(id) ON DELETE SET NULL,
  guest_identity_hash TEXT,
  coupon_code TEXT,
  discount_amount_inr INTEGER NOT NULL CHECK (discount_amount_inr >= 0),
  order_subtotal_inr INTEGER NOT NULL CHECK (order_subtotal_inr >= 0),
  status TEXT NOT NULL DEFAULT 'applied' CHECK (status IN ('applied', 'reversed')),
  reversal_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reversed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_offer_redemptions_offer_created
  ON public.offer_redemptions(offer_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_offer_redemptions_customer
  ON public.offer_redemptions(offer_id, customer_id)
  WHERE customer_id IS NOT NULL AND status = 'applied';

CREATE INDEX IF NOT EXISTS idx_offer_redemptions_guest
  ON public.offer_redemptions(offer_id, guest_identity_hash)
  WHERE guest_identity_hash IS NOT NULL AND status = 'applied';

CREATE OR REPLACE FUNCTION prevent_offer_redemption_tampering()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'offer_redemptions records cannot be deleted';
  END IF;

  IF OLD.offer_id IS DISTINCT FROM NEW.offer_id
     OR OLD.order_id IS DISTINCT FROM NEW.order_id
     OR OLD.customer_id IS DISTINCT FROM NEW.customer_id
     OR OLD.guest_identity_hash IS DISTINCT FROM NEW.guest_identity_hash
     OR OLD.coupon_code IS DISTINCT FROM NEW.coupon_code
     OR OLD.discount_amount_inr IS DISTINCT FROM NEW.discount_amount_inr
     OR OLD.order_subtotal_inr IS DISTINCT FROM NEW.order_subtotal_inr
     OR OLD.created_at IS DISTINCT FROM NEW.created_at THEN
    RAISE EXCEPTION 'offer_redemptions financial fields are immutable';
  END IF;

  IF OLD.status = 'reversed' AND NEW.status <> 'reversed' THEN
    RAISE EXCEPTION 'reversed offer_redemptions cannot be re-applied';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_offer_redemptions_guard ON public.offer_redemptions;
CREATE TRIGGER trg_offer_redemptions_guard
  BEFORE UPDATE OR DELETE ON public.offer_redemptions
  FOR EACH ROW EXECUTE FUNCTION prevent_offer_redemption_tampering();

-- Additive promotion fields on orders
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS offer_id TEXT REFERENCES public.offers(id) ON DELETE SET NULL;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS coupon_code TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS discount_amount_inr INTEGER NOT NULL DEFAULT 0 CHECK (discount_amount_inr >= 0);
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS original_subtotal_inr INTEGER CHECK (original_subtotal_inr IS NULL OR original_subtotal_inr >= 0);
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS payable_total_inr INTEGER CHECK (payable_total_inr IS NULL OR payable_total_inr >= 0);

-- Enable RLS and grant least-privilege access strictly to mfc_app_role
ALTER TABLE public.offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.offer_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.offer_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.offer_redemptions ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.offers, public.offer_products, public.offer_categories, public.offer_redemptions FROM mfc_app_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.offers, public.offer_products, public.offer_categories TO mfc_app_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.offer_redemptions TO mfc_app_role;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE public.offers, public.offer_products, public.offer_categories, public.offer_redemptions FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE public.offers, public.offer_products, public.offer_categories, public.offer_redemptions FROM authenticated;
  END IF;
END $$;

DROP POLICY IF EXISTS mfc_app_role_all ON public.offers;
CREATE POLICY mfc_app_role_all ON public.offers FOR ALL TO mfc_app_role USING (TRUE) WITH CHECK (TRUE);

DROP POLICY IF EXISTS mfc_app_role_all ON public.offer_products;
CREATE POLICY mfc_app_role_all ON public.offer_products FOR ALL TO mfc_app_role USING (TRUE) WITH CHECK (TRUE);

DROP POLICY IF EXISTS mfc_app_role_all ON public.offer_categories;
CREATE POLICY mfc_app_role_all ON public.offer_categories FOR ALL TO mfc_app_role USING (TRUE) WITH CHECK (TRUE);

DROP POLICY IF EXISTS mfc_app_role_all ON public.offer_redemptions;
CREATE POLICY mfc_app_role_all ON public.offer_redemptions FOR ALL TO mfc_app_role USING (TRUE) WITH CHECK (TRUE);

COMMIT;
