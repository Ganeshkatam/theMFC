-- MFC V1 Migration: 033_unified_pricing_audit.sql
--
-- Extends the existing immutable `catalogue_price_audit_logs` table so both
-- global base-price edits (`menu_items.rate`, `menu_item_variants.override_rate`)
-- and branch-specific overrides share one unified append-only audit timeline.
--
-- Semantics:
--   branch_id IS NULL  -> global / base price change (owner-only)
--   branch_id NOT NULL -> branch-specific override change
--
-- Does NOT create a duplicate pricing or audit table. Preserves all existing
-- RLS policies, immutability triggers, foreign keys, and mfc_app_role grants.

BEGIN;

ALTER TABLE public.catalogue_price_audit_logs
  ALTER COLUMN branch_id DROP NOT NULL;

CREATE INDEX IF NOT EXISTS idx_cat_price_audit_global_created
  ON public.catalogue_price_audit_logs(created_at DESC)
  WHERE branch_id IS NULL;

COMMIT;
