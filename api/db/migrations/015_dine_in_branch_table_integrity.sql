-- MFC V1 Migration: 015_dine_in_branch_table_integrity.sql
--
-- Additive, idempotent constraint hardening ensuring PostgreSQL itself prevents
-- a `dine_in_sessions` row from referencing a `dining_tables` row in a different branch.
-- Does not alter existing columns, row data, table grants, or RLS policies.

BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'uq_dining_tables_id_branch'
      AND conrelid = 'public.dining_tables'::regclass
  ) THEN
    ALTER TABLE public.dining_tables
      ADD CONSTRAINT uq_dining_tables_id_branch UNIQUE (id, branch_id);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'fk_dine_in_sessions_table_branch'
      AND conrelid = 'public.dine_in_sessions'::regclass
  ) THEN
    ALTER TABLE public.dine_in_sessions
      ADD CONSTRAINT fk_dine_in_sessions_table_branch
      FOREIGN KEY (table_id, branch_id)
      REFERENCES public.dining_tables(id, branch_id)
      ON DELETE RESTRICT;
  END IF;
END $$;

COMMIT;
