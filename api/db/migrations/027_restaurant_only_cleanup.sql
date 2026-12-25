-- MFC V1 Migration: 027_restaurant_only_cleanup.sql
--
-- Safe, idempotent cleanup aligning PostgreSQL catalogue rows with MFC's
-- restaurant-only scope (9 active categories):
--   biryani, curries, roti-naans, kababs, starters,
--   fried-chicken, noodles, fried-rice, burgers
--
-- Non-destructive safety guarantees:
--   - Marks any legacy menu_items outside the 9 restaurant categories as
--     available = FALSE (never deletes items referenced by historical orders).
--   - Removes obsolete category rows from public.categories ONLY when zero
--     menu_items and zero offer_categories reference them.
--   - Never touches historical orders, order_items or applied migrations.

BEGIN;

-- 1. Hide/disable any legacy items outside the 9 restaurant categories
UPDATE public.menu_items
SET
  available = FALSE,
  featured = FALSE,
  is_chef_combo = FALSE,
  updated_at = NOW()
WHERE category_id NOT IN (
  'biryani',
  'curries',
  'roti-naans',
  'kababs',
  'starters',
  'fried-chicken',
  'noodles',
  'fried-rice',
  'burgers'
)
AND (available = TRUE OR featured = TRUE OR is_chef_combo = TRUE);

-- 2. Delete obsolete category rows only if completely unreferenced
DELETE FROM public.categories c
WHERE c.id NOT IN (
  'biryani',
  'curries',
  'roti-naans',
  'kababs',
  'starters',
  'fried-chicken',
  'noodles',
  'fried-rice',
  'burgers'
)
AND NOT EXISTS (
  SELECT 1 FROM public.menu_items m WHERE m.category_id = c.id
)
AND NOT EXISTS (
  SELECT 1 FROM public.offer_categories oc WHERE oc.category_id = c.id
);

COMMIT;
