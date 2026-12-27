-- MFC V1 Migration: 030_legal_policies.sql
--
-- Additive, idempotent migration introducing:
--   1. public.legal_policies        — active published legal policy per slug
--   2. public.legal_policy_versions — immutable version history for every publish
--   3. public.policy_acceptances    — customer acceptance records with version & timestamp
--
-- Scope: MFC restaurant operations only (Thagarapuvalasa and Sangivalasa branches,
-- delivery, pickup, dine-in, reservations, and online ordering).
--
-- NOTE: Does NOT modify migrations 004-029. Do NOT run against production without explicit authorization.

BEGIN;

CREATE TABLE IF NOT EXISTS public.legal_policies (
  slug TEXT PRIMARY KEY CHECK (
    slug IN (
      'privacy-policy',
      'terms-and-conditions',
      'refund-and-cancellation-policy',
      'delivery-policy',
      'cookie-policy'
    )
  ),
  title TEXT NOT NULL CHECK (char_length(btrim(title)) BETWEEN 3 AND 120),
  eyebrow TEXT NOT NULL DEFAULT 'Legal' CHECK (char_length(btrim(eyebrow)) BETWEEN 2 AND 40),
  summary TEXT NOT NULL CHECK (char_length(btrim(summary)) BETWEEN 10 AND 400),
  version TEXT NOT NULL CHECK (version ~ '^[0-9]+\.[0-9]+\.[0-9]+$'),
  effective_date DATE NOT NULL,
  last_updated DATE NOT NULL,
  sections_json JSONB NOT NULL CHECK (jsonb_typeof(sections_json) = 'array'),
  published BOOLEAN NOT NULL DEFAULT TRUE,
  updated_by TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.legal_policy_versions (
  id TEXT PRIMARY KEY,
  policy_slug TEXT NOT NULL REFERENCES public.legal_policies(slug) ON DELETE RESTRICT,
  version TEXT NOT NULL CHECK (version ~ '^[0-9]+\.[0-9]+\.[0-9]+$'),
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  effective_date DATE NOT NULL,
  last_updated DATE NOT NULL,
  sections_json JSONB NOT NULL CHECK (jsonb_typeof(sections_json) = 'array'),
  change_note TEXT CHECK (change_note IS NULL OR char_length(change_note) <= 300),
  published_by TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  published_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (policy_slug, version)
);

CREATE INDEX IF NOT EXISTS idx_legal_policy_versions_slug_time
  ON public.legal_policy_versions(policy_slug, published_at DESC);

CREATE TABLE IF NOT EXISTS public.policy_acceptances (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  policy_slug TEXT NOT NULL REFERENCES public.legal_policies(slug) ON DELETE RESTRICT,
  policy_version TEXT NOT NULL CHECK (policy_version ~ '^[0-9]+\.[0-9]+\.[0-9]+$'),
  context TEXT NOT NULL CHECK (context IN ('registration', 'checkout', 'account_update')),
  order_id TEXT REFERENCES public.orders(id) ON DELETE SET NULL,
  accepted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_policy_acceptances_customer_time
  ON public.policy_acceptances(customer_id, accepted_at DESC);

CREATE INDEX IF NOT EXISTS idx_policy_acceptances_order
  ON public.policy_acceptances(order_id)
  WHERE order_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_policy_acceptances_slug_version
  ON public.policy_acceptances(policy_slug, policy_version);

-- Enable RLS and restrict direct anonymous/authenticated table access
ALTER TABLE public.legal_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.legal_policy_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.policy_acceptances ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'mfc_app_role') THEN
    REVOKE ALL ON TABLE public.legal_policies FROM PUBLIC;
    REVOKE ALL ON TABLE public.legal_policy_versions FROM PUBLIC;
    REVOKE ALL ON TABLE public.policy_acceptances FROM PUBLIC;

    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
      REVOKE ALL ON TABLE public.legal_policies FROM anon;
      REVOKE ALL ON TABLE public.legal_policy_versions FROM anon;
      REVOKE ALL ON TABLE public.policy_acceptances FROM anon;
    END IF;

    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
      REVOKE ALL ON TABLE public.legal_policies FROM authenticated;
      REVOKE ALL ON TABLE public.legal_policy_versions FROM authenticated;
      REVOKE ALL ON TABLE public.policy_acceptances FROM authenticated;
    END IF;

    REVOKE ALL ON TABLE public.legal_policies FROM mfc_app_role;
    REVOKE ALL ON TABLE public.legal_policy_versions FROM mfc_app_role;
    REVOKE ALL ON TABLE public.policy_acceptances FROM mfc_app_role;

    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.legal_policies TO mfc_app_role;
    GRANT SELECT, INSERT ON TABLE public.legal_policy_versions TO mfc_app_role;
    GRANT SELECT, INSERT ON TABLE public.policy_acceptances TO mfc_app_role;

    IF NOT EXISTS (
      SELECT 1 FROM pg_policies
      WHERE schemaname = 'public' AND tablename = 'legal_policies' AND policyname = 'legal_policies_backend_all'
    ) THEN
      CREATE POLICY legal_policies_backend_all ON public.legal_policies
        FOR ALL TO mfc_app_role USING (true) WITH CHECK (true);
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_policies
      WHERE schemaname = 'public' AND tablename = 'legal_policy_versions' AND policyname = 'legal_policy_versions_backend_all'
    ) THEN
      CREATE POLICY legal_policy_versions_backend_all ON public.legal_policy_versions
        FOR ALL TO mfc_app_role USING (true) WITH CHECK (true);
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_policies
      WHERE schemaname = 'public' AND tablename = 'policy_acceptances' AND policyname = 'policy_acceptances_backend_all'
    ) THEN
      CREATE POLICY policy_acceptances_backend_all ON public.policy_acceptances
        FOR ALL TO mfc_app_role USING (true) WITH CHECK (true);
    END IF;
  END IF;
END $$;

COMMIT;
