-- MFC V1 Migration: 023_account_integrity_constraints.sql
--
-- Additive, idempotent migration hardening customer account integrity:
--   - Deduplicates any pre-existing duplicate default addresses per customer
--     (preserving the most recently updated row).
--   - Enforces at most ONE default address per customer via partial UNIQUE index.
--   - Adds customer-scoped idempotency uniqueness index on orders (preserving
--     legacy rows where customer_id IS NULL).
--   - Does NOT modify migrations 004-022 or drop historical orders.

BEGIN;

-- 1. Safely deduplicate multiple default addresses per customer before creating unique index
WITH ranked AS (
  SELECT id,
         ROW_NUMBER() OVER (
           PARTITION BY customer_id
           ORDER BY updated_at DESC, created_at DESC, id DESC
         ) AS rn
  FROM public.customer_addresses
  WHERE is_default = TRUE
)
UPDATE public.customer_addresses a
SET is_default = FALSE, updated_at = NOW()
FROM ranked r
WHERE a.id = r.id AND r.rn > 1;

CREATE UNIQUE INDEX IF NOT EXISTS idx_customer_addresses_single_default
  ON public.customer_addresses(customer_id)
  WHERE is_default = TRUE;

-- 2. Customer-scoped idempotency uniqueness (defense-in-depth alongside global check)
CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_customer_idempotency_unique
  ON public.orders(customer_id, idempotency_key)
  WHERE customer_id IS NOT NULL AND idempotency_key IS NOT NULL;

COMMIT;
