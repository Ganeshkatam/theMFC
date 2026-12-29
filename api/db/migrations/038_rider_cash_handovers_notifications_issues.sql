-- MFC V1 Migration: 038_rider_cash_handovers_notifications_issues.sql
--
-- Adds durable tables backing full Rider App operations:
--   1. rider_cash_handovers        — branch cash handover records submitted by riders
--   2. rider_cash_handover_orders  — join table preventing double handover of any COD order
--   3. rider_notifications         — persisted rider inbox (orders / updates / branch)
--   4. rider_issue_reports         — rider-submitted operational issues & feedback
--
-- Security model: trusted-backend-rls (mfc_app_role only; zero direct anon/authenticated access).

BEGIN;

CREATE TABLE IF NOT EXISTS public.rider_cash_handovers (
  id TEXT PRIMARY KEY,
  rider_id TEXT NOT NULL REFERENCES public.riders(id) ON DELETE RESTRICT,
  branch_id TEXT NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
  handover_date DATE NOT NULL,
  total_amount_inr INTEGER NOT NULL CHECK (total_amount_inr > 0),
  order_count INTEGER NOT NULL CHECK (order_count > 0),
  status TEXT NOT NULL DEFAULT 'submitted'
    CHECK (status IN ('submitted', 'confirmed', 'disputed')),
  note TEXT CHECK (note IS NULL OR char_length(note) <= 500),
  confirmed_by TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  confirmed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_rider_cash_handovers_rider_date
  ON public.rider_cash_handovers(rider_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_rider_cash_handovers_branch_status
  ON public.rider_cash_handovers(branch_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS public.rider_cash_handover_orders (
  handover_id TEXT NOT NULL REFERENCES public.rider_cash_handovers(id) ON DELETE CASCADE,
  order_id TEXT NOT NULL UNIQUE REFERENCES public.orders(id) ON DELETE RESTRICT,
  amount_inr INTEGER NOT NULL CHECK (amount_inr > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (handover_id, order_id)
);

CREATE TABLE IF NOT EXISTS public.rider_notifications (
  id TEXT PRIMARY KEY,
  rider_id TEXT NOT NULL REFERENCES public.riders(id) ON DELETE CASCADE,
  category TEXT NOT NULL DEFAULT 'orders'
    CHECK (category IN ('orders', 'updates', 'branch')),
  title TEXT NOT NULL CHECK (btrim(title) <> '' AND char_length(title) <= 120),
  body TEXT NOT NULL CHECK (char_length(body) <= 500),
  order_id TEXT REFERENCES public.orders(id) ON DELETE SET NULL,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_rider_notifications_rider_created
  ON public.rider_notifications(rider_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_rider_notifications_rider_unread
  ON public.rider_notifications(rider_id, read_at)
  WHERE read_at IS NULL;

CREATE TABLE IF NOT EXISTS public.rider_issue_reports (
  id TEXT PRIMARY KEY,
  rider_id TEXT NOT NULL REFERENCES public.riders(id) ON DELETE CASCADE,
  branch_id TEXT REFERENCES public.branches(id) ON DELETE SET NULL,
  order_id TEXT REFERENCES public.orders(id) ON DELETE SET NULL,
  category TEXT NOT NULL DEFAULT 'delivery'
    CHECK (category IN ('delivery', 'payment', 'app', 'branch', 'other')),
  description TEXT NOT NULL CHECK (char_length(btrim(description)) BETWEEN 5 AND 1000),
  status TEXT NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'resolved')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_rider_issue_reports_rider_created
  ON public.rider_issue_reports(rider_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_rider_issue_reports_status_created
  ON public.rider_issue_reports(status, created_at DESC);

ALTER TABLE public.rider_cash_handovers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rider_cash_handover_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rider_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rider_issue_reports ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  tbl TEXT;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'mfc_app_role') THEN
    FOREACH tbl IN ARRAY ARRAY[
      'rider_cash_handovers',
      'rider_cash_handover_orders',
      'rider_notifications',
      'rider_issue_reports'
    ]
    LOOP
      EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC', tbl);
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon', tbl);
      END IF;
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        EXECUTE format('REVOKE ALL ON TABLE public.%I FROM authenticated', tbl);
      END IF;
      EXECUTE format('REVOKE ALL ON TABLE public.%I FROM mfc_app_role', tbl);
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO mfc_app_role', tbl);
      IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = tbl
          AND policyname = tbl || '_backend_all'
      ) THEN
        EXECUTE format(
          'CREATE POLICY %I ON public.%I FOR ALL TO mfc_app_role USING (true) WITH CHECK (true)',
          tbl || '_backend_all',
          tbl
        );
      END IF;
    END LOOP;
  END IF;
END $$;

COMMIT;
