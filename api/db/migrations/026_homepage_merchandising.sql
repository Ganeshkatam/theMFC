-- MFC V1 Migration: 026_homepage_merchandising.sql
--
-- Additive, idempotent migration replacing hardcoded storefront category bento
-- configuration and chef combo IDs with database-backed merchandising columns:
--   - categories.image_url: canonical category photograph path/URL
--   - categories.is_spotlight: designates the featured homepage spotlight category
--   - menu_items.is_chef_combo: marks items shown in Chef's Recommendations & Meal Combos
--   - menu_items.combo_sort_order: explicit display ordering for chef combos
--
-- No new tables are introduced; existing table RLS and grants apply unchanged.

BEGIN;

ALTER TABLE public.categories
  ADD COLUMN IF NOT EXISTS image_url TEXT;

ALTER TABLE public.categories
  ADD COLUMN IF NOT EXISTS is_spotlight BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE public.menu_items
  ADD COLUMN IF NOT EXISTS is_chef_combo BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE public.menu_items
  ADD COLUMN IF NOT EXISTS combo_sort_order INTEGER;

CREATE INDEX IF NOT EXISTS idx_menu_items_chef_combo
  ON public.menu_items(combo_sort_order ASC NULLS LAST, created_at ASC)
  WHERE is_chef_combo = TRUE;

-- Backfill canonical image URLs for V1 restaurant categories where unset.
UPDATE public.categories
SET image_url = CASE id
  WHEN 'biryani' THEN '/images/categories/biryani.webp'
  WHEN 'starters' THEN '/images/categories/starters.webp'
  WHEN 'curries' THEN '/images/categories/curries.webp'
  WHEN 'kababs' THEN '/images/categories/kababs.webp'
  WHEN 'roti-naans' THEN '/images/categories/roti-naans.webp'
  WHEN 'fried-chicken' THEN '/images/categories/fried-chicken.webp'
  WHEN 'noodles' THEN '/images/categories/noodles.webp'
  WHEN 'fried-rice' THEN '/images/categories/fried-rice.webp'
  WHEN 'burgers' THEN '/images/categories/burgers.webp'
  ELSE image_url
END
WHERE image_url IS NULL
  AND id IN (
    'biryani', 'starters', 'curries', 'kababs', 'roti-naans',
    'fried-chicken', 'noodles', 'fried-rice', 'burgers'
  );

-- Seed biryani as the default spotlight category only if none is already marked.
UPDATE public.categories
SET is_spotlight = TRUE
WHERE id = 'biryani'
  AND NOT EXISTS (
    SELECT 1 FROM public.categories WHERE is_spotlight = TRUE
  );

-- Backfill existing Chef's Recommendations & Sharing Packs only if none are already flagged.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.menu_items WHERE is_chef_combo = TRUE) THEN
    UPDATE public.menu_items
    SET
      is_chef_combo = TRUE,
      combo_sort_order = CASE id
        WHEN 'biryani-mfc-spl-family-pack-bucket-chicken-biryani' THEN 1
        WHEN 'kababs-tandoori-khazana-mfc-special' THEN 2
        WHEN 'fried-chicken-big-bucket' THEN 3
        WHEN 'fried-chicken-mini-bucket' THEN 4
      END
    WHERE id IN (
      'biryani-mfc-spl-family-pack-bucket-chicken-biryani',
      'kababs-tandoori-khazana-mfc-special',
      'fried-chicken-big-bucket',
      'fried-chicken-mini-bucket'
    );
  END IF;
END $$;

COMMIT;
