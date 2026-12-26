-- Rollback for 029_customer_reviews_moderation.sql

BEGIN;

DROP TABLE IF EXISTS public.customer_review_events;

DROP INDEX IF EXISTS public.idx_customer_reviews_moderation_queue;
DROP INDEX IF EXISTS public.idx_customer_reviews_public_approved;

ALTER TABLE public.customer_reviews
  DROP CONSTRAINT IF EXISTS chk_customer_reviews_moderation_note_len;
ALTER TABLE public.customer_reviews
  DROP CONSTRAINT IF EXISTS chk_customer_reviews_moderation_status;

ALTER TABLE public.customer_reviews
  DROP COLUMN IF EXISTS moderation_note,
  DROP COLUMN IF EXISTS moderated_at,
  DROP COLUMN IF EXISTS moderated_by,
  DROP COLUMN IF EXISTS moderation_status;

COMMIT;
