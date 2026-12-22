-- Rollback for 011_delivery_delivered_email_template.sql
BEGIN;

DELETE FROM notification_templates
WHERE template_key = 'DELIVERY_DELIVERED' AND channel = 'email';

COMMIT;
