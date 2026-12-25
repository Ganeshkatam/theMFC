# Product Requirements Document — MFC Restaurant V1

**Status:** Approved V1 scope baseline; operational policies remain partially open  
**Product:** Manikanta Food Court (MFC)  
**Repository:** Ganeshkatam/theMFC

## 1. Product vision
Provide one reliable digital ordering experience for MFC customers across its two active V1 branches. Customers browse the restaurant-only menu and place dine-in (QR-code or staff-assisted ordering), pickup (collected from the assigned branch) or delivery (fulfilled by MFC's own riders) orders. Customers may also book table reservations as a separate feature (not a fulfilment mode). The system validates the order, assigns an eligible active V1 branch internally, records it durably and provides secure confirmation/status access.

V1 is restaurant-only. Architecture remains extensible for future business types, but a multi-business marketplace is not part of this release.

## 2. Confirmed scope
- **DECIDED:** One MFC restaurant brand (9 active restaurant categories; sweets, namkeen, bakery, cakes, pastries, mocktails, milkshakes and beverages excluded from V1).
- **DECIDED:** Two active V1 branches: **Thagarapuvalasa** and **Sangivalasa**. **Pydibhimavaram** remains excluded from V1.
- **DECIDED:** Three canonical fulfilment modes:
  - **Dine-in:** QR-code ordering and staff-assisted ordering (two entry methods of the same mode).
  - **Pickup:** Customer collects the order from the assigned branch.
  - **Delivery:** MFC's own riders deliver the order.
- **DECIDED:** **Table reservations** are included in V1 as a separate feature, **not** a fulfilment mode, and distinct from active dine-in table sessions (`../operations/TABLE_RESERVATIONS_SPEC_V1.md`).
- **DECIDED:** Branch assignment is internal server-side routing; no general customer-facing branch picker, and internal branch allocation details remain hidden from customers in V1.
- **DECIDED:** Customer registration and login are mandatory before cart mutations and order placement; guest checkout and `localStorage` cart fallback are excluded.
- **DECIDED:** MFC backend owns authentication, session management and authorization. Supabase is used as the managed PostgreSQL database, not as the application backend or authentication provider.
- **DECIDED:** PostgreSQL catalogue/cart/order/reservation source of truth; global base prices may have branch overrides.
- **DECIDED:** Offers & Promotions (percentage, fixed-amount, product/category/cart, coupons, limits) are included in V1 with server-side calculation.
- **DEFERRED:** Independent sweets, bakery, namkeen, cakes, pastries, mocktails, milkshakes, beverages and catering storefronts/workflows.
- **DEFERRED:** Multi-business marketplace, cross-business cart and combined checkout.
- **DEFERRED:** Third-party delivery integration and automated rider dispatch.

Exact addresses, contacts, hours, coverage, menu content, prices and operating policies require business verification.

## 3. Goals
1. Browse active MFC menu and view accurate prices/options/availability.
2. Support all three approved fulfilment modes (dine-in via QR or staff assistance, pickup, own-rider delivery) and separate table reservations.
3. Assign each order to an eligible active V1 branch using server-side rules (keeping allocation internals hidden from customers).
4. Show mode-appropriate confirmation, collection/delivery status and table context after submission.
5. Calculate authoritative quote (including eligible offers/coupons) before placement.
6. Create durable, duplicate-safe orders with immutable snapshots from the authenticated PostgreSQL cart.
7. Provide customer-owned order/reservation history and privacy-safe order tracking.
8. Preserve extension boundaries without exposing other business types in V1.

## 4. Non-goals
Group directory, multi-business/split-branch carts, separate sweets/bakery/namkeen/cakes/catering storefronts, catering quote workflows, loyalty/subscriptions/gift cards unless separately approved, online payment gateway before a later release gate, and microservices rewrite without measured justification. Do not destructively remove out-of-scope code/data without dependency and migration review.

## 5. Customer-facing information architecture
Navigation: Home, Menu, Reservations, Our Story, Locations, Contact (plus Account/Sign In, Bag and Order Now). Core pages: restaurant home, menu category/listing, item detail/configuration, cart, checkout, confirmation, order tracking, dine-in QR entry (`/qr`, `/qr/[branchCode]`), table reservations (`/reservations`), authentication/account and verified location/policy pages. No group directory or independent non-restaurant storefronts in V1.

## 6. Functional requirements
See FUNCTIONAL_REQUIREMENTS.md for traceable requirements. P0 requirements include one MFC storefront, two active V1 branches (`thagarapuvalasa` and `sangivalasa`; `pydibhimavaram` excluded), active restaurant-only menu, server-authoritative price/availability/offers, authenticated PostgreSQL cart, dine-in (QR & staff-assisted)/pickup/own-rider delivery, internal branch assignment, separate table reservations, durable transactional order creation, idempotent submission and secure order tracking.

## 7. Commerce invariants
1. Server/database is authoritative for prices, availability, branch eligibility, taxes, discounts and fulfilment charges.
2. Persist immutable line snapshots: accepted item name, options, unit amount and quantity.
3. Each V1 order has one assigned MFC branch and one fulfilment mode.
4. Reject unavailable items and stale/invalid options at placement.
5. Dine-in, pickup and delivery have distinct input and eligibility validation.
6. Branch capabilities are explicit configuration, never inferred from descriptive text.
7. Do not route to closed, inactive or mode-ineligible branches.
8. If no branch is eligible or a complete quote cannot be computed, fail closed.
9. Separate order placement from payment settlement.
10. An order reference alone must not authorize access to customer PII.
11. Every order is associated with the authenticated customer's server-resolved customer identity; clients cannot choose or override `customer_id`.

## 8. Payment baseline
Existing decision records specify cash/UPI collection at pickup or delivery first and defer online gateway integration. Dine-in payment handling is not covered and remains OPEN. Reconcile payment policy across all three modes before checkout behavior is finalized.

## 9. Brand and content
Use approved MFC brand assets. Do not introduce parent-group or other-business branding into V1. Menu names, descriptions, prices, images, allergens, availability, hours and policies must be business-verified. No invented catalogue content or production demo records.

## 10. Quality requirements
Semantic, keyboard-operable responsive UI; visible focus and accessible errors; strong contrast; optimized imagery; no customer PII in URLs/public markup/analytics/client logs; structured redacted server logs; transactional idempotent mutations; secure order access.

## 11. V1 acceptance criteria
- Customer browses verified restaurant-only MFC menu (9 active categories; excluded categories blocked).
- Customer can choose **dine-in** (QR-code or staff-assisted ordering), **pickup** (assigned branch collection) or **delivery** (MFC's own riders).
- Customer can request, inspect and cancel eligible **table reservations** separately from ordering fulfilment; PostgreSQL prevents overlapping bookings on the same table.
- A mode is offered only when branch configuration and workflow are active and the branch is in the V1 allowlist (`thagarapuvalasa`, `sangivalasa`).
- Dine-in binds to a valid active V1 branch and approved table/service-point context (and rejects excluded, inactive, cross-branch or closed-session references).
- Pickup uses internal server-side branch assignment and presents verified collection instructions when ready.
- Delivery passes server-side serviceability checks before final quote and is fulfilled by MFC's own riders.
- Server validates item IDs, options, quantities, availability, offers and prices at placement.
- Submission returns durable unique reference and customer-safe fulfilment status without exposing internal branch-allocation metadata.
- Retry, timeout, duplicate-submit and unavailable-item paths do not create inconsistent/duplicate orders.
- Customer must authenticate before cart mutations or order placement; cart persists in PostgreSQL (no `localStorage` fallback).
- Each order references the customer identity resolved by the backend from the authenticated session.
- Customers can retrieve their own order and reservation history and cannot access another customer's records.
- Tracking stops polling on terminal statuses and exposes only authorized data; mobile, desktop and accessibility checks pass.

See PRODUCT_SCOPE_V1.md, FUNCTIONAL_REQUIREMENTS.md and ../decisions/OPEN_DECISIONS.md.
