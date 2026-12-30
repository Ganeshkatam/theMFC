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

### Customer Web client contract (`Phase 3` — `web/src/lib/checkoutIdempotency.ts`)
- **Storage & binding:** Persist `{ customerId, signature, key, createdAt }` in `sessionStorage` (`mfc_checkout_idempotency_v1`, 30-minute TTL, key capped at 128 chars matching `POST /orders`). Never rely on React memory alone.
- **Canonical signature:** Aligns with `api/db/repository.mjs` `computeOrderFingerprint()` and additionally includes `variantId` and `paymentMethod` so client rotates defensively on any variant-only or payment-method edit.
- **Atomic submission guard:** `CheckoutClient.tsx` guards `handlePlaceOrder` with a synchronous `submittingRef` lock before `await flushPendingSync()` and keeps it locked across navigation on success.
- **HTTP outcome classification (zero auto-resubmission):**
  - `200` (`idempotentReplay: true`) / `201` with `order.id`: clear key + draft, refresh cart, navigate to `/orders/:id`.
  - `200` without `order.id`, `408`, `429`, `5xx`, timeout (`25s` `AbortController`), or network failure: **preserve exact key & payload** so manual retry/reload replays safely without duplicate orders.
  - `401`: clear key and local session/CSRF state.
  - `400`, `403`, `422`: definitive rejection before commit; preserve session, keep key, no auto-retry.
  - `409 IDEMPOTENCY_KEY_CONFLICT` (payload mismatch): rotate/clear key and ask user to review and resubmit manually.
  - `409 IDEMPOTENCY_KEY_CONFLICT` (cross-account): clear key and warn user to verify account before resubmitting.
  - Other `409` (business conflict such as stock/offer/branch closed): clear key and ask user to review updated quote.
- **Account switching & logout:** Clear stored key in `clearLocalSession()`, `logout()`, and whenever `CheckoutClient` detects a changed `customer.id`.
- **Test coverage:** Unit/contract tests in `web/tests/checkoutIdempotency.test.mjs` covering signature stability/sensitivity, reload persistence, account switching, TTL rotation, all HTTP status classifications, and synchronous lock invariants.

## Staff review
Every submitted order requires staff acceptance/rejection before preparation. Submission is not acceptance. Accepted orders enter the branch kitchen queue automatically.

## Acceptance criteria
Unauthenticated submission fails; tampered totals are rejected/ignored; unavailable items block checkout; stale quotes require refresh; retries create one order; confirmation states pending review and assigned branch.

## Open decisions
Pickup capacity/scheduling, delivery serviceability/fees and dine-in payment follow the decision register.