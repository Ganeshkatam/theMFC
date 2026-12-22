-- MFC V1 Batch 6 Rollback Script: 006_pickup_and_rider_operations.rollback.sql
-- Execute manually only during an approved rollback procedure.

BEGIN;

DROP TABLE IF EXISTS pickup_handovers;
DROP FUNCTION IF EXISTS prevent_completed_handover_mutation();
DROP TABLE IF EXISTS delivery_events;
DROP FUNCTION IF EXISTS prevent_delivery_event_mutation();
DROP TABLE IF EXISTS delivery_assignments;
DROP TABLE IF EXISTS deliveries;
DROP TABLE IF EXISTS rider_branch_memberships;
DROP TABLE IF EXISTS rider_sessions;
DROP TABLE IF EXISTS riders;

COMMIT;
