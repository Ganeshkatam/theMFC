# MFC Restaurant V1 — Product Scope

**Status:** Approved scope baseline; operating policies remain partly open.

## Product direction
MFC V1 is one customer-facing restaurant ordering experience across three branches. It is not a group directory or multi-business marketplace. Keep domain boundaries extensible for future business types without exposing them in V1.

## Confirmed scope
- One MFC restaurant brand.
- Three branches: Thagarapuvalasa, Sangivalasa and Pydibhimavaram.
- All three ordering modes: dine-in, pickup and delivery.
- Dine-in entry methods: table QR code and staff-assisted ordering. Both create the same canonical dine-in order type.
- Branch assignment is internal server-side routing; no general customer-facing branch picker. Dine-in context identifies its branch. Show assigned branch in confirmation/status.
- Customer account required before order placement; guest checkout is excluded from V1.
- MFC backend owns customer authentication, sessions and authorization. Supabase is used as managed PostgreSQL database infrastructure, not as the application's authentication or business-logic platform.
- PostgreSQL is the source of truth. Existing pricing decision: global base price with optional branch overrides.
- Menu, prices, branch addresses, hours, availability and policies must be verified business data.

## V1 applications
MFC V1 consists of three separate applications sharing one backend and PostgreSQL source of truth:
1. **Customer Website:** menu browsing, cart, dine-in/pickup/delivery checkout, confirmation and order status.
2. **Admin Dashboard:** staff-only operations for orders, branches, menu/pricing, kitchen, riders, staff access and reporting.
3. **Rider App:** MFC's own riders manage availability, assigned deliveries, delivery progress and completion.

The Admin Dashboard is restricted to authorized MFC staff with server-enforced role and branch permissions. Riders can set themselves Online or Offline. Offline riders are not eligible for new assignments; existing assignments remain visible and must be handled under delivery policy.

## Delivery model
V1 delivery is fulfilled by MFC's own riders. Third-party delivery marketplace/partner integration is not included. Authorized branch staff manually assign ready delivery orders to eligible Online riders through the Admin Dashboard. Automatic rider assignment is excluded from V1.

## V1 customer capabilities
Browse the active MFC menu; view verified prices and availability; select configured options; manage a cart; choose dine-in, pickup or delivery; enter dine-in through QR or staff assistance; provide mode-specific details; review a server-authoritative quote; submit an order; receive a durable reference; and access authorized order status.

## Deferred / excluded
- Group business directory and multi-business marketplace.
- Cross-business cart, cross-business checkout and coordinated settlement.
- Independent sweets, bakery, namkeen, cakes and catering storefronts/workflows.
- Catering enquiry/quotation workflows.
- Loyalty, gift cards, subscriptions and advanced promotions unless separately approved.
- Online payment gateway until a later approved release gate.
- Third-party delivery partner integration.
- Automated rider assignment and dispatch.

Deferred scope does not authorize deleting existing routes, tables or code. Removal requires dependency and data-migration review.

## Fulfilment boundaries
**Dine-in:** first-class V1 mode. Supports table QR and staff-assisted ordering. Both resolve to a valid service-point context associated with one active MFC branch. One shared active session groups all dine-in orders for a table until authorized staff closes it. Every submitted order requires explicit staff acceptance or rejection before preparation, regardless of ordering mode. Payment handling remains OPEN.

**Pickup:** first-class V1 mode. The system assigns an eligible branch and presents verified collection information. Immediate/scheduled pickup, lead time and capacity remain OPEN.

**Delivery:** first-class V1 mode. Server validates serviceability and calculates all charges before submission. MFC's own riders fulfil deliveries. Authorized branch staff manually assign ready orders to eligible Online riders. Delivery zones, fees, minimum order, estimates and exception handling remain OPEN.

## Branch assignment rules
Use explicit persisted branch capabilities and operational configuration. Never infer capabilities from descriptive text or default them to true. Exclude inactive, closed, unavailable or mode-ineligible branches. Persist assigned branch and auditable assignment reason. If no branch qualifies, fail closed.

## Release gates
Verify branch master data; approve workflows for all three modes; complete dine-in session and payment decisions; decide delivery coverage/fees and exception handling; decide pickup timing/capacity; verify menu/options/prices/availability; define cancellation and notifications; test secure order access.

## Status vocabulary
DECIDED = explicitly approved. PROPOSED = recommended, not approved. OPEN = requires decision. DEFERRED = excluded from V1. OBSERVED = found in current code, not proof of correctness.

Any scope change updates this document, requirements, journeys, architecture, decision register and acceptance tests. Existing code is evidence of current behavior, not authority for product scope.
