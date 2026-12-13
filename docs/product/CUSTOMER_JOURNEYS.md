# Customer Journeys

**Status:** Proposed flows grounded in existing branch-based ordering behavior.

## 1. Discover a business
1. Customer opens the Manikanta Group storefront.
2. Home page lists only active, approved businesses.
3. Customer selects a business.
4. Business page shows verified identity, locations and supported fulfilment modes.
5. Customer opens the business catalogue/menu.

Handle no active businesses, temporary closure, missing location data and unavailable catalogue content.

## 2. Browse and build cart
1. Customer browses categories or searches.
2. Items show verified name, price/rate label, availability and approved imagery.
3. Customer selects permitted variants/options and quantity.
4. Cart associates each line with its business and fulfilment location.
5. Customer edits quantities/removes items.
6. Server revalidates basket before checkout and order placement.

Never infer price from client state. Existing API validation uses quantity 1–50; confirm whether this is policy before treating the range as permanent.

## 3. Delivery
1. Customer selects delivery for an enabled business/location.
2. Customer enters name, mobile and delivery address.
3. Server validates serviceability against configured delivery coverage.
4. Server calculates item totals, taxes and delivery charges.
5. Storefront shows complete amount and confirmed estimate.
6. Customer reviews and submits.
7. System creates an order or approved fulfilment group and returns a reference.

Do not claim delivery serviceability when the system cannot decide coverage.

## 4. Store pickup
1. Customer selects pickup for an enabled business/location.
2. Storefront shows exact collection location and verified hours.
3. Customer provides required contact details.
4. If scheduled pickup exists, customer selects a server-confirmed available slot.
5. Storefront shows collection instructions and total.
6. Customer submits and receives reference/status.

OPEN: immediate vs scheduled pickup, capacity, lead time and cut-off.

## 5. Order tracking
1. Customer opens confirmation link or enters reference with required verification.
2. System returns only customer-safe order details.
3. Status and timestamps are shown chronologically.
4. Internal notes and staff-only data are never exposed.

An order ID alone must not authorize access to customer PII. Existing GET /orders/:id requires a privacy/security review.

## 6. Village-scoped multi-business basket — DECIDED
Customers may combine items from multiple businesses and branches only when all selected locations share the same canonical village ID. Cross-village combinations are blocked. The checkout must preserve separate fulfilment groups and responsibilities per business/branch. If coordinated checkout and payment cannot be safely supported for the selected group, reject the combined submission with a clear reason instead of silently creating separate orders. Server-side enforcement is mandatory.

## 7. Cancellation and support
Show cancellation, modification, refund and support options only after policies are approved and implemented. Do not promise timing or eligibility without a verified policy.
