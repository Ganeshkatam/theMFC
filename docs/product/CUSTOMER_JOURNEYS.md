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

## 3. Dine-in
1. Customer selects dine-in.
2. Storefront obtains a valid dine-in context associated with an active MFC branch.
3. Customer reviews cart and mode-specific details.
4. Server validates service-point context, branch and item availability.
5. Customer reviews quote and submits.
6. System creates order and returns reference, assigned branch and dine-in context.

**OPEN:** table identification (QR, code, manual selection or staff-assisted), table/session lifecycle, appending orders to an existing session, kitchen routing, service workflow and payment method/timing. Do not implement an unapproved option as if decided.

## 4. Pickup
1. Customer selects pickup.
2. Server identifies eligible branches using explicit pickup capability and current configuration.
3. System assigns one branch under approved routing policy.
4. Storefront shows confirmed collection location and verified instructions.
5. Customer reviews quote and submits.
6. Confirmation shows reference, assigned branch and approved pickup timing.

**OPEN:** immediate vs scheduled, preparation lead time, capacity, cut-off and collection workflow.

## 5. Delivery
1. Customer selects delivery and provides required contact/location details.
2. Server validates serviceability and eligible branches.
3. Server calculates item totals, taxes, delivery fee and minimum-order constraints.
4. Storefront displays complete quote and supported estimate.
5. Customer reviews and submits.
6. Confirmation shows reference, assigned branch and approved delivery status/estimate.

**OPEN:** delivery ownership, zones, fees, minimum order, hours, distance rules and exceptions.

## 6. Tracking and support
Authorize access before returning order/customer data. Show customer-safe statuses and timestamps only. An order reference alone must not authorize PII access. Cancellation, modification, refund and support options appear only after eligibility and policy are approved and implemented.

## 7. Deferred journeys
Group business discovery, multi-business shopping, cross-business/split-branch carts, independent sweets/bakery/namkeen/cakes/catering storefronts and catering quotation are excluded from V1. This does not authorize destructive deletion of existing routes or data without dependency review.
