# Order and Fulfilment Requirements

**Status:** Aligned to MFC V1 canonical fulfilment model. Active V1 branches: **Thagarapuvalasa** and **Sangivalasa** (**Pydibhimavaram** excluded).

## 1. Explicit fulfilment modes
V1 defines exactly three canonical fulfilment modes:
- **`DINE_IN` (`dine_in`):** Supported through two entry methods — **QR-code ordering** and **staff-assisted ordering** — both using the same validation, quote, lifecycle and audit pipeline.
- **`PICKUP` (`pickup`):** Customer collects the order from the internally assigned active V1 branch.
- **`DELIVERY` (`delivery`):** MFC's own riders deliver the order (no third-party delivery integration or automated dispatch).

Reject missing or invalid mode values; never silently default malformed input to pickup.

> **Table reservations** are a separate booking feature and **not** a fulfilment mode. See `../operations/TABLE_RESERVATIONS_SPEC_V1.md`.

## 2. Dine-in
- Entry methods: **QR-code ordering** (customer scans table QR) and **staff-assisted ordering** (authorized branch staff initiates order on behalf of an authenticated customer identity).
- Validate branch is in the V1 allowlist (`thagarapuvalasa`, `sangivalasa`), table belongs to that branch, table is active/available, and active dine-in session is `OPEN`.
- All dine-in orders for a table attach to its single active session until authorized staff closes it.
- Persist entry channel (`qr` / `staff`) and staff actor when applicable.
- QR resolution alone never exposes existing orders or customer PII.

## 3. Pickup
- Per-branch explicit enablement (`thagarapuvalasa`, `sangivalasa`).
- Internal server-side branch assignment; internal allocation metadata stays hidden from customers in V1.
- Verified collection instructions, hours and handover confirmation by authorized staff.
- Explicit immediate vs scheduled policy (if scheduled, server-enforced capacity, slots and cut-off).

**OPEN:** schedule model, slot duration/capacity, lead time and late-collection rules.

## 4. Delivery (MFC's own riders)
- Per-branch explicit enablement (`thagarapuvalasa`, `sangivalasa`).
- Fulfilled exclusively by **MFC's own riders**; authorized branch staff manually assign `READY` orders to eligible **Online** riders via the Admin Dashboard.
- Server-side serviceability validation and COD eligibility check before final quote and again at placement.
- Configurable fee, minimum order and estimate only when verified.
- Customer address and contact fields with input validation and optional instructions.
- Structured delivery status transitions, handover verification code and idempotent completion.

**OPEN:** coverage polygons, fee table, minimum order, ETA rules, rider capacity and failed-delivery handling.

## 5. Item, offer and price validation
- Cart is authenticated-only and PostgreSQL-backed (optimistic concurrency; no guest cart or `localStorage` fallback).
- Resolve all item IDs and variants from the canonical server catalogue (`menu_items`, `branch_menu_item_overrides`, `branch_variant_overrides`).
- Enforce V1 restaurant-only category allowlist and V1 branch allowlist inside quote and order transactions.
- Reject unavailable items with item-specific errors (`409 ITEM_UNAVAILABLE`).
- Recalculate line totals, single non-stacking offers/coupons, tax and fulfilment charges server-side.
- Revalidate quote atomically at order creation; enforce customer-scoped idempotency (`409 IDEMPOTENCY_KEY_CONFLICT` on mismatch).

## 6. Order lifecycle & concurrency
- Parent order lifecycle: `SUBMITTED` → `ACCEPTED` | `REJECTED` (terminal), with separate kitchen (`ACCEPTED` → `PREPARING` → `READY`), pickup handover, and own-rider delivery (`ASSIGNED` → `PICKED_UP` → `DELIVERED` / `CANCELLED`) states.
- Payment method (`cod`, `pay_at_counter`) and payment status (`unpaid`, `pending`, `paid`, `refunded`, `failed`) are strictly separate from fulfilment state.
- Parent-order-first locking prevents cancellation races across branch rejection, rider assignment, stop collection, pickup handover, COD collection and kitchen transitions.

## 7. Customer-safe order data
Show public reference, item snapshot (including variant/pack multiplier), quantities, offer/discount breakdown, accepted price, fulfilment summary, payment status, current status and customer-safe timeline. Do not expose internal branch-allocation metadata, staff-only notes, internal audit data or unrelated customer records.

## 8. Notifications & polling
Dispatch via transactional outbox with retry-safe delivery and duplicate suppression. Customer tracking stops polling once an order reaches a terminal status (`COMPLETED`, `REJECTED`, `CANCELLED`, `DELIVERED`, `HANDED_OVER`).
