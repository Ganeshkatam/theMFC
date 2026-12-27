-- Rollback for 033_unified_pricing_audit.sql
-- Only restores NOT NULL on branch_id when no global audit rows exist.

BEGIN;

DROP INDEX IF EXISTS idx_cat_price_audit_global_created;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.catalogue_price_audit_logs WHERE branch_id IS NULL) THEN
    ALTER TABLE public.catalogue_price_audit_logs ALTER COLUMN branch_id SET NOT NULL;
  END IF;
END $$;

COMMIT;
