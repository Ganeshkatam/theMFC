-- Rollback for 026_homepage_merchandising.sql

BEGIN;

DROP INDEX IF EXISTS public.idx_menu_items_chef_combo;

ALTER TABLE public.menu_items DROP COLUMN IF EXISTS combo_sort_order;
ALTER TABLE public.menu_items DROP COLUMN IF EXISTS is_chef_combo;
ALTER TABLE public.categories DROP COLUMN IF EXISTS is_spotlight;
ALTER TABLE public.categories DROP COLUMN IF EXISTS image_url;

COMMIT;
