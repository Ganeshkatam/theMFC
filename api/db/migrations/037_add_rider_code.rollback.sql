-- Rollback for 037_add_rider_code.sql
BEGIN;

DROP INDEX IF EXISTS public.idx_riders_rider_code_unique;
ALTER TABLE public.riders DROP CONSTRAINT IF EXISTS riders_rider_code_format_check;
ALTER TABLE public.riders DROP COLUMN IF EXISTS rider_code;
DROP SEQUENCE IF EXISTS public.rider_code_seq;

COMMIT;
