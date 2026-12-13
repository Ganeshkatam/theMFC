# Order and Fulfilment Requirements

## 1. Explicit fulfilment modes
Use explicit DELIVERY and PICKUP values. Reject missing/invalid values; do not silently default malformed input to pickup.

## 2. Delivery
- Per-location enablement.
- Configurable service-area decision.
- Server-side validation before acceptance.
- Configurable fee, minimum and estimate only when confirmed.
- Customer address and contact fields.
- Optional instructions with input limits.
- Meaningful delivery status and notification if operations support them.

**OPEN:** coverage, fee, minimum, ETA, operating hours, delivery partner vs in-house, out-of-area handling.

## 3. Pickup
- Per-location enablement.
- Verified location/address and hours.
- Pickup instructions and contact.
- Explicit immediate vs scheduled policy.
- If scheduled, server-enforced capacity, slots and cut-off.
- Ready-for-collection status.

**OPEN:** schedule model, slot duration/capacity, lead time, late collection rules and notification.

## 4. Item and price validation
- Resolve all item IDs from canonical server catalogue.
- Validate quantity, options and business/location compatibility.
- Reject unavailable items with item-specific response.
- Recalculate line totals, tax, discounts and fulfilment charges server-side.
- Revalidate quote at order creation.
- For unpriced items, block paid checkout or route to an approved quote/request workflow.

## 5. Order lifecycle
Proposed states, subject to business approval:
DRAFT, PENDING_PAYMENT, PLACED, ACCEPTED, PREPARING, READY_FOR_PICKUP, OUT_FOR_DELIVERY, COMPLETED, REJECTED, CANCELLED.

Payment states (PENDING, SUCCEEDED, FAILED, REFUND_PENDING, REFUNDED) must be separate from fulfilment state. Define legal transitions and actor permissions centrally. Existing code has ORDER_PLACED; map legacy states deliberately rather than silently changing meaning.

## 6. Customer-safe order data
Show public reference, business/location, item snapshot, options, quantities, accepted price, fulfilment summary, amount breakdown, current status and customer-safe timeline. Do not expose staff-only notes, internal audit data or unrelated customer records.

## 7. Notifications
Dispatch on defined meaningful transitions, with retry-safe delivery and duplicate suppression. Provider, channels, consent and costs remain OPEN.
