# MFC Restaurant V1 — Product Scope

**Status:** Approved scope baseline; operating policies remain partly open.

## Product direction
MFC V1 is one customer-facing restaurant ordering experience across two active branches. It is not a group directory or multi-business marketplace. Keep domain boundaries extensible for future business types without exposing them in V1.

## Confirmed scope
- One MFC restaurant brand (restaurant-only V1 catalogue: 9 active categories — `biryani`, `curries`, `roti-naans`, `kababs`, `starters`, `fried-chicken`, `noodles`, `fried-rice`, `burgers`; sweets, namkeen, bakery, cakes, pastries, mocktails, milkshakes and beverages are excluded from V1).
- Two active V1 branches: **Thagarapuvalasa** and **Sangivalasa**. **Pydibhimavaram** remains excluded from V1 ordering, quotes, catalogue, fulfilment, kitchen, delivery and reservations.
- All three fulfilment modes:
  - **Dine-in:** QR-code ordering and staff-assisted ordering (two entry methods of the same fulfilment mode).
  - **Pickup:** Customer collects the order from the assigned branch.
  - **Delivery:** MFC's own riders deliver the order.
- **Table reservations:** A separate feature, **not** a fulfilment mode, and distinct from physical dining tables and active dine-in sessions. See `../operations/TABLE_RESERVATIONS_SPEC_V1.md`.
- Branch assignment for pickup and delivery is internal server-side routing; no general customer-facing branch picker on the storefront, and branch allocation details remain hidden from customers in V1. Dine-in QR or staff-assisted table context resolves its branch explicitly and validates it against active V1 branches.
- Customer account required before order placement and cart mutations (authenticated-only PostgreSQL cart; no `localStorage` cart fallback and no guest checkout in V1).
- MFC backend owns customer authentication, sessions and authorization. Supabase is used as managed PostgreSQL database infrastructure, not as the application's authentication or business-logic platform.
- PostgreSQL is the source of truth. Existing pricing decision: global base price with optional branch overrides.
- Offers & Promotions (percentage, fixed-amount, product/category/cart-scoped, coupons, validity windows, usage limits) are included in V1 with server-authoritative calculation and atomic redemption.
- Menu, prices, branch addresses, hours, availability and policies must be verified business data.

## V1 applications
MFC V1 consists of three separate applications sharing one backend and PostgreSQL source of truth:
1. **Customer Website:** menu browsing, authenticated PostgreSQL cart, dine-in/pickup/delivery checkout, table reservations, confirmation and order status.
2. **Admin Dashboard:** staff-only operations for orders, branches, menu/pricing, offers, kitchen, table sessions, table reservations queue, riders, staff access and reporting.
3. **Rider App:** MFC's own riders manage availability, assigned deliveries, delivery progress and completion.

The Admin Dashboard is restricted to authorized MFC staff with server-enforced role and branch permissions. Riders can set themselves Online or Offline. Offline riders are not eligible for new assignments; existing assignments remain visible and must be handled under delivery policy.

## Delivery model
V1 delivery is fulfilled by MFC's own riders. Third-party delivery marketplace/partner integration is not included. Authorized branch staff manually assign ready delivery orders to eligible Online riders through the Admin Dashboard. Automatic rider assignment is excluded from V1.

## V1 customer capabilities
Browse the active restaurant-only MFC menu; view verified prices, offers and availability; select configured options; manage an authenticated PostgreSQL-backed cart; choose dine-in, pickup or delivery; enter dine-in through QR or staff assistance; book and manage table reservations (separate from ordering fulfilment); provide mode-specific details; review a server-authoritative quote; submit an order; receive a durable reference; and access authorized order status.

## Deferred / excluded
- Group business directory and multi-business marketplace.
- Cross-business cart, cross-business checkout and coordinated settlement.
- Non-restaurant categories and independent sweets, bakery, namkeen, cakes, pastries, mocktails, milkshakes, beverages and catering storefronts/workflows.
- Pydibhimavaram branch activation (excluded from V1).
- Catering enquiry/quotation workflows.
- Loyalty, gift cards and subscriptions unless separately approved.
- Online payment gateway until a later approved release gate.
- Third-party delivery partner integration.
- Automated rider assignment and dispatch.
- Guest checkout and browser `localStorage` cart fallback.

Deferred scope does not authorize deleting existing routes, tables or code. Removal requires dependency and data-migration review.

## Fulfilment boundaries
**Dine-in:** first-class V1 mode. Supports two entry methods — **QR-code ordering** and **staff-assisted ordering** — both creating the same canonical `dine_in` order type. Both resolve to a valid service-point context associated with one active V1 MFC branch. One shared active session groups all dine-in orders for a table until authorized staff closes it. Every submitted order requires explicit staff acceptance or rejection before preparation, regardless of ordering mode. Payment handling remains OPEN.

**Pickup:** first-class V1 mode. The server assigns an eligible active V1 branch internally and provides verified collection instructions once ready (internal branch allocation details remain hidden from customers in V1). Immediate/scheduled pickup, lead time and capacity remain OPEN.

**Delivery:** first-class V1 mode. Server validates serviceability and calculates all charges before submission. MFC's own riders fulfil deliveries. Authorized branch staff manually assign ready orders to eligible Online riders. Delivery zones, fees, minimum order, estimates and exception handling remain OPEN.

**Table reservations (not a fulfilment mode):** separate V1 customer booking feature for reserving a future dining time slot at an active V1 branch. Enforced by PostgreSQL exclusion constraints (`btree_gist`) and immutable audit logs. Reservation check-in opens an active dine-in session; subsequent ordering still flows through the dine-in fulfilment mode. See `../operations/TABLE_RESERVATIONS_SPEC_V1.md`.

## Branch assignment rules
Use explicit persisted branch capabilities and operational configuration. Never infer capabilities from descriptive text or default them to true. Exclude inactive, closed, unavailable or mode-ineligible branches. Persist assigned branch and auditable assignment reason. If no branch qualifies, fail closed.

## Release gates
Verify branch master data; approve workflows for all three modes; complete dine-in session and payment decisions; decide delivery coverage/fees and exception handling; decide pickup timing/capacity; verify menu/options/prices/availability; define cancellation and notifications; test secure order access.

## Status vocabulary
DECIDED = explicitly approved. PROPOSED = recommended, not approved. OPEN = requires decision. DEFERRED = excluded from V1. OBSERVED = found in current code, not proof of correctness.

Any scope change updates this document, requirements, journeys, architecture, decision register and acceptance tests. Existing code is evidence of current behavior, not authority for product scope.
