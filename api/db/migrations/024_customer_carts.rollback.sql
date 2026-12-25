-- Rollback for 024_customer_carts.sql
-- WARNING: Dropping carts and cart_items removes active saved customer carts.
-- Only execute during controlled rollback before live customer cart traffic.

BEGIN;

DROP TABLE IF EXISTS public.cart_items;
DROP TABLE IF EXISTS public.carts;

COMMIT;
