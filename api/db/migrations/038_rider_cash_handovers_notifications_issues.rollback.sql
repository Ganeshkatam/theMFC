-- Rollback for 038_rider_cash_handovers_notifications_issues.sql
BEGIN;

DROP TABLE IF EXISTS public.rider_issue_reports;
DROP TABLE IF EXISTS public.rider_notifications;
DROP TABLE IF EXISTS public.rider_cash_handover_orders;
DROP TABLE IF EXISTS public.rider_cash_handovers;

COMMIT;
