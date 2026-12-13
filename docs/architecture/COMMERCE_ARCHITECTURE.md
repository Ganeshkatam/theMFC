# Commerce Architecture — Proposed Target

**Status:** Proposed; validate against existing API and database before implementation.

## 1. Principles
- Keep public storefront concerns separate from admin UI.
- Shared group-level discovery and commerce; distinct business identities/catalogues.
- Business and fulfilment location are explicit domain concepts.
- Server/database owns price, availability, fulfilment eligibility and order state.
- Persist durable order records and immutable line snapshots.
- Separate order placement from payment settlement.
- Make mutation APIs retry-safe and concurrency-safe.

## 2. Domain boundaries
- **Group/business directory:** group metadata, participating businesses, identity assets and publication state.
- **Catalogue:** categories, items, variants, add-ons, attributes, prices, availability and media.
- **Location/fulfilment:** addresses, hours, fulfilment modes, delivery coverage/fees and pickup rules.
- **Cart/pricing:** provisional selections; server re-prices and validates.
- **Orders:** immutable snapshots, customer contact, fulfilment data, lifecycle and event history.
- **Payments (OPEN):** attempts, provider references, webhook verification, settlement/refund and reconciliation.
- **Notifications:** dispatch on meaningful order transitions; channels/provider OPEN.

## 3. Conceptual entities
Group, Business, Location, Category, CatalogItem, ItemOptionGroup, ItemOption, Price, Availability, DeliveryZone, PickupRule, Cart, CartLine, Order, OrderLine, FulfilmentGroup, PaymentAttempt, OrderEvent and IdempotencyRecord.

This is a logical model, not a migration request. Inspect api/db migrations and reuse existing tables/adapters where they satisfy the invariant.

## 4. Business-specific catalogue capabilities
Use shared primitives with business-specific item capabilities rather than forcing every business into the same fixed schema. Candidate dimensions (only if the business confirms them):
- Sweets: unit/weight/pack size, storage notes, gift packaging.
- Bakery: size, flavour, customization and preorder lead time.
- Food court: portion, add-ons, dietary labels and preparation availability.
- Catering: enquiry/quote workflow may fit better than fixed-price checkout.

These are candidate data dimensions, not assertions that they are currently offered.

## 5. Cart and checkout boundary — DECIDED
A cart/checkout may include **multiple businesses and branches if, and only if, every participating location is in the same village**.
- Cross-village cart combinations are rejected.
- Use canonical village IDs, never free-text village-name matching.
- Model a parent checkout/order with separate business/location fulfilment groups; retain separate ownership, inventory, pricing, tax, cancellation/refund and status rules per group.
- Do not represent combined checkout as one operationally unified order unless coordination, payment settlement and fulfilment policies are designed and implemented.
- If the platform cannot safely coordinate all selected businesses, fail closed and explain which selections require separate checkouts.
- Enforce village boundary and business eligibility in server validation.

## 6. Conceptual API contracts
- GET /businesses — published directory.
- GET /businesses/:slug — business profile and locations.
- GET /businesses/:slug/catalog — public catalogue and availability.
- POST /cart/validate — validate lines, options, quantity and price.
- POST /checkout/quote — authoritative total, eligibility, serviceability and quote expiry.
- POST /orders — create order from validated quote and idempotency key.
- GET /orders/:reference — customer-authorized summary/status.
- Payment endpoints/webhook — only after provider selection and threat model.

These are target contracts, not mandatory endpoint renames. Preserve compatibility or version changes deliberately.

## 7. Integrity and concurrency invariants
- Database-enforced unique order/public references.
- Foreign keys from location to business and item to owning business.
- Transactional order, line snapshot and initial event creation.
- Atomic stock/slot reservation where relevant.
- Idempotency keys scoped to session/customer and operation; same key/payload returns same outcome; conflicting payload is rejected.
- Store money as integer minor units or rigorously consistent decimal; never binary floating-point.
- Persist UTC timestamps and render in configured timezone.
- Central state machine rejects illegal transitions.

## 8. Deployment
Current evidence shows Next.js storefront, standalone Node API and separate admin app. Preserve boundaries unless measured evidence justifies change. Keep secrets server-side. Production must explicitly require durable PostgreSQL; JSON mode should be constrained to local/test scenarios.
