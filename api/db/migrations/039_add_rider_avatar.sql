-- MFC V1 Migration: 039_add_rider_avatar.sql
--
-- Adds optional `avatar_url` to `public.riders` and provisions the `riders`
-- media bucket (served cleanly through the API /media/riders/:file proxy).

BEGIN;

ALTER TABLE public.riders
  ADD COLUMN IF NOT EXISTS avatar_url TEXT
    CHECK (
      avatar_url IS NULL
      OR avatar_url ~ '^https://'
      OR avatar_url ~ '^/media/riders/'
    );

INSERT INTO storage.buckets (id, name, public)
VALUES ('riders', 'riders', TRUE)
ON CONFLICT (id) DO UPDATE SET public = TRUE;

COMMIT;
