-- MFC V1 Migration: 037_add_rider_code.sql
--
-- Adds a meaningful, non-incremental, unique Rider ID (`rider_code`)
-- using the format: MFC-<BRANCH>-<YY>-<CODE>
--   - MFC    : Manikanta Food Court
--   - BRANCH : THG (Thagarapuvalasa), SNG (Sangivalasa), or 3-letter branch code
--   - YY     : 2-digit onboarding year in IST (e.g., 26 for 2026)
--   - CODE   : 4 random non-sequential Base30 chars (excludes 0/O/1/I/L for readability)
-- Example: MFC-THG-26-7K4M
-- Internal primary key `riders.id` remains unchanged for FK and URL stability.

BEGIN;

ALTER TABLE public.riders
  ADD COLUMN IF NOT EXISTS rider_code TEXT;

ALTER TABLE public.riders DROP CONSTRAINT IF EXISTS riders_rider_code_format_check;

CREATE OR REPLACE FUNCTION pg_temp.mfc_random_rider_suffix()
RETURNS TEXT
LANGUAGE plpgsql
AS $$
DECLARE
  alphabet CONSTANT TEXT := '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  result TEXT := '';
  i INT;
  b INT;
BEGIN
  FOR i IN 1..4 LOOP
    b := floor(random() * length(alphabet))::int + 1;
    result := result || substr(alphabet, b, 1);
  END LOOP;
  RETURN result;
END;
$$;

DO $$
DECLARE
  rec RECORD;
  branch_code TEXT;
  yr TEXT;
  candidate TEXT;
  attempts INT;
BEGIN
  FOR rec IN
    SELECT r.id, r.created_at,
      (
        SELECT m.branch_id
        FROM public.rider_branch_memberships m
        WHERE m.rider_id = r.id
        ORDER BY m.created_at ASC
        LIMIT 1
      ) AS home_branch
    FROM public.riders r
    WHERE r.rider_code IS NULL
       OR r.rider_code !~ '^MFC-[A-Z]{3}-[0-9]{2}-[2-9A-HJ-NP-Z]{4}$'
  LOOP
    branch_code := CASE lower(COALESCE(rec.home_branch, ''))
      WHEN 'thagarapuvalasa' THEN 'THG'
      WHEN 'sangivalasa' THEN 'SNG'
      WHEN '' THEN 'GEN'
      ELSE rpad(left(upper(regexp_replace(rec.home_branch, '[^a-zA-Z]', '', 'g')), 3), 3, 'X')
    END;
    yr := to_char(rec.created_at AT TIME ZONE 'Asia/Kolkata', 'YY');
    attempts := 0;
    LOOP
      attempts := attempts + 1;
      candidate := 'MFC-' || branch_code || '-' || yr || '-' || pg_temp.mfc_random_rider_suffix();
      EXIT WHEN NOT EXISTS (SELECT 1 FROM public.riders WHERE rider_code = candidate);
      IF attempts > 20 THEN
        RAISE EXCEPTION 'Could not generate unique rider_code for rider %', rec.id;
      END IF;
    END LOOP;
    UPDATE public.riders SET rider_code = candidate WHERE id = rec.id;
  END LOOP;
END $$;

-- Drop any legacy sequence/default so IDs are always non-incremental
ALTER TABLE public.riders ALTER COLUMN rider_code DROP DEFAULT;
ALTER TABLE public.riders ALTER COLUMN rider_code SET NOT NULL;
DROP SEQUENCE IF EXISTS public.rider_code_seq;

CREATE UNIQUE INDEX IF NOT EXISTS idx_riders_rider_code_unique
  ON public.riders(rider_code);

ALTER TABLE public.riders
  ADD CONSTRAINT riders_rider_code_format_check
  CHECK (rider_code ~ '^MFC-[A-Z]{3}-[0-9]{2}-[2-9A-HJ-NP-Z]{4}$');

COMMIT;
