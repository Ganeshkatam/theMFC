-- MFC V1 Batch 7 Rollback Script: 007_tracking_notifications_outbox.rollback.sql
-- Execute manually only during an approved rollback procedure.

BEGIN;

DROP TABLE IF EXISTS notification_deliveries;
DROP TABLE IF EXISTS notification_templates;
DROP TABLE IF EXISTS customer_notification_preferences;
DROP TABLE IF EXISTS outbox_events;

COMMIT;
