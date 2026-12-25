-- Rollback for 028_gallery_images.sql

BEGIN;

DROP POLICY IF EXISTS gallery_images_backend_all ON public.gallery_images;
DROP TABLE IF EXISTS public.gallery_images;

COMMIT;
