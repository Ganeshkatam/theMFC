-- Rollback for 016_order_payment_and_composite_fks.sql
BEGIN;

DROP INDEX IF EXISTS public.idx_staff_invitations_pending_unique;

ALTER TABLE public.staff_invitations DROP CONSTRAINT IF EXISTS staff_invitations_expiry_after_create_check;
ALTER TABLE public.deliveries DROP CONSTRAINT IF EXISTS deliveries_completed_timestamps_check;
ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_rejected_reason_required_check;
ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_delivery_address_required_check;
ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_dine_in_session_consistency_check;

ALTER TABLE public.delivery_events DROP CONSTRAINT IF EXISTS fk_delivery_events_delivery_order_branch;
ALTER TABLE public.delivery_assignments DROP CONSTRAINT IF EXISTS fk_delivery_assignments_delivery_order_branch;
ALTER TABLE public.pickup_handovers DROP CONSTRAINT IF EXISTS fk_pickup_handovers_order_branch;
ALTER TABLE public.deliveries DROP CONSTRAINT IF EXISTS fk_deliveries_order_branch;
ALTER TABLE public.kitchen_tickets DROP CONSTRAINT IF EXISTS fk_kitchen_tickets_order_branch;
ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS fk_orders_dine_in_session_branch;

ALTER TABLE public.deliveries DROP CONSTRAINT IF EXISTS uq_deliveries_id_order_branch;
ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS uq_orders_id_branch;
ALTER TABLE public.dine_in_sessions DROP CONSTRAINT IF EXISTS uq_dine_in_sessions_id_branch;

ALTER TABLE public.order_items DROP CONSTRAINT IF EXISTS order_items_pack_multiplier_check;
ALTER TABLE public.order_items DROP COLUMN IF EXISTS price_source;
ALTER TABLE public.order_items DROP COLUMN IF EXISTS pack_multiplier;
ALTER TABLE public.order_items DROP COLUMN IF EXISTS variant_id;

ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_payment_fulfillment_check;
ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_payment_status_check;
ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_payment_method_check;
ALTER TABLE public.orders DROP COLUMN IF EXISTS payment_status;
ALTER TABLE public.orders DROP COLUMN IF EXISTS payment_method;

COMMIT;
