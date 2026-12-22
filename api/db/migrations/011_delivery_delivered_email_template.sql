-- MFC V1 Migration: 011_delivery_delivered_email_template.sql
--
-- Adds the email notification template for `DELIVERY_DELIVERED` so completed deliveries
-- send a branded confirmation email via `MFC Orders <orders@mfc.grkone.in>` (reply-to support).
-- All other mid-flight fulfillment states remain `in_app` only.

BEGIN;

INSERT INTO notification_templates (template_key, channel, subject_template, body_template, active)
VALUES (
  'DELIVERY_DELIVERED',
  'email',
  'MFC Order {{orderId}} Delivered',
  'Your order {{orderId}} from {{branchName}} has been delivered. Enjoy your meal!',
  TRUE
)
ON CONFLICT (template_key, channel)
DO UPDATE SET
  subject_template = EXCLUDED.subject_template,
  body_template = EXCLUDED.body_template,
  active = TRUE;

COMMIT;
