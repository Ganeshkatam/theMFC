-- Rollback for 039_add_rider_avatar.sql
BEGIN;

ALTER TABLE public.riders DROP COLUMN IF EXISTS avatar_url;

COMMIT;
