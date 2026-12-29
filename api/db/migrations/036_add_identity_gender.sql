-- MFC V1 Migration: 036_add_identity_gender.sql
--
-- Additive, idempotent migration aligning staff (`public.users`) and rider
-- (`public.riders`) identity tables with the existing canonical `gender`
-- column already present on `public.customers` (migration 031).
--
-- Allowed values: NULL or one of ('male', 'female', 'other', 'prefer_not_to_say').

BEGIN;

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS gender TEXT
    CHECK (gender IS NULL OR gender IN ('male', 'female', 'other', 'prefer_not_to_say'));

ALTER TABLE public.riders
  ADD COLUMN IF NOT EXISTS gender TEXT
    CHECK (gender IS NULL OR gender IN ('male', 'female', 'other', 'prefer_not_to_say'));

COMMIT;
