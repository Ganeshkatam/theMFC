-- MFC V1 Batch 5 Rollback Script: 005_kitchen_and_dine_in.rollback.sql
-- Execute manually only during an approved rollback procedure.
-- Drops kitchen/dine-in tables only if you have confirmed no live dine-in orders require them.

BEGIN;

DROP INDEX IF EXISTS idx_orders_dine_in_session;
ALTER TABLE orders DROP COLUMN IF EXISTS dine_in_session_id;
ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_fulfillment_check;
ALTER TABLE orders
  ADD CONSTRAINT orders_fulfillment_check
  CHECK (fulfillment IN ('pickup', 'delivery'));

DROP TABLE IF EXISTS kitchen_ticket_events;
DROP FUNCTION IF EXISTS prevent_kitchen_ticket_event_mutation();
DROP TABLE IF EXISTS kitchen_ticket_items;
DROP TABLE IF EXISTS kitchen_tickets;
DROP TABLE IF EXISTS dine_in_sessions;
DROP TABLE IF EXISTS dining_tables;

COMMIT;
