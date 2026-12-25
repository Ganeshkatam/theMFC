-- MFC V1 Migration: 024_customer_carts.sql
--
-- Additive, idempotent migration introducing authenticated-only, server-side
-- PostgreSQL cart persistence (no guest carts, no browser-storage fallback):
--   - public.carts: one active cart per customer with optimistic concurrency `version`.
--   - public.cart_items: product/variant/pack line items with strict bounds and
--     NULL-safe line uniqueness.
--   - RLS enabled with backend-only runtime policies for `mfc_app_role`.

BEGIN;

CREATE TABLE IF NOT EXISTS public.carts (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'converted', 'abandoned')),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_carts_single_active_per_customer
  ON public.carts(customer_id)
  WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_carts_customer_status
  ON public.carts(customer_id, status);

CREATE TABLE IF NOT EXISTS public.cart_items (
  id TEXT PRIMARY KEY,
  cart_id TEXT NOT NULL REFERENCES public.carts(id) ON DELETE CASCADE,
  menu_item_id TEXT NOT NULL REFERENCES public.menu_items(id) ON DELETE CASCADE,
  variant_id BIGINT REFERENCES public.menu_item_variants(id) ON DELETE SET NULL,
  pack_multiplier DOUBLE PRECISION NOT NULL DEFAULT 1
    CHECK (pack_multiplier > 0 AND pack_multiplier <= 20),
  quantity INTEGER NOT NULL CHECK (quantity >= 1 AND quantity <= 50),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_cart_items_unique_line
  ON public.cart_items(cart_id, menu_item_id, COALESCE(variant_id, -1), pack_multiplier);

CREATE INDEX IF NOT EXISTS idx_cart_items_cart_id
  ON public.cart_items(cart_id);

CREATE INDEX IF NOT EXISTS idx_cart_items_menu_item_id
  ON public.cart_items(menu_item_id);

ALTER TABLE public.carts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cart_items ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'mfc_app_role') THEN
    REVOKE ALL ON TABLE public.carts FROM PUBLIC;
    REVOKE ALL ON TABLE public.cart_items FROM PUBLIC;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
      REVOKE ALL ON TABLE public.carts FROM anon;
      REVOKE ALL ON TABLE public.cart_items FROM anon;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
      REVOKE ALL ON TABLE public.carts FROM authenticated;
      REVOKE ALL ON TABLE public.cart_items FROM authenticated;
    END IF;

    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.carts TO mfc_app_role;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.cart_items TO mfc_app_role;

    IF NOT EXISTS (
      SELECT 1 FROM pg_policies
      WHERE schemaname = 'public' AND tablename = 'carts' AND policyname = 'carts_backend_all'
    ) THEN
      CREATE POLICY carts_backend_all ON public.carts
        FOR ALL TO mfc_app_role
        USING (true)
        WITH CHECK (true);
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_policies
      WHERE schemaname = 'public' AND tablename = 'cart_items' AND policyname = 'cart_items_backend_all'
    ) THEN
      CREATE POLICY cart_items_backend_all ON public.cart_items
        FOR ALL TO mfc_app_role
        USING (true)
        WITH CHECK (true);
    END IF;
  END IF;
END $$;

COMMIT;
