# Commerce Architecture — MFC Restaurant V1 Target

**Status:** Proposed target aligned to approved product scope; validate against current API/database before implementation.

## 1. Principles
- V1 is one restaurant brand with three operational branches.
- Dine-in, pickup and delivery are first-class fulfilment modes.
- Branch assignment is server-side and uses explicit eligibility configuration.
- PostgreSQL/server owns menu, pricing, availability, quote and order state.
- Persist durable orders and immutable line snapshots.
- Separate order placement from payment settlement.
- Mutations are transactional, retry-safe and concurrency-safe.
- Preserve future extension points without marketplace behavior in V1.

## 2. Domain boundaries
- **Restaurant identity:** MFC public identity and publication state.
- **Branch/location:** address, hours, operational status, capabilities and service configuration.
- **Catalogue:** categories, items, variants/options, prices, availability and media.
- **Fulfilment:** dine-in service point/table, pickup rules, delivery coverage and branch eligibility.
- **Cart/pricing:** provisional selections; server re-prices and validates.
- **Branch routing:** candidate filtering, eligibility, assignment reason and audit.
- **Orders:** immutable snapshots, customer contact, fulfilment data, lifecycle and event history.
- **Payments:** methods, collection timing, attempts, settlement/refund and reconciliation; dine-in policy OPEN.
- **Notifications:** dispatch on meaningful transitions; channels/provider OPEN.

## 3. Conceptual entities
Restaurant, Branch, BranchCapability, BranchHours, Category, MenuItem, ItemOptionGroup, ItemOption, BasePrice, BranchPriceOverride, BranchItemAvailability, DineInServicePoint (or approved equivalent), DeliveryZone, PickupRule, Cart, CartLine, Quote, Order, OrderLine, OrderEvent, PaymentRecord and IdempotencyRecord.

This is a logical model, not a migration request. Inspect existing migrations and reuse structures where they satisfy invariants. Do not create tables solely because they appear here.

## 4. Fulfilment model
Every V1 order has exactly one mode and one assigned branch.

**Dine-in:** requires valid service context associated with a branch. Table/service-point representation and session lifecycle remain OPEN. Do not assume QR-only or customer-selected branch flow.

**Pickup:** requires explicit pickup capability, operational availability and approved timing/capacity rules.

**Delivery:** requires explicit delivery capability, address/serviceability validation and configured fees/coverage rules.

## 5. Branch routing
1. Load active branches and explicit mode capabilities.
2. Exclude inactive, closed, unavailable or otherwise ineligible branches.
3. Apply mode-specific serviceability constraints.
4. Rank eligible branches using an approved deterministic policy.
5. Persist selected branch and assignment reason with the order.
6. If no branch qualifies, fail closed.

Never infer capabilities by parsing descriptive fields. Never default mode capability to true. A closed branch must not remain eligible because of a distance score.

## 6. Cart and checkout
- V1 cart contains MFC menu items only.
- A V1 order is fulfilled by one branch; split-branch fulfilment is out of scope.
- Server revalidates all lines and recomputes quote before creation.
- Quote expiry and stale-quote behavior must be explicit.
- If item unavailable, option invalid, branch ineligible or total incomplete, reject placement with structured reason.
- Never trust client-supplied branch assignment or final total.

## 7. Conceptual API capabilities
- GET /menu — published MFC menu and customer-visible availability.
- GET /branches — verified public branch information.
- POST /cart/validate — validate lines, options, quantity and price.
- POST /checkout/quote — validate mode, branch eligibility, serviceability and total; return quote expiry.
- POST /orders — create from valid quote and idempotency key.
- GET /orders/:reference — customer-authorized summary/status.
- Dine-in context endpoint(s) — resolve/validate service point under approved workflow.
- Payment endpoints/webhooks — only after payment policy/provider and threat model are approved.

These are target capabilities, not mandatory endpoint renames. Preserve compatibility deliberately.

## 8. Integrity and concurrency
- Database-enforced unique order/public references.
- Foreign keys from order to assigned branch and menu item to restaurant.
- Transactional order, line snapshots and initial event creation.
- Atomic reservation of stock/slots/table capacity where enabled.
- Idempotency keys scoped to customer/session and operation; same key/payload replays outcome; conflicting payload rejected.
- Store money as integer minor units or rigorously consistent decimal.
- Persist UTC timestamps and render in configured timezone.
- Central state machine rejects illegal transitions.
- Record branch assignment/reassignment as auditable events.

## 9. Future extension boundary
Future business types may reuse primitives where semantics match. Do not add group directory, cross-business cart, merchant orchestration or independent non-restaurant storefront behavior to V1.

## 10. Deployment
Current repository evidence indicates Next.js storefront, standalone Node API and separate admin app. Preserve boundaries unless measured evidence justifies change. Production requires durable PostgreSQL. JSON persistence must be restricted to local/test use, never a silent production fallback.
