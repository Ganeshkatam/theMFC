-- MFC V1 Migration: 021_customer_reviews.sql
--
-- Additive, idempotent migration for verified customer ratings & reviews:
--   - One review per completed/paid order (`UNIQUE(order_id)`).
--   - Public reads expose only sanitized display name, rating, optional comment,
--     and timestamp (never phone, email, order_id, or internal branch IDs).
--   - Does NOT modify migrations 004-020.

BEGIN;

CREATE TABLE IF NOT EXISTS public.customer_reviews (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL UNIQUE REFERENCES public.orders(id) ON DELETE RESTRICT,
  customer_id TEXT REFERENCES public.customers(id) ON DELETE SET NULL,
  reviewer_name TEXT NOT NULL CHECK (char_length(btrim(reviewer_name)) BETWEEN 1 AND 80),
  rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT CHECK (comment IS NULL OR char_length(comment) <= 600),
  visible BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_customer_reviews_visible_created
  ON public.customer_reviews(visible, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_customer_reviews_customer
  ON public.customer_reviews(customer_id)
  WHERE customer_id IS NOT NULL;

ALTER TABLE public.customer_reviews ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.customer_reviews FROM mfc_app_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.customer_reviews TO mfc_app_role;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE public.customer_reviews FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE public.customer_reviews FROM authenticated;
  END IF;
END $$;

DROP POLICY IF EXISTS mfc_app_role_all ON public.customer_reviews;
CREATE POLICY mfc_app_role_all ON public.customer_reviews
  FOR ALL TO mfc_app_role USING (TRUE) WITH CHECK (TRUE);

COMMIT;
