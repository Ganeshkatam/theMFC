-- MFC V1 Rollback: 021_customer_reviews.rollback.sql
-- WARNING: Dropping customer_reviews removes stored verified customer reviews.
-- Do NOT execute on production after customer reviews have been collected.

BEGIN;

DROP POLICY IF EXISTS mfc_app_role_all ON public.customer_reviews;
DROP TABLE IF EXISTS public.customer_reviews;

COMMIT;
