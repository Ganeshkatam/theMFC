# MFC V1 — Technical Readiness Audit

**Audit type:** Static repository and schema review  
**Audited application ref:** `main` at `e01703b48b529017f3cef05195d5d92702987a64`  
**Product baseline:** `docs/restaurant-v1-product-spec`  
**Status:** NOT READY for feature implementation  
**Scope:** Customer storefront, Admin Dashboard, API, PostgreSQL schema, tests and repository structure  
**Limitations:** No live database access, deployment access, application execution, test execution, load test or penetration test was performed. Findings are based on source code and schema at the audited commit.

## 1. Executive verdict

The repository contains a working foundation for a restaurant storefront, a staff administration interface and a Node.js/PostgreSQL API. It does not yet implement the approved MFC V1 operating model.

The highest-impact mismatch is that the current application is still a guest-ordering system with staff-only authentication. The approved product now requires registered customer accounts, MFC-managed authentication, customer-owned order history and a non-null customer relationship on every order.

Other major gaps include:
- No customer identity/authentication or customer profile schema.
- No dine-in fulfilment model in the current order schema or checkout API.
- No Rider App or rider/assignment domain in the repository tree.
- Existing order states do not match the approved SUBMITTED → ACCEPTED → PREPARING → READY model.
- Branch capability and branch eligibility are not explicit database configuration.
- Branch-specific menu price overrides are absent from the inspected schema.
- Existing staff role model is only owner/manager and does not implement the three approved branch-scoped operational role groups.
- Several security and reliability controls need hardening before production use.

Do not start broad feature implementation on top of the current schema without first designing the customer identity, order, branch, fulfilment and authorization migrations.

## 2. Repository baseline

Repository: `Ganeshkatam/theMFC`  
Default branch: `main`  
Audited commit: `e01703b48b529017f3cef05195d5d92702987a64`

Observed top-level application directories:
- `web/`: Next.js customer storefront.
- `admin/`: Next.js staff dashboard.
- `api/`: Node.js HTTP API and PostgreSQL access.
- No rider application directory or rider-related source paths were present in the audited tree.

The repository tree contained 347 entries and was not marked truncated by GitHub.

## 3. Readiness by product area

| Product area | Current implementation evidence | V1 readiness |
|---|---|---|
| Customer storefront | Menu, cart, branch/location and pickup/delivery checkout components exist | PARTIAL |
| Customer registration/login | No customer auth routes or customer auth UI found | NOT IMPLEMENTED |
| Customer identity | No customers table; orders store name and phone directly | NOT IMPLEMENTED |
| Customer order history | No authenticated customer order-list endpoint; order tracking uses a separate access token | NOT IMPLEMENTED |
| Staff authentication | Owner/manager login, sessions and password changes exist | PARTIAL |
| Staff authorization | Branch scope helper exists for owner/manager; three operational roles and granular permissions absent | PARTIAL |
| Dine-in | No dine-in order enum, service-point/table-session schema or dine-in checkout path found | NOT IMPLEMENTED |
| Pickup | Existing quote/order flow supports pickup | PARTIAL |
| Delivery | Existing location-based routing and COD radius logic exist | PARTIAL |
| Branch capabilities | Capabilities inferred in code from free-text floor descriptions; delivery/pickup hardcoded true | NOT READY |
| Global pricing | Menu item rate and variants exist | PARTIAL |
| Branch price overrides | No branch-price override table or equivalent column found in inspected schema | NOT IMPLEMENTED |
| Order lifecycle | Existing seven-state lifecycle differs from approved V1 lifecycle | REWORK REQUIRED |
| Kitchen queue | No explicit accepted-order queue model or approved queue lifecycle in current order states | NOT IMPLEMENTED |
| Rider operations | No rider app, rider table, availability or delivery assignment source found | NOT IMPLEMENTED |
| Notifications | No transactional outbox or provider delivery workflow found in inspected implementation | NOT IMPLEMENTED |
| Payments/refunds | Basic COD-related logic exists; full payment/collection/refund model absent | PARTIAL |
| Automated test coverage | Five API test files are present; no test execution performed | UNVERIFIED |

## 4. Critical findings

### MFC-AUD-001 — Customer accounts and order ownership are absent

**Severity:** CRITICAL  
**Evidence:**
- `api/db/schema.sql`: `users` is a staff identity table with roles `owner` and `manager`.
- `orders` stores `customer_name` and `customer_phone`, but has no `customer_id` foreign key.
- `api/server.mjs`: `POST /orders` accepts customer name and phone from the request body and does not require customer authentication.
- `web/src/features/checkout/CheckoutClient.tsx`: checkout collects name and phone directly.

**Impact:** The approved mandatory customer account model and durable customer order history cannot be implemented safely with the current data model.

**Required correction:**
- Introduce a customer identity domain separate from staff users.
- Implement customer registration, login, account recovery and session lifecycle in the MFC backend.
- Resolve customer identity from the authenticated server-side session.
- Add a non-null customer foreign key to orders after a safe data migration strategy is approved.
- Add paginated customer order history with server-side ownership checks.
- Do not use phone-number equality as proof of historical order ownership.

### MFC-AUD-002 — Existing order lifecycle conflicts with approved workflow

**Severity:** CRITICAL  
**Evidence:**
- `api/db/schema.sql` constrains status to `ORDER_PLACED`, `CONFIRMED`, `PREPARING`, `READY_FOR_PICKUP`, `OUT_FOR_DELIVERY`, `DELIVERED`, `CANCELLED`.
- `api/db/repository.mjs` implements transitions beginning with `ORDER_PLACED → CONFIRMED`.
- Approved V1 requires submission followed by explicit branch-staff acceptance or rejection, then preparation and readiness.

**Impact:** The current model does not represent SUBMITTED, ACCEPTED or REJECTED as distinct operational states. It cannot reliably distinguish staff acceptance from the existing confirmation state or automatically enter accepted orders into the branch kitchen queue.

**Required correction:**
- Define one canonical order state machine for all fulfilment modes.
- Map old states to new states through an explicit migration plan; do not blindly rename values.
- Enforce expected-state transitions transactionally.
- Persist actor, branch, timestamp and reason in append-only order events.
- Keep fulfilment completion and dine-in table-session closure separate.

### MFC-AUD-003 — Dine-in is not represented in the current commerce model

**Severity:** CRITICAL  
**Evidence:**
- `orders.fulfillment` only permits `pickup` and `delivery`.
- `POST /orders/quote` and `POST /orders` normalize requests to pickup or delivery.
- No dine-in service-point, QR credential or table-session tables were found in `api/db/schema.sql`.

**Impact:** Both table QR and staff-assisted dine-in ordering, shared table sessions and dine-in handover cannot be implemented by configuration alone.

**Required correction:**
- Add explicit dine-in fulfilment context and service-point/table identity.
- Implement revocable opaque QR credentials.
- Enforce one active session per table under concurrent order placement.
- Route QR and staff-assisted ordering through the same quote and order service.
- Keep public QR resolution separate from authorization to read existing orders.

### MFC-AUD-004 — No Rider App or delivery assignment domain exists

**Severity:** CRITICAL  
**Evidence:** The audited repository tree has no rider-related source paths. The schema has no rider identity, availability or delivery assignment tables.

**Impact:** The approved own-rider delivery model, online/offline availability, manual staff assignment and rider delivery progress are not implemented.

**Required correction:**
- Add a separate Rider App.
- Add rider identity and branch authorization.
- Add online/offline availability and auditable delivery assignments.
- Permit manual assignment by authorized branch staff only.
- Enforce ready-order eligibility and prevent assignment to offline riders.
- Define acceptance, decline, reassignment and failed-delivery rules before enabling production dispatch.

### MFC-AUD-005 — Branch eligibility is inferred and can be bypassed

**Severity:** CRITICAL  
**Evidence:**
- `api/lib/fulfillmentRouter.mjs` derives dine-in eligibility from the free-text `floors` field.
- The same function hardcodes delivery and pickup capabilities to true.
- The router computes branch live status but does not use it to exclude closed branches from the candidate list.
- `POST /orders/quote` and `POST /orders` accept an explicit `branchId` and validate that it exists, rather than applying the same full eligibility/serviceability rules to that explicit branch.

**Impact:** A branch can be treated as eligible without an explicit capability record, and explicit branch selection can bypass routing eligibility checks.

**Required correction:**
- Persist explicit mode capabilities and operational state for each branch.
- Use one shared server-side eligibility function for both automatic routing and explicit branch contexts.
- Reject inactive, closed, paused, capacity-exhausted and mode-ineligible branches.
- Persist the selected branch and auditable routing reason.
- Fail closed when serviceability cannot be proven.

### MFC-AUD-006 — Branch-specific price overrides are missing

**Severity:** HIGH  
**Evidence:** `api/db/schema.sql` contains `menu_items.rate` and `menu_item_variants.override_rate`, but no branch-price override relation was found.

**Impact:** The approved global base price plus optional branch override rule is not represented in the inspected schema or checkout pricing path.

**Required correction:**
- Design branch-level price overrides with effective availability and deterministic precedence.
- Quote and order creation must resolve prices for the assigned branch.
- Snapshot accepted unit prices and option prices in order lines.
- Preserve existing prices and orders through migration; do not rewrite historical order amounts.

### MFC-AUD-007 — Staff role model does not match V1

**Severity:** HIGH  
**Evidence:**
- `users.role` only permits `owner` and `manager`.
- Staff scope is represented by a single nullable `branch_id`.
- Approved V1 requires Branch Manager, Order & Handover Staff and Kitchen Staff with branch-scoped permissions.

**Impact:** The current authorization model cannot express the approved operational separation, including kitchen-only transitions and handover permissions.

**Required correction:**
- Design explicit staff role assignments and branch scopes.
- Enforce permissions in the backend for each read and mutation.
- Do not treat UI visibility or a selected dashboard branch as authorization.
- Audit role changes, overrides and order actions.
- Define how the platform owner/security administrator differs from branch operational roles.

## 5. Security and reliability findings

### MFC-AUD-008 — Login rate limiting is process-local

**Severity:** HIGH  
**Evidence:** `api/server.mjs` uses an in-memory `Map` for login attempt counting.

**Impact:** Limits reset on restart and are not shared across API instances. This is not a reliable production abuse control.

**Required correction:** Use a shared atomic limiter backed by the selected managed Redis service or a PostgreSQL-backed limiter. Add bounded cleanup and account-level protections without enabling account enumeration.

### MFC-AUD-009 — Credential storage increases XSS exposure

**Severity:** HIGH  
**Evidence:** `admin/src/lib/api.ts` stores the staff bearer token in `sessionStorage` or `localStorage`, and sends it through the Authorization header. The API also issues an HttpOnly cookie.

**Impact:** Browser storage tokens are readable by JavaScript and can be exfiltrated by successful script injection.

**Required correction:** Standardize on a server-managed HttpOnly session cookie where the deployment topology permits it. Add CSRF protection and strict origin validation. Avoid returning long-lived bearer credentials to browser JavaScript.

### MFC-AUD-010 — Credentialed CORS can reflect arbitrary origins

**Severity:** HIGH  
**Evidence:** `api/server.mjs` defaults `CORS_ORIGIN` to `*`; when configured this way, `getAllowedOrigin` reflects the request Origin while `corsHeaders` also sets `Access-Control-Allow-Credentials: true`.

**Impact:** Arbitrary origins may be granted credentialed cross-origin access depending on browser cookie policy and request path.

**Required correction:** Require an explicit production origin allowlist; never reflect arbitrary origins when credentials are enabled. Reject unapproved origins and test credentialed cross-origin requests.

### MFC-AUD-011 — PostgreSQL TLS verification is disabled by default for remote DBs

**Severity:** HIGH  
**Evidence:** `api/db/client.mjs` uses `{ rejectUnauthorized: false }` for non-local connections when `DATABASE_SSL_CA` is absent.

**Impact:** Server certificate verification is disabled, weakening protection against database connection interception.

**Required correction:** Require certificate verification for production database connections. Configure the trusted CA according to the managed PostgreSQL provider's current connection guidance. Fail startup when secure TLS cannot be established.

### MFC-AUD-012 — Order idempotency is not fully bound to customer identity

**Severity:** HIGH  
**Evidence:**
- Order idempotency key is globally unique.
- Fingerprint includes customer name and phone but no authenticated customer identity.
- The pre-insert replay lookup and the insert are separate operations; the unique constraint handles a race, but current replay logic is not customer-scoped.

**Impact:** The current implementation is not aligned with authenticated customer-scoped idempotency and may disclose a replayed order response to a caller who reuses a known key.

**Required correction:** Scope idempotency records to authenticated customer and operation. Enforce uniqueness in PostgreSQL. Compare canonical payload fingerprints and verify owner identity before returning a replay. Keep race handling inside a deterministic transaction or unique-conflict recovery path.

### MFC-AUD-013 — Order tracking has a public redacted response

**Severity:** MEDIUM  
**Evidence:** `GET /orders/:id` returns a redacted public order response when neither the order access token nor an authorized staff session is supplied.

**Impact:** Customer PII is removed, but order existence and non-PII operational details may still be exposed to anyone with an order reference. This does not satisfy the new account-first customer experience as the primary order-history mechanism.

**Required correction:** Make authenticated customer ownership the normal order read path. Keep any public tracking link as a separately approved, high-entropy, scoped and expiring capability with rate limiting and a minimal response.

### MFC-AUD-014 — Order creation and notification consistency is incomplete

**Severity:** HIGH  
**Evidence:** Order, line snapshots and status events are inserted in one database transaction, which is a useful foundation. No transactional outbox or notification delivery record was found in the inspected repository.

**Impact:** Notifications cannot yet be reliably coupled to committed order events. A future direct send from the request handler could be lost or duplicated across failures.

**Required correction:** Add an outbox record in the same transaction as each meaningful order transition. Process asynchronously with retry, deduplication, delivery receipts and dead-letter visibility. PostgreSQL remains authoritative.

### MFC-AUD-015 — Error responses expose internal exception messages

**Severity:** MEDIUM  
**Evidence:** The top-level API catch handler sends `err.message` in HTTP 500 responses.

**Impact:** Database and implementation details may leak to clients.

**Required correction:** Return stable, safe error codes and correlation IDs. Keep full exception details in redacted server logs.

## 6. Database design gaps

The current schema is a useful legacy foundation but does not represent the approved V1 domain. Before migration work, design and review these domain areas:

- Customer identity and backend-managed authentication sessions.
- Customer-owned orders and customer order history.
- Three fulfilment modes, including dine-in context.
- Dine-in service points, revocable QR credentials and active table sessions.
- Explicit branch capabilities, operational status and hours.
- Global base prices and branch-specific overrides.
- Order state transitions and immutable order event history.
- Branch-scoped staff role assignments and permissions.
- Kitchen queue visibility based on accepted orders.
- Rider identities, availability and delivery assignments.
- Payment records, collection status and refunds after policy approval.
- Transactional notification outbox and delivery attempts.
- Customer-scoped idempotency.

The existing schema enables RLS on tables, but the API connects through a privileged server database role. RLS alone does not provide application authorization for those API queries. Backend authorization and least-privilege database access remain mandatory.

Do not run destructive schema changes or reset production data as part of this audit.

## 7. Existing strengths worth preserving

- Standalone Node.js API and PostgreSQL persistence boundary.
- Parameterized SQL in inspected repository operations.
- Staff session tokens are hashed before persistence.
- Password verification uses constant-time comparison after scrypt derivation.
- Order, line and initial event insertion is transactional.
- Order status mutation uses row locking and a transition allowlist.
- Order idempotency has a unique database constraint and payload fingerprint foundation.
- Staff branch-scope helper is present.
- Existing tests cover branch scope, order transitions, fingerprint stability, order ID generation, routing and security helpers.
- Production API startup exits when `DATABASE_URL` is missing.

These are foundations, not proof of production readiness.

## 8. Test and verification status

The repository currently contains five API test files:
- `api/tests/analytics.test.mjs`
- `api/tests/cache.test.mjs`
- `api/tests/cartGrouping.test.mjs`
- `api/tests/fulfillmentRouter.test.mjs`
- `api/tests/security.test.mjs`

The API package defines syntax-check and Node test-runner scripts. Test results were not executed or independently verified during this static audit.

Missing or unverified test coverage includes:
- Customer registration/login/session revocation and recovery.
- Customer order ownership and cross-customer access denial.
- Duplicate order submission under concurrent requests.
- Concurrent accept/reject and kitchen status transitions.
- Branch eligibility with explicit branch IDs and closed branches.
- Dine-in QR revocation and concurrent table-session creation.
- Branch price override precedence and immutable order snapshots.
- Rider availability and atomic assignment.
- Outbox retry, duplicate delivery and provider failure.
- CORS, CSRF, cookie and database TLS production configuration.
- Migration upgrade and rollback against a representative database snapshot.

## 9. Recommended implementation sequence

### Phase 0 — Resolve product policies and architecture gates
- Confirm authentication identifier and verification/recovery channels.
- Confirm payment handling for dine-in, pickup and delivery.
- Resolve cancellation, refund and delivery exception rules.
- Confirm branch operating data and delivery serviceability policy.
- Finalize the target customer, order, staff and rider identity model.

### Phase 1 — Database and identity foundation
- Design forward-only migrations and data preservation strategy.
- Implement customer identity and MFC-managed authentication.
- Add authenticated customer order ownership and order history.
- Replace public guest checkout with authenticated checkout.
- Add role/permission model without breaking existing staff access.
- Harden cookies, CORS, CSRF, TLS and distributed rate limiting.

### Phase 2 — Commerce and order consistency
- Implement explicit branch capabilities and eligibility.
- Remove explicit-branch eligibility bypass.
- Add branch pricing overrides.
- Implement dine-in service points and shared table sessions.
- Migrate to the approved order state machine.
- Implement transactional order events and customer-scoped idempotency.

### Phase 3 — Operations
- Implement branch kitchen queue and acceptance workflow.
- Implement rider identity, availability and manual delivery assignment.
- Implement handover and delivery exception handling.
- Add notification outbox and provider adapter after channel approval.

### Phase 4 — Verification and release
- Run migrations against a sanitized production-like database snapshot.
- Run unit, integration, concurrency, authorization and migration tests.
- Run storefront, Admin Dashboard and Rider App production builds.
- Perform security review and deployment configuration review.
- Verify branch-level operational workflows end-to-end.
- Release only after all P0 acceptance criteria pass.

## 10. Release gates

MFC V1 must not be considered implementation-ready until:
1. Customer account authentication is implemented and required for order placement.
2. Every order has a database-enforced customer relationship.
3. Customer order history is ownership-protected.
4. All three fulfilment modes are represented end-to-end.
5. Branch eligibility is explicit and cannot be bypassed.
6. Order state machine matches staff acceptance and kitchen workflow.
7. Staff permissions match the three approved role groups.
8. Rider assignment and delivery progress are implemented.
9. Payment, cancellation and delivery policies are resolved or safely disabled.
10. Security and concurrency tests pass.
11. Migration safety and rollback/recovery strategy are reviewed.
12. Runtime, test and deployment checks are recorded with evidence.

## 11. Final assessment

**Decision: NO-GO for broad feature implementation; GO for architecture and migration planning.**

The current repository should be treated as a legacy implementation baseline, not as an implementation of the approved MFC V1 scope. Preserve useful code, but do not force the new product model into the existing schema without a reviewed migration and compatibility plan.
