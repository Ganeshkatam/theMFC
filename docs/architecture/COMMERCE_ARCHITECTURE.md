# Commerce Architecture — MFC Restaurant V1 Target

**Status:** Proposed target aligned to approved product scope; validate against current API/database before implementation.

## 1. Principles
- V1 is one restaurant brand with three operational branches.
- Dine-in, pickup and delivery are first-class fulfilment modes.
- Dine-in supports table QR and staff-assisted entry through one canonical order pipeline.
- Branch assignment is server-side and uses explicit eligibility configuration.
- PostgreSQL/server owns menu, pricing, availability, quote and order state.
- MFC backend owns authentication, sessions, authorization and business logic; Supabase is used as managed PostgreSQL infrastructure only.
- Persist durable orders and immutable line snapshots.
- Separate order placement from payment settlement.
- Mutations are transactional, retry-safe and concurrency-safe.
- Preserve future extension points without marketplace behavior in V1.

## 2. Domain boundaries
- **Restaurant identity:** MFC public identity and publication state.
- **Branch/location:** address, hours, operational status, capabilities and service configuration.
- **Catalogue:** categories, items, variants/options, prices, availability and media.
- **Fulfilment:** dine-in service points/tables and QR mapping, pickup rules, delivery coverage and branch eligibility.
- **Cart/pricing:** provisional selections; server re-prices and validates.
- **Branch routing:** candidate filtering, eligibility, assignment reason and audit.
- **Orders:** immutable snapshots, customer contact, fulfilment context, entry channel, staff acceptance state and event history.
- **Staff authorization:** identity, role, branch scope and auditable staff actions.
- **Kitchen operations:** one branch-scoped shared queue per branch, accepted-order visibility, preparation transitions, readiness and handover boundary.
- **Delivery operations:** MFC rider availability, manual branch-staff assignment, rider delivery progress and auditable completion.
- **Payments:** methods, collection timing, attempts, settlement/refund and reconciliation; dine-in policy OPEN.
- **Notifications:** dispatch on meaningful transitions; channels/provider OPEN.

## 3. Conceptual entities
Restaurant, Branch, BranchCapability, BranchHours, Category, MenuItem, ItemOptionGroup, ItemOption, BasePrice, BranchPriceOverride, BranchItemAvailability, Customer, CustomerCredential/AuthIdentity, CustomerSession, DineInServicePoint, DineInQrCredential (or secure equivalent), DineInTableSession, SessionOrder association, Cart, CartLine, Quote, Order, OrderLine, OrderEvent, StaffActor/Role/BranchScope, Rider, RiderAvailability, DeliveryAssignment, PaymentRecord and IdempotencyRecord.

This is a logical model, not a migration request. Inspect existing migrations and reuse structures where they satisfy invariants. Do not create tables solely because they appear here.

## 4. Fulfilment model
Every V1 order has exactly one mode and one assigned branch.

**Dine-in:** table QR and staff-assisted workflows both resolve to a valid service point associated with an active branch. One active table session groups multiple orders until authorized staff closes it. QR resolution must not grant order access. Staff-assisted actions require authenticated branch-scoped permissions.

**Pickup:** requires explicit pickup capability, operational availability and approved timing/capacity rules.

**Delivery:** requires explicit delivery capability, address/serviceability validation and configured fees/coverage rules. MFC's own riders fulfil delivery orders.

## 5. Dine-in request flow
### QR channel
1. Customer scans opaque QR identifier.
2. Server resolves identifier to service point and branch; verifies active/revocation state and dine-in capability.
3. Server returns only safe public context (branch and service-point display labels, availability).
4. Cart/quote references a server-validated context; client cannot override branch/service-point mapping.
5. Order placement revalidates context and all catalogue/price/availability data.
6. Transactionally find or create the table's active session and attach the new order; concurrent requests must not create duplicate active sessions.

### Staff channel
1. Staff authenticates.
2. Server verifies role and branch scope.
3. Staff selects service point within authorized branch.
4. Shared quote/order services validate all order inputs.
5. Persist staff actor and entry channel for audit.
6. Use the same atomic find-or-create session operation as QR orders.

Both channels converge before quote validation and durable order creation. No channel-specific price or order-state bypass is permitted.

## 6. Staff acceptance and order lifecycle
- Every successful submission creates a durable SUBMITTED order, not an accepted order.
- An authorized staff actor within the assigned branch must accept or reject before preparation.
- QR, staff-assisted, pickup and delivery submissions share the same acceptance state machine.
- State transitions are atomic, conditional on expected current state and recorded as append-only events.
- Concurrent accept/reject actions have one winner; stale actions return conflict.
- Order completion and dine-in session closure are separate operations.

## 7. Kitchen workflow and queue
### Queue topology
- Each branch owns one logical shared kitchen queue.
- All ACCEPTED orders assigned to the branch enter that queue, regardless of dine-in, pickup or delivery mode.
- No category-based, item-based, station-based or device-based routing is applied in V1.
- The queue is branch-scoped and does not expose orders assigned to another branch.
- Each order is an independent actionable entry. Dine-in table-session membership may be shown as context but does not merge order identity or lifecycle.
- This logical queue does not prescribe the physical kitchen layout, staffing model, screen or printer.

### Queue lifecycle
1. SUBMITTED remains in staff review and is not actionable kitchen work.
2. Successful staff acceptance makes the order eligible for the assigned branch queue.
3. Authorized staff transition ACCEPTED → PREPARING → READY.
4. REJECTED and CANCELLED orders are not actionable.
5. READY remains distinct from COMPLETED; fulfilment-mode handover is required.
6. Queue state is reconstructed from durable PostgreSQL state after refresh/reconnect.

### Authorization and consistency
- Queue reads and mutations are authenticated, role-authorized and branch-scoped server-side.
- Preparation transitions use expected-state checks in a database transaction.
- Append-only order events record actor, timestamp and transition.
- Stale/concurrent actions return a conflict and cannot silently overwrite a newer state.
- Kitchen views receive only the operational data required for preparation; avoid unnecessary customer PII.

## 8. Delivery assignment
- Delivery is fulfilled by MFC's own riders.
- Rider availability is controlled by the rider in the Rider App. Offline riders are ineligible for new assignments; going offline does not erase existing assignments.
- Authorized branch staff manually assign ready delivery orders to eligible Online riders through the Admin Dashboard.
- Automatic rider selection and dispatch are excluded from V1.
- Assignment and reassignment are server-authorized, branch-scoped and auditable.
- The Rider App exposes only the rider's own assignments and the minimum delivery/customer information needed for fulfilment.
- Rider delivery updates must follow the approved order/fulfilment state machine; they cannot bypass staff acceptance or kitchen readiness.
- Rider acceptance/decline and failed-delivery/reassignment rules remain OPEN.

## 9. Branch routing
1. Load active branches and explicit mode capabilities.
2. Exclude inactive, closed, unavailable or otherwise ineligible branches.
3. For dine-in, branch is determined by validated service-point context; do not run generic nearest-branch routing.
4. For pickup/delivery, apply mode-specific serviceability constraints.
5. Rank eligible candidates using an approved deterministic policy.
6. Persist selected branch and assignment reason with the order.
7. If no branch qualifies, fail closed.

Never infer capabilities by parsing descriptive fields. Never default mode capability to true. A closed branch must not remain eligible because of a distance score.

## 10. Cart and checkout
- V1 cart contains MFC menu items only.
- A V1 order is fulfilled by one branch; split-branch fulfilment is out of scope.
- Server revalidates all lines and recomputes quote before creation.
- Dine-in quote is bound to validated service-point context.
- Quote expiry and stale-quote behavior must be explicit.
- If item unavailable, option invalid, branch ineligible or total incomplete, reject placement with structured reason.
- Never trust client-supplied branch assignment or final total.

## 11. Customer identity and authentication

- Customer registration and login are mandatory before order placement; guest checkout is excluded from V1.
- MFC backend owns credential verification, session lifecycle, authentication, authorization and customer identity resolution.
- Supabase is used as managed PostgreSQL database infrastructure only. Do not make Supabase Auth, Edge Functions or Supabase client-side data access the required application identity/business-logic layer.
- Store password verifiers using a current, approved password-hashing algorithm; never store plaintext or reversible passwords. Keep session credentials in secure, HTTP-only cookies and enforce expiry, rotation/revocation and CSRF protections as appropriate to the chosen session design.
- Backend derives `customer_id` from the authenticated session for every customer order operation. Never accept a client-supplied `customer_id` as an ownership claim.
- Each order has a non-null foreign key to its customer. Customer order history is queried by the authenticated customer identity and is ownership-checked server-side.
- Authentication method, account recovery, phone/email verification and exact session technology remain implementation decisions; do not silently assume a provider or delivery channel.
- Use least-privilege database credentials, private server-to-database connectivity where available, managed secrets and TLS. Database credentials must never reach browser or mobile clients.

## 12. Conceptual API capabilities
- GET /menu — published MFC menu and customer-visible availability.
- GET /branches — verified public branch information.
- POST /cart/validate — validate lines, options, quantity and price.
- POST /checkout/quote — validate mode, context, branch eligibility, serviceability and total; return quote expiry.
- POST /orders — create from valid quote and idempotency key.
- GET /orders — authenticated customer's paginated order history.
- GET /orders/:reference — customer-authorized summary/status; backend derives customer identity from session and verifies ownership.
- Dine-in context endpoint(s) — resolve QR identifier and validate service-point context.
- Staff order endpoint(s) — authenticated and branch-scoped; reuse shared order domain services.
- Payment endpoints/webhooks — only after payment policy/provider and threat model are approved.

These are target capabilities, not mandatory endpoint renames. Preserve compatibility deliberately.

## 13. Integrity and concurrency
- Database-enforced unique order/public references.
- Foreign keys from order to assigned branch and menu item to restaurant.
- Transactional order, line snapshots, initial event and table-session association creation.
- Database-enforced one-active-session-per-table invariant; concurrent first orders serialize or conflict safely.
- Session closure is an authorized, audited staff mutation; closed sessions reject new order attachment.
- Atomic reservation of stock/slots/table capacity where enabled.
- Idempotency keys scoped to customer/session and operation; same key/payload replays outcome; conflicting payload rejected.
- Store money as integer minor units or rigorously consistent decimal.
- Persist UTC timestamps and render in configured timezone.
- Central state machine rejects illegal transitions; staff acceptance is required before preparation.
- Record branch assignment/reassignment and staff actions as auditable events.
- QR credentials are revocable and never treated as authorization for order reads.

## 14. Future extension boundary
Future business types may reuse primitives where semantics match. Do not add group directory, cross-business cart, merchant orchestration or independent non-restaurant storefront behavior to V1.

## 15. Deployment
Current repository evidence indicates Next.js storefront, standalone Node API and separate admin app. Preserve boundaries unless measured evidence justifies change. Production requires durable PostgreSQL. JSON persistence must be restricted to local/test use, never a silent production fallback.

## 16. Three-role operational authorization and automatic entry
- **Branch Manager:** review/accept/reject submitted orders; view branch operations; manage branch staff assignments/permissions where authorized; perform audited branch-level overrides.
- **Order & Handover Staff:** staff-assisted order entry; accept/reject only with explicit review permission; confirm mode-specific customer handover.
- **Kitchen Staff:** read accepted branch queue; transition ACCEPTED → PREPARING → READY. No order review or customer handover permission by default.
- Handover responsibility is combined with Order & Handover Staff; V1 has no separate handover role.
- Platform-wide identity/security administration is separate from branch operational roles.
- All role assignments are explicitly scoped to branches; server-side authorization is mandatory for every read and mutation.
- Successful acceptance immediately adds the order to the assigned branch queue. No acknowledgement/claim state/action exists.
