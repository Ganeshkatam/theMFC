-- Rollback for 036_add_identity_gender.sql
BEGIN;

ALTER TABLE public.riders DROP COLUMN IF EXISTS gender;
ALTER TABLE public.users DROP COLUMN IF EXISTS gender;

COMMIT;
