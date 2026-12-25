# Cart and Checkout Specification — V1

## Scope and invariants
One MFC restaurant brand, **two active V1 branches** (`thagarapuvalasa` and `sangivalasa`; `pydibhimavaram` excluded), three canonical fulfilment modes (**dine-in** via QR-code or staff-assisted ordering, **pickup** collected from the assigned branch, **delivery** by MFC's own riders). **Table reservations** are a separate feature, not a checkout fulfilment mode. No guest checkout and no `localStorage` cart fallback — the cart is authenticated-only and persisted in PostgreSQL (`carts`, `cart_items`, Migration `024`). Client price, offers, totals, branch eligibility and customer ID are untrusted; internal branch allocation details remain hidden from customers in V1.

## Checkout
1. Authenticate customer.
2. Select fulfilment mode.
3. Collect table context, pickup details or delivery address.
4. Resolve eligible branch internally; no general customer branch picker.
5. Obtain server quote and show item/price/tax/fee breakdown.
6. Revalidate quote, availability, ownership and branch eligibility.
7. Submit with idempotency key.
8. Atomically persist order, immutable lines, lifecycle event and outbox records.
9. Return durable reference and pending staff-review state.

## Cart rules
Use canonical item/option IDs, bounded quantities and cart versioning. Reject unavailable or incompatible lines; never silently drop them. Dine-in QR context binds branch/table server-side.

## Idempotency
Scope key to customer and operation. Same key and canonical payload returns original result; same key with different payload returns conflict. Enforce database uniqueness. Timeout after submission is an unknown outcome; retry with the same key.

## Staff review
Every submitted order requires staff acceptance/rejection before preparation. Submission is not acceptance. Accepted orders enter the branch kitchen queue automatically.

## Acceptance criteria
Unauthenticated submission fails; tampered totals are rejected/ignored; unavailable items block checkout; stale quotes require refresh; retries create one order; confirmation states pending review and assigned branch.

## Open decisions
Pickup capacity/scheduling, delivery serviceability/fees and dine-in payment follow the decision register.