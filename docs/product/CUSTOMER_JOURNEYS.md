# MFC Restaurant V1 — Customer Journeys

**Status:** Target journeys; operating policies remain subject to the decision register.

## 1. Discover and browse
1. Customer opens MFC restaurant storefront.
2. Home presents verified MFC information and branch information where appropriate.
3. Customer browses menu categories or searches.
4. Item details show verified description, price, availability and configured options.
5. Customer adds eligible items to cart.

No group directory or independent sweets/bakery/catering storefronts are part of V1.

## 2. Cart and validation
1. Customer adds, updates or removes menu items.
2. Cart shows current server-validated information.
3. Customer chooses dine-in, pickup or delivery.
4. Server validates items, options, quantity, availability and mode eligibility.
5. Server calculates a fresh quote.
6. If a required policy or amount is unresolved, checkout is blocked with a clear reason.

A V1 order is assigned to one branch. Cross-branch split fulfilment is out of scope.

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
1. Customer selects pickup.
2. Server identifies eligible branches using explicit pickup capability and current configuration.
3. System assigns one branch under approved routing policy.
4. Storefront shows confirmed collection location and verified instructions.
5. Customer reviews quote and submits.
6. Confirmation shows reference, assigned branch and approved pickup timing.

**OPEN:** immediate vs scheduled, preparation lead time, capacity, cut-off and collection workflow.

## 6. Delivery
1. Customer selects delivery and provides required contact/location details.
2. Server validates serviceability and eligible branches.
3. Server calculates item totals, taxes, delivery fee and minimum-order constraints.
4. Storefront displays complete quote and supported estimate.
5. Customer reviews and submits.
6. Confirmation shows reference, assigned branch and approved delivery status/estimate.

**OPEN:** delivery ownership, zones, fees, minimum order, hours, distance rules and exceptions.

## 7. Order acceptance and tracking
Every submitted order is pending staff review. Customers must not see it as accepted or preparing until authorized branch staff accepts it. Rejected orders show a customer-safe outcome. Public tracking must not expose internal review notes.

## 8. Kitchen preparation and handover
After staff acceptance, the order becomes eligible for branch kitchen/preparation work. Authorized staff move it to PREPARING and then READY. READY is not completion: dine-in service, pickup collection or delivery handover must be confirmed under the relevant mode workflow. Each order retains its own state even when attached to a shared dine-in table session.

## 9. Tracking and support
Authorize access before returning order/customer data. Show customer-safe statuses and timestamps only. An order reference alone must not authorize PII access. Cancellation, modification, refund and support options appear only after eligibility and policy are approved and implemented.

## 10. Deferred journeys
Group business discovery, multi-business shopping, cross-business/split-branch carts, independent sweets/bakery/namkeen/cakes/catering storefronts and catering quotation are excluded from V1. This does not authorize destructive deletion of existing routes or data without dependency review.
