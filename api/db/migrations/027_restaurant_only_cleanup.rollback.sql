-- Rollback for 027_restaurant_only_cleanup.sql
--
-- Non-destructive note: this migration only disabled legacy non-restaurant menu
-- items and removed unreferenced non-restaurant category rows. Historical orders
-- and order_items were never altered. Re-inserting removed legacy categories or
-- re-enabling legacy items should be performed only via an explicit, verified
-- business data script if scope ever changes.

BEGIN;
SELECT 1;
COMMIT;
