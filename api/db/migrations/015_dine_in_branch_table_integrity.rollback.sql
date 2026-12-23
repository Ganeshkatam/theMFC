-- Rollback for 015_dine_in_branch_table_integrity.sql
BEGIN;

ALTER TABLE public.dine_in_sessions
  DROP CONSTRAINT IF EXISTS fk_dine_in_sessions_table_branch;

ALTER TABLE public.dining_tables
  DROP CONSTRAINT IF EXISTS uq_dining_tables_id_branch;

COMMIT;
