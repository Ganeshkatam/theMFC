-- Rollback for 022_offers_promotions.sql
-- WARNING: Only run BEFORE production offer redemption records exist.

BEGIN;

ALTER TABLE public.orders DROP COLUMN IF EXISTS payable_total_inr;
ALTER TABLE public.orders DROP COLUMN IF EXISTS original_subtotal_inr;
ALTER TABLE public.orders DROP COLUMN IF EXISTS discount_amount_inr;
ALTER TABLE public.orders DROP COLUMN IF EXISTS coupon_code;
ALTER TABLE public.orders DROP COLUMN IF EXISTS offer_id;

DROP TRIGGER IF EXISTS trg_offer_redemptions_guard ON public.offer_redemptions;
DROP FUNCTION IF EXISTS prevent_offer_redemption_tampering();

DROP TABLE IF EXISTS public.offer_redemptions;
DROP TABLE IF EXISTS public.offer_categories;
DROP TABLE IF EXISTS public.offer_products;
DROP TABLE IF EXISTS public.offers;

COMMIT;
