-- Rollback for 025_table_reservations.sql
-- WARNING: Dropping reservation_audit_logs removes reservation audit history.

BEGIN;

DROP TRIGGER IF EXISTS trg_prevent_reservation_audit_mutation ON public.reservation_audit_logs;
DROP FUNCTION IF EXISTS public.prevent_reservation_audit_mutation();
DROP TABLE IF EXISTS public.reservation_audit_logs;
DROP TABLE IF EXISTS public.table_reservations;

COMMIT;
