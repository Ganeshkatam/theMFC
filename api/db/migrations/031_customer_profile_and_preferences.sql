-- MFC V1 Migration: 031_customer_profile_and_preferences.sql
--
-- Additive, idempotent migration extending existing customer tables and adding
-- customer_preferences for the complete My Profile experience:
--   1. public.customers                         — optional phone (+ verification flags), DOB, gender, city
--   2. public.customer_addresses                — recipient_name, contact_number, address_line_2, city, state, delivery_instructions
--   3. public.customer_notification_preferences — topic preferences (order updates, reservation updates, promotional offers)
--   4. public.customer_preferences              — preferred ordering mode & preferred participating V1 branch
--
-- Security model: trusted-backend-rls (mfc_app_role only; zero direct anon/authenticated access).
-- Do NOT store authentication passwords outside customers.password_hash.

BEGIN;

-- 1. Extend customers with optional profile metadata (keeps email/password_hash unchanged)
ALTER TABLE public.customers
  ADD COLUMN IF NOT EXISTS phone TEXT
    CHECK (phone IS NULL OR phone ~ '^\+91[6-9][0-9]{9}$'),
  ADD COLUMN IF NOT EXISTS phone_verified BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS phone_verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS date_of_birth DATE
    CHECK (date_of_birth IS NULL OR date_of_birth <= CURRENT_DATE),
  ADD COLUMN IF NOT EXISTS gender TEXT
    CHECK (gender IS NULL OR gender IN ('male', 'female', 'other', 'prefer_not_to_say')),
  ADD COLUMN IF NOT EXISTS city TEXT
    CHECK (city IS NULL OR char_length(btrim(city)) BETWEEN 2 AND 80);

-- 2. Extend customer_addresses with full recipient and delivery metadata
ALTER TABLE public.customer_addresses
  ADD COLUMN IF NOT EXISTS recipient_name TEXT
    CHECK (recipient_name IS NULL OR char_length(btrim(recipient_name)) <= 80),
  ADD COLUMN IF NOT EXISTS contact_number TEXT
    CHECK (contact_number IS NULL OR contact_number ~ '^\+91[6-9][0-9]{9}$'),
  ADD COLUMN IF NOT EXISTS address_line_2 TEXT
    CHECK (address_line_2 IS NULL OR char_length(btrim(address_line_2)) <= 160),
  ADD COLUMN IF NOT EXISTS city TEXT
    CHECK (city IS NULL OR char_length(btrim(city)) <= 80),
  ADD COLUMN IF NOT EXISTS state TEXT
    CHECK (state IS NULL OR char_length(btrim(state)) <= 80),
  ADD COLUMN IF NOT EXISTS delivery_instructions TEXT
    CHECK (delivery_instructions IS NULL OR char_length(btrim(delivery_instructions)) <= 300);

-- 3. Extend customer_notification_preferences with topic toggles
ALTER TABLE public.customer_notification_preferences
  ADD COLUMN IF NOT EXISTS order_updates_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS reservation_updates_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS promotional_offers_enabled BOOLEAN NOT NULL DEFAULT FALSE;

-- 4. Create customer_preferences table (strictly V1 participating branches only)
CREATE TABLE IF NOT EXISTS public.customer_preferences (
  customer_id TEXT PRIMARY KEY REFERENCES public.customers(id) ON DELETE CASCADE,
  preferred_fulfillment TEXT NOT NULL DEFAULT 'delivery'
    CHECK (preferred_fulfillment IN ('delivery', 'pickup', 'dine_in')),
  preferred_branch_id TEXT REFERENCES public.branches(id) ON DELETE SET NULL
    CHECK (preferred_branch_id IS NULL OR preferred_branch_id IN ('thagarapuvalasa', 'sangivalasa')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_customer_preferences_branch
  ON public.customer_preferences(preferred_branch_id)
  WHERE preferred_branch_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_customer_addresses_customer_default
  ON public.customer_addresses(customer_id, is_default DESC, created_at DESC);

-- Ensure single default address per customer invariant remains present
CREATE UNIQUE INDEX IF NOT EXISTS idx_customer_addresses_single_default
  ON public.customer_addresses(customer_id)
  WHERE is_default = TRUE;

ALTER TABLE public.customer_preferences ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'mfc_app_role') THEN
    REVOKE ALL ON TABLE public.customer_preferences FROM PUBLIC;

    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
      REVOKE ALL ON TABLE public.customer_preferences FROM anon;
    END IF;

    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
      REVOKE ALL ON TABLE public.customer_preferences FROM authenticated;
    END IF;

    REVOKE ALL ON TABLE public.customer_preferences FROM mfc_app_role;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.customer_preferences TO mfc_app_role;

    IF NOT EXISTS (
      SELECT 1 FROM pg_policies
      WHERE schemaname = 'public'
        AND tablename = 'customer_preferences'
        AND policyname = 'customer_preferences_backend_all'
    ) THEN
      CREATE POLICY customer_preferences_backend_all ON public.customer_preferences
        FOR ALL TO mfc_app_role USING (true) WITH CHECK (true);
    END IF;
  END IF;
END $$;

COMMIT;
