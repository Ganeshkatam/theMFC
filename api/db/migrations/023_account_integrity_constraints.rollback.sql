-- Rollback for 023_account_integrity_constraints.sql

BEGIN;

DROP INDEX IF EXISTS public.idx_orders_customer_idempotency_unique;
DROP INDEX IF EXISTS public.idx_customer_addresses_single_default;

COMMIT;
