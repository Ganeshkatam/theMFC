# Product Requirements Document — MFC Restaurant V1

**Status:** Approved V1 scope baseline; operational policies remain partially open  
**Product:** Manikanta Food Court (MFC)  
**Repository:** Ganeshkatam/theMFC

## 1. Product vision
Provide one reliable digital ordering experience for MFC customers across its three branches. Customers browse the restaurant menu and place dine-in, pickup or delivery orders. The system validates the order, assigns an eligible branch internally, records it durably and provides secure confirmation/status access.

V1 is restaurant-only. Architecture remains extensible for future business types, but a multi-business marketplace is not part of this release.

## 2. Confirmed scope
- **DECIDED:** One MFC restaurant brand.
- **DECIDED:** Three branches: Thagarapuvalasa, Sangivalasa and Pydibhimavaram.
- **DECIDED:** Dine-in, pickup and delivery are all included in V1.
- **DECIDED:** Branch assignment is internal routing; no general customer branch picker.
- **DECIDED:** Customer registration and login are mandatory before order placement; guest checkout is excluded.
- **DECIDED:** MFC backend owns authentication, session management and authorization. Supabase is used as the managed PostgreSQL database, not as the application backend or authentication provider.
- **DECIDED:** PostgreSQL catalogue/order source of truth; global base prices may have branch overrides.
- **DEFERRED:** Independent sweets, bakery, namkeen, cakes and catering storefronts/workflows.
- **DEFERRED:** Multi-business marketplace, cross-business cart and combined checkout.

Exact addresses, contacts, hours, coverage, menu content, prices and operating policies require business verification.

## 3. Goals
1. Browse active MFC menu and view accurate prices/options/availability.
2. Support all three approved fulfilment modes.
3. Assign each order to an eligible branch using server-side rules.
4. Show assigned branch and fulfilment information after submission.
5. Calculate authoritative quote before placement.
6. Create durable, duplicate-safe orders with immutable snapshots.
7. Provide customer-owned order history and privacy-safe order tracking.
8. Preserve extension boundaries without exposing other business types in V1.

## 4. Non-goals
Group directory, multi-business/split-branch carts, separate sweets/bakery/namkeen/cakes/catering storefronts, catering quote workflows, loyalty/subscriptions/gift cards unless separately approved, online payment gateway before a later release gate, and microservices rewrite without measured justification. Do not destructively remove out-of-scope code/data without dependency and migration review.

## 5. Customer-facing information architecture
Proposed navigation: Home, Menu, Search, Cart, Orders/Track Order, Contact/Locations. Core pages: restaurant home, menu category/listing, item detail/configuration, cart, checkout, confirmation, order status and verified contact/location/policy pages. No group directory or independent business storefronts in V1.

## 6. Functional requirements
See FUNCTIONAL_REQUIREMENTS.md for traceable requirements. P0 requirements include one MFC storefront, three branches, active menu, server-authoritative price/availability, cart validation, dine-in/pickup/delivery, internal branch assignment, durable transactional order creation, idempotent submission and secure order tracking.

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
- Customer browses verified MFC menu.
- Customer can choose dine-in, pickup or delivery.
- A mode is offered only when branch configuration and workflow are active.
- Dine-in binds to valid branch and approved table/service-point context.
- Pickup shows system-assigned branch and verified instructions.
- Delivery passes server-side serviceability checks before final quote.
- Server validates item IDs, options, quantities, availability and prices at placement.
- Submission returns durable unique reference and assigned branch.
- Retry, timeout, duplicate-submit and unavailable-item paths do not create inconsistent/duplicate orders.
- Customer must authenticate before order placement.
- Each order references the customer identity resolved by the backend from the authenticated session.
- Customers can retrieve their own order history and cannot access another customer's orders.
- Tracking exposes only authorized data; mobile, desktop and accessibility checks pass.

See PRODUCT_SCOPE_V1.md, FUNCTIONAL_REQUIREMENTS.md and ../decisions/OPEN_DECISIONS.md.
