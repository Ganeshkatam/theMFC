-- MFC V1 Migration: 029_customer_reviews_moderation.sql
--
-- Additive, idempotent migration extending public.customer_reviews with:
--   - Explicit moderation status workflow ('pending', 'approved', 'rejected', 'hidden')
--   - Moderator actor, timestamp, and internal moderation note (never exposed publicly)
--   - Historical review audit trail table (public.customer_review_events)
--   - Partial covering indexes for public approved reads and admin moderation queue
--
-- NOTE: Does NOT modify migrations 004-028. Run only with explicit authorization.

BEGIN;

ALTER TABLE public.customer_reviews
  ADD COLUMN IF NOT EXISTS moderation_status TEXT NOT NULL DEFAULT 'pending';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_customer_reviews_moderation_status'
      AND conrelid = 'public.customer_reviews'::regclass
  ) THEN
    ALTER TABLE public.customer_reviews
      ADD CONSTRAINT chk_customer_reviews_moderation_status
      CHECK (moderation_status IN ('pending', 'approved', 'rejected', 'hidden'));
  END IF;
END $$;

ALTER TABLE public.customer_reviews
  ADD COLUMN IF NOT EXISTS moderated_by TEXT REFERENCES public.users(id) ON DELETE SET NULL;

ALTER TABLE public.customer_reviews
  ADD COLUMN IF NOT EXISTS moderated_at TIMESTAMPTZ;

ALTER TABLE public.customer_reviews
  ADD COLUMN IF NOT EXISTS moderation_note TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_customer_reviews_moderation_note_len'
      AND conrelid = 'public.customer_reviews'::regclass
  ) THEN
    ALTER TABLE public.customer_reviews
      ADD CONSTRAINT chk_customer_reviews_moderation_note_len
      CHECK (moderation_note IS NULL OR char_length(moderation_note) <= 400);
  END IF;
END $$;

-- Backfill existing legacy rows safely based on previous visible flag
UPDATE public.customer_reviews
SET moderation_status = CASE WHEN visible = TRUE THEN 'approved' ELSE 'hidden' END
WHERE moderation_status = 'pending' AND moderated_at IS NULL AND created_at < NOW();

CREATE INDEX IF NOT EXISTS idx_customer_reviews_public_approved
  ON public.customer_reviews(created_at DESC, id DESC)
  WHERE moderation_status = 'approved' AND visible = TRUE;

CREATE INDEX IF NOT EXISTS idx_customer_reviews_moderation_queue
  ON public.customer_reviews(moderation_status, created_at DESC, id DESC);

-- Historical audit log for review submissions, customer edits, and moderation actions
CREATE TABLE IF NOT EXISTS public.customer_review_events (
  id TEXT PRIMARY KEY,
  review_id TEXT NOT NULL REFERENCES public.customer_reviews(id) ON DELETE CASCADE,
  actor_type TEXT NOT NULL CHECK (actor_type IN ('customer', 'staff', 'system')),
  actor_id TEXT,
  event_type TEXT NOT NULL CHECK (event_type IN ('submitted', 'edited', 'approved', 'rejected', 'hidden', 'reopened')),
  previous_status TEXT,
  new_status TEXT,
  note TEXT CHECK (note IS NULL OR char_length(note) <= 400),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_customer_review_events_review
  ON public.customer_review_events(review_id, created_at DESC);

ALTER TABLE public.customer_review_events ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'mfc_app_role') THEN
    REVOKE ALL ON TABLE public.customer_review_events FROM PUBLIC;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
      REVOKE ALL ON TABLE public.customer_review_events FROM anon;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
      REVOKE ALL ON TABLE public.customer_review_events FROM authenticated;
    END IF;

    REVOKE ALL ON TABLE public.customer_review_events FROM mfc_app_role;
    GRANT SELECT, INSERT ON TABLE public.customer_review_events TO mfc_app_role;

    IF NOT EXISTS (
      SELECT 1 FROM pg_policies
      WHERE schemaname = 'public' AND tablename = 'customer_review_events' AND policyname = 'customer_review_events_backend_all'
    ) THEN
      CREATE POLICY customer_review_events_backend_all ON public.customer_review_events
        FOR ALL TO mfc_app_role
        USING (true)
        WITH CHECK (true);
    END IF;
  END IF;
END $$;

COMMIT;
