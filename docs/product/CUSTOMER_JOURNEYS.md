# MFC Restaurant V1 — Customer Journeys

**Status:** Target journeys; operating policies remain subject to the decision register.

## 1. Discover and browse
1. Customer opens MFC restaurant storefront.
2. Home presents verified MFC information, database-driven restaurant categories (9 active V1 categories), active offers and chef combos. No homepage branch picker.
3. Customer browses menu categories or searches.
4. Item details show verified description, price, active offer/discount, availability and configured options.
5. Customer signs in (required before cart mutations) and adds eligible items to the PostgreSQL-backed cart.

No group directory or independent sweets/bakery/namkeen/cakes/pastries/mocktails/milkshakes/beverages/catering storefronts are part of V1.

## 2. Cart and validation
1. Authenticated customer adds, updates or removes menu items (persisted in PostgreSQL with optimistic concurrency; no `localStorage` cart fallback).
2. Cart shows unique product count separately from total unit quantity, plus server-validated prices and availability.
3. Customer chooses one of the three fulfilment modes: **dine-in** (QR-code or staff-assisted ordering), **pickup**, or **delivery**.
4. Server validates items, options, quantity, offers/coupons, availability and mode eligibility against active V1 branches (`thagarapuvalasa`, `sangivalasa`).
5. Server calculates a fresh authoritative quote.
6. If a required policy or amount is unresolved, checkout is blocked with a clear reason.

A V1 customer order never exposes internal branch allocation details. Pydibhimavaram is excluded from V1.

## 3. Dine-in — table QR
1. Customer scans the QR code on the table/service point.
2. Server resolves the opaque identifier to an active branch and service point.
3. Storefront displays the resolved branch and service-point label.
4. Customer browses/adds items and chooses dine-in.
5. Server binds the quote to the resolved context and validates menu, price and availability.
6. Customer reviews and submits.
7. The first accepted order creates the table's active session; subsequent orders append to that session until staff closes it.
8. Confirmation displays order reference, assigned branch and service-point label.

Invalid, revoked, disabled or unavailable contexts fail closed. QR resolution does not authorize access to existing orders.

## 4. Dine-in — staff-assisted
1. Authorized staff member starts an order in the staff interface.
2. Staff selects an authorized active branch and the service point/table.
3. Staff enters or confirms order lines and required customer details.
4. Server validates staff permissions, branch scope, service point, menu, options, price and availability.
5. Staff reviews the server-generated quote and confirms.
6. Order is created through the same canonical order service used by QR ordering.
7. The order is attached to the table's existing active session, or creates that session if this is the first accepted order.
8. Staff-assisted order is submitted into the same pending-review lifecycle; order entry does not bypass staff acceptance.
9. Authorized staff receives the reference and continues the operational workflow. Authorized staff closes the shared session when table service is complete.

Staff-assisted ordering cannot bypass pricing, idempotency, audit or order-state rules.

## 5. Pickup
1. Authenticated customer selects **pickup**.
2. Server identifies eligible active V1 branches (`thagarapuvalasa`, `sangivalasa`) using explicit pickup capability and current configuration.
3. System assigns one branch internally under approved routing policy (no customer branch picker; internal branch allocation metadata remains hidden).
4. Storefront shows verified collection instructions and timing once approved.
5. Customer reviews authoritative quote (including any valid coupon/offer) and submits.
6. Confirmation shows durable order reference, pickup status and collection handover verification code.

**OPEN:** immediate vs scheduled, preparation lead time, capacity and cut-off.

## 6. Delivery (MFC's own riders)
1. Authenticated customer selects **delivery** and provides required contact/location details (saved or newly entered address).
2. Server validates serviceability, COD eligibility and eligible active V1 branches (`thagarapuvalasa`, `sangivalasa`).
3. Server calculates item totals, offers/discounts, taxes, delivery fee and minimum-order constraints.
4. Storefront displays complete server-authoritative quote and supported estimate.
5. Customer reviews and submits.
6. Confirmation shows durable order reference and delivery status. MFC's own riders fulfil the order after manual assignment by authorized branch staff once READY (no third-party delivery integration).

**OPEN:** zones, fees, minimum order, hours, distance rules and failed-delivery exceptions.

## 6A. Table reservations (separate feature — not a fulfilment mode)
1. Customer navigates to `/reservations`, selects an active V1 branch (`thagarapuvalasa` or `sangivalasa`), date/time window and guest count.
2. Server checks real-time table availability excluding overlapping `PENDING`, `CONFIRMED` and `CHECKED_IN` bookings.
3. Authenticated customer submits a reservation request; PostgreSQL enforces zero overlap atomically (`btree_gist` exclusion constraint).
4. Authorized branch staff approve, reject, assign a table or reschedule the reservation (recorded in immutable `reservation_audit_logs`).
5. On arrival, staff check the reservation in — atomically opening an `OPEN` dine-in session linked to the table. Subsequent ordering proceeds via the **dine-in** fulfilment mode (QR-code or staff-assisted ordering).
6. Customer may cancel eligible reservations (`PENDING` / `CONFIRMED`), and staff mark the reservation `COMPLETED` or `NO_SHOW`. See `../operations/TABLE_RESERVATIONS_SPEC_V1.md`.

## 7. Order acceptance and tracking
Every submitted order is pending staff review. Customers must not see it as accepted or preparing until authorized branch staff accepts it. Rejected orders show a customer-safe outcome. Public tracking must not expose internal review notes.

## 8. Kitchen preparation and handover
After staff acceptance, the order becomes eligible for branch kitchen/preparation work. Authorized staff move it to PREPARING and then READY. READY is not completion: dine-in service, pickup collection or delivery handover must be confirmed under the relevant mode workflow. Each order retains its own state even when attached to a shared dine-in table session.

## 9. Tracking and support
Authorize access before returning order/customer data. Show customer-safe statuses and timestamps only. An order reference alone must not authorize PII access. Cancellation, modification, refund and support options appear only after eligibility and policy are approved and implemented.

## 10. Deferred journeys
Group business discovery, multi-business shopping, cross-business/split-branch carts, independent sweets/bakery/namkeen/cakes/catering storefronts and catering quotation are excluded from V1. This does not authorize destructive deletion of existing routes or data without dependency review.
