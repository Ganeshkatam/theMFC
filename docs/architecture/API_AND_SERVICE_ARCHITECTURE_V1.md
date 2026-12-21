# MFC V1 — API and Service Architecture Specification

**Status:** Proposed implementation contract derived from the approved V1 product scope and target database architecture.  
**Target branch:** `docs/restaurant-v1-product-spec`  
**Scope:** Customer Website, Admin Dashboard and Rider App over one backend and one PostgreSQL database.  
**Implementation status:** Specification only. No application code, SQL migration or production data is changed by this document.

## 1. Architecture decision

MFC V1 uses a **modular monolith**: one deployable backend with explicit domain modules, one PostgreSQL source of truth and three independent client applications.

Do not introduce microservices, message brokers or distributed transactions for V1. Domain modules communicate through typed application-service interfaces. Cross-domain writes that must be atomic execute in one PostgreSQL transaction.

### 1.1 Logical topology

```text
Customer Website ─┐
Admin Dashboard ──┼── HTTPS / JSON ── MFC API ── Domain modules
Rider App ────────┘                         │
                                           ├── PostgreSQL
                                           ├── Notification provider adapter
                                           └── Shared rate-limit store (provider TBD)
```

- PostgreSQL is authoritative for identity records, catalogue, prices, branch configuration, orders, kitchen work, rider assignments, audit events and notification outbox.
- The API owns authentication, authorization, validation, orchestration and business rules.
- Clients never connect directly to privileged database credentials.
- Supabase is managed PostgreSQL infrastructure only; it is not the MFC authentication or business-logic layer.
- Notification delivery is asynchronous from a transactional outbox. Provider and channels remain configurable and are not selected by this specification.

## 2. Service boundaries

These are **logical modules**, not independently deployed services.

| Module | Owns | Must not own |
|---|---|---|
| Identity & Access | Customer/staff/rider authentication, sessions, credential lifecycle, role grants and authorization context | Orders or fulfilment decisions |
| Branch & Fulfilment | Branch status, hours, capabilities, serviceability and internal branch selection | Customer identity or order lifecycle |
| Catalogue & Pricing | Categories, menu items, options, publication, branch availability and price resolution | Order mutation |
| Cart & Quote | Input normalization, option validation, branch-aware quote calculation and quote expiry/versioning | Durable order state |
| Orders | Order submission, ownership, immutable snapshots, idempotency and canonical order state machine | Kitchen queue presentation or rider availability |
| Dine-in | QR resolution, service-point validation and shared table sessions | Customer authentication or order state machine |
| Kitchen | Branch queue projection and accepted → preparing → ready transitions | Order acceptance/rejection or customer handover |
| Delivery | Rider availability, manual assignment, assignment history and delivery progress | Order acceptance or kitchen preparation |
| Handover | Dine-in/pickup handover confirmation and delivery completion evidence | Price calculation |
| Notifications | Outbox processing, attempts, deduplication and provider adapters | Authoritative order state |
| Audit & Observability | Security/operational audit records, correlation and safe telemetry | Domain authorization decisions |

### 2.1 Transaction ownership

- **Submit order:** Orders orchestrates quote revalidation, branch assignment, order and line snapshots, initial status event, optional table-session link and outbox event in one transaction.
- **Accept order:** Orders performs the guarded state transition and creates the kitchen-visible work record in the same transaction.
- **Kitchen transition:** Kitchen validates branch and role, then updates the order state and appends the corresponding event atomically.
- **Assign rider:** Delivery locks/validates the ready order and eligible rider, creates the assignment and audit events atomically.
- **Complete handover:** Handover records the correct mode-specific completion evidence and requests the corresponding order completion transition.
- Never perform provider network calls while holding a database transaction open.

## 3. API conventions

### 3.1 Base path and representation

- Base path: `/api/v1`.
- Transport: HTTPS only; JSON request and response bodies.
- Resource identifiers: opaque UUIDs or equally non-enumerable identifiers; never expose sequential database keys.
- Timestamps: RFC 3339 UTC.
- Money: integer minor units plus ISO 4217 currency code. Do not use binary floating-point amounts.
- Pagination: cursor-based for order, queue, event and audit collections.
- Unknown request fields: reject on mutation endpoints unless a documented compatibility rule explicitly permits them.
- Maximum body size, page size, request timeout and rate limits must be centrally configured and documented before implementation.

### 3.2 Success envelope

```json
{
  "data": {},
  "meta": {
    "requestId": "opaque-correlation-id"
  }
}
```

List responses include a cursor in `meta`:

```json
{
  "data": [],
  "meta": {
    "requestId": "opaque-correlation-id",
    "nextCursor": null
  }
}
```

### 3.3 Error envelope

```json
{
  "error": {
    "code": "ORDER_STATE_CONFLICT",
    "message": "The order can no longer be changed in this way.",
    "requestId": "opaque-correlation-id",
    "details": []
  }
}
```

- `code` is stable and machine-readable.
- `message` is safe for client display; never return SQL, stack traces, provider responses or raw exception messages.
- `details` contains field-level validation errors only when safe.
- Use 400 for malformed input, 401 for missing/invalid authentication, 403 for denied permission, 404 for absent or non-disclosable resources, 409 for state/idempotency conflicts, 422 for semantically invalid requests, 429 for rate limits, and 5xx for server/provider failures.
- Include `Retry-After` for applicable 429 and temporary 503 responses.

## 4. Authentication and authorization

### 4.1 Session model

MFC backend manages separate customer, staff and rider identities and session scopes. A client must not choose its own identity or role.

- Browser applications: secure, HttpOnly, SameSite cookies; CSRF protection on state-changing requests; strict origin allowlist.
- Native Rider App: use a revocable device/session credential stored in platform-secure storage. Exact mobile credential mechanism is an implementation decision, but long-lived secrets must not be embedded in the app.
- Store only a cryptographic hash of opaque session tokens in PostgreSQL.
- Rotate session identifiers after authentication and privilege changes; support logout, revocation, expiry and suspicious-session invalidation.
- Apply shared, atomic rate limiting to login, recovery, QR resolution, quote and order submission paths.
- Password recovery and customer verification channels are unresolved product decisions; do not invent them in the UI or API.

### 4.2 Authorization rules

Authorization is evaluated by the backend on every protected request.

| Actor | Scope |
|---|---|
| Customer | Own profile, own addresses if enabled, own carts/quotes and own orders |
| Branch Manager | Explicitly assigned branch operations, order review, permitted staff management and audited overrides |
| Order & Handover Staff | Explicitly assigned branch; staff-assisted order creation and permitted handover; review only when explicitly granted |
| Kitchen Staff | Explicitly assigned branch; accepted kitchen queue and PREPARING/READY transitions |
| Rider | Own rider identity, own availability and current/previously assigned deliveries |
| Platform security administrator | Identity and security administration outside branch operational roles; detailed policy must be separately defined |

Branch scope is derived from persisted grants, never from a client-supplied branch ID or selected dashboard tab. A branch ID in a route is a resource selector, not proof of permission. Return 404 where revealing resource existence would disclose another branch's data.

## 5. Endpoint catalogue

The endpoint list is the V1 logical contract. Exact payload schemas and unresolved policy fields must be finalized before implementation; this specification does not authorize guessed business rules.

### 5.1 Customer identity

| Method & path | Purpose | Access |
|---|---|---|
| POST `/auth/customer/register` | Create customer identity and initiate the approved verification flow | Public, rate-limited |
| POST `/auth/customer/login` | Authenticate customer and create session | Public, rate-limited |
| POST `/auth/customer/logout` | Revoke current customer session | Customer |
| GET `/auth/customer/session` | Return minimal authenticated customer context | Customer |
| POST `/auth/customer/recovery` | Start approved account recovery | Public, rate-limited |
| POST `/auth/customer/recovery/complete` | Complete verified recovery | Recovery capability |
| GET `/customers/me` | Read own profile | Customer |
| PATCH `/customers/me` | Update permitted profile fields | Customer |

Verification identifier, verification channel, recovery channel and credential policy remain OPEN.

### 5.2 Staff and rider identity

| Method & path | Purpose | Access |
|---|---|---|
| POST `/auth/staff/login` | Staff authentication | Public, rate-limited |
| POST `/auth/staff/logout` | Revoke staff session | Staff |
| GET `/auth/staff/session` | Return roles and authorized branch scopes | Staff |
| POST `/auth/rider/login` | Rider authentication | Public, rate-limited |
| POST `/auth/rider/logout` | Revoke rider session | Rider |
| GET `/auth/rider/session` | Return rider identity and assignment scope | Rider |

Staff provisioning and role grants are restricted to authorized administrators/Branch Managers under the approved permission model. Rider provisioning is restricted to authorized staff. Self-registration for staff or riders is not part of V1.

### 5.3 Public branch, catalogue and fulfilment discovery

| Method & path | Purpose | Access |
|---|---|---|
| GET `/branches/eligible` | Return branches eligible for a specified fulfilment context, without exposing internal routing rules | Public, bounded |
| GET `/branches/:branchId/public` | Read verified public branch details | Public |
| GET `/catalogue` | Read published catalogue and effective customer-visible prices for a valid context | Public |
| GET `/catalogue/categories` | Read published categories | Public |
| GET `/catalogue/items/:itemId` | Read one published item and valid options | Public |
| POST `/fulfilment/validate` | Validate mode-specific context and serviceability | Public, rate-limited |
| POST `/quotes` | Create server-authoritative quote for cart and fulfilment context | Customer |

Public catalogue responses must not expose unpublished items, internal staff notes, hidden branch configuration or cost data. Quote results must identify the selected branch, currency, item/option amounts, applicable charges and expiry/version. If any required charge or policy is unresolved, the API must refuse to produce a final payable total rather than invent a value.

### 5.4 Dine-in context and table sessions

| Method & path | Purpose | Access |
|---|---|---|
| POST `/dine-in/qr/resolve` | Resolve opaque QR credential to active branch/table context | Public, rate-limited |
| GET `/dine-in/context` | Validate the current dine-in context before quote/submit | Customer |
| POST `/staff/dine-in/table-sessions` | Open or retrieve the one active session for a table | Authorized branch staff |
| GET `/staff/dine-in/table-sessions/:sessionId` | Read session and linked orders | Authorized branch staff |
| POST `/staff/dine-in/table-sessions/:sessionId/close` | Close active table session | Explicitly authorized branch staff |
| POST `/staff/dine-in/qr-credentials` | Issue or rotate table QR credential | Explicitly authorized branch staff |
| POST `/staff/dine-in/qr-credentials/:credentialId/revoke` | Revoke credential | Explicitly authorized branch staff |

QR resolution returns context only. It must never return table session history, order IDs, customer identity or PII. Database constraints must enforce one active session per table under concurrency. Session-close rules and settlement behavior remain subject to the dine-in policy decision.

### 5.5 Customer orders

| Method & path | Purpose | Access |
|---|---|---|
| POST `/orders` | Submit a quoted order using customer-owned cart payload and idempotency key | Customer |
| GET `/orders` | Cursor-paginated own order history | Customer |
| GET `/orders/:orderId` | Read own order and safe status timeline | Owning customer |
| POST `/orders/:orderId/cancel-request` | Request cancellation, only if the approved policy supports it | Customer; policy-gated |

Order submission must revalidate all quote inputs and authoritative prices, availability, branch eligibility and mode context inside the order transaction. The server derives customer identity from the authenticated session. A client-supplied `customerId`, total, unit price, branch assignment or order status is rejected/ignored according to strict schema validation; it must never be trusted.

Every submission requires an `Idempotency-Key`. The key is scoped to customer + operation. Persist a canonical request fingerprint and result reference. Same key and same canonical payload returns the original outcome to the same customer; same key with a different payload returns 409. Concurrent duplicate requests must resolve deterministically through a database uniqueness constraint and transaction-safe replay path.

### 5.6 Staff order operations

| Method & path | Purpose | Access |
|---|---|---|
| GET `/staff/orders` | List branch-scoped orders with status/mode filters | Authorized branch staff |
| GET `/staff/orders/:orderId` | Read operational order details | Authorized branch staff |
| POST `/staff/orders/:orderId/accept` | Accept SUBMITTED order | Branch Manager or explicitly permitted reviewer |
| POST `/staff/orders/:orderId/reject` | Reject SUBMITTED order with required reason | Branch Manager or explicitly permitted reviewer |
| POST `/staff/orders/assisted` | Create staff-assisted order for authorized branch/customer context | Order & Handover Staff with permission |
| POST `/staff/orders/:orderId/handover` | Confirm permitted dine-in/pickup handover | Order & Handover Staff with permission |

Accept/reject operations require an expected current state and concurrency-safe transaction. Duplicate acceptance of an already accepted order may return the current representation only when the request is an exact safe replay; it must not create duplicate kitchen work or duplicate events. Rejection reason taxonomy is an open policy input.

### 5.7 Kitchen operations

| Method & path | Purpose | Access |
|---|---|---|
| GET `/staff/kitchen/queue` | Read actionable accepted orders for the caller's branch | Kitchen Staff and authorized branch staff |
| POST `/staff/kitchen/orders/:orderId/preparing` | Transition ACCEPTED → PREPARING | Kitchen Staff |
| POST `/staff/kitchen/orders/:orderId/ready` | Transition PREPARING → READY | Kitchen Staff |

There is one logical queue per branch. Acceptance makes an order visible automatically in that branch's queue in the same transaction as the state change. No claim/acknowledgement state exists in V1. Queue sorting, display/print medium and priority policy remain OPEN; the API must not imply a promised preparation time.

### 5.8 Rider and delivery operations

| Method & path | Purpose | Access |
|---|---|---|
| PUT `/rider/me/availability` | Set Online or Offline | Rider |
| GET `/rider/me/assignments` | Read current and historical assignments allowed to rider | Rider |
| GET `/rider/assignments/:assignmentId` | Read own assignment details | Assigned rider |
| POST `/rider/assignments/:assignmentId/accepted` | Accept assignment if rider acceptance is approved | Policy-gated rider |
| POST `/rider/assignments/:assignmentId/declined` | Decline assignment if decline is approved | Policy-gated rider |
| POST `/rider/assignments/:assignmentId/status` | Record permitted delivery progress | Assigned rider |
| GET `/staff/delivery/eligible-riders` | List online, branch-eligible riders | Authorized branch staff |
| POST `/staff/delivery/assignments` | Manually assign a READY delivery order to an eligible rider | Authorized branch staff |
| POST `/staff/delivery/assignments/:assignmentId/reassign` | Reassign under approved exception rules | Explicitly authorized branch staff |

Only READY delivery orders can be assigned. The assignment transaction must verify order branch, fulfilment mode, current state, rider branch eligibility, rider Online status and absence of a conflicting active assignment. Offline status prevents new assignment; it does not erase or silently cancel existing work. Rider accept/decline, reassignment and delivery exception semantics remain OPEN and must be policy-gated until decided.

### 5.9 Branch and catalogue administration

| Method & path | Purpose | Access |
|---|---|---|
| GET `/staff/branches` | Read authorized branch configuration | Authorized staff |
| PATCH `/staff/branches/:branchId` | Update allowed branch operational settings | Branch Manager with permission |
| GET `/staff/catalogue/items` | List catalogue administration records | Authorized staff |
| POST `/staff/catalogue/items` | Create menu item | Explicit catalogue permission |
| PATCH `/staff/catalogue/items/:itemId` | Update menu item | Explicit catalogue permission |
| POST `/staff/catalogue/items/:itemId/publish` | Publish item after validation | Explicit catalogue permission |
| PUT `/staff/catalogue/items/:itemId/branch-prices/:branchId` | Set/clear branch price override | Explicit pricing permission |
| PUT `/staff/catalogue/items/:itemId/branch-availability/:branchId` | Set branch availability | Explicit catalogue permission |

The final permission grants for catalogue/pricing administration must be defined in the staff permission matrix. A branch selector in the dashboard never expands the caller's authorized scope.

### 5.10 Audit and operational support

| Method & path | Purpose | Access |
|---|---|---|
| GET `/staff/audit-events` | Read filtered, branch-scoped audit events | Explicit audit permission |
| GET `/staff/notifications/outbox` | Inspect notification delivery state | Platform/operations permission |
| POST `/staff/notifications/outbox/:eventId/retry` | Retry a failed notification within bounded policy | Platform/operations permission |
| GET `/health/live` | Process liveness only | Infrastructure |
| GET `/health/ready` | Dependency readiness without secrets/details | Infrastructure |

Health endpoints expose no environment variables, credentials, connection strings, raw dependency errors or internal topology.

## 6. Canonical resource contracts

### 6.1 Quote request (illustrative shape)

```json
{
  "fulfilment": {
    "mode": "delivery",
    "deliveryLocation": {
      "addressReference": "customer-address-id"
    }
  },
  "items": [
    {
      "menuItemId": "opaque-item-id",
      "variantId": "opaque-variant-id",
      "quantity": 2,
      "options": []
    }
  ]
}
```

This is a shape illustration, not a final delivery-address contract. Saved-address support and required location evidence remain open.

### 6.2 Quote response (illustrative shape)

```json
{
  "data": {
    "quoteId": "opaque-quote-id",
    "expiresAt": "RFC3339-UTC",
    "branch": {
      "id": "opaque-branch-id",
      "name": "Verified branch name"
    },
    "currency": "INR",
    "lines": [],
    "subtotalMinor": 0,
    "charges": [],
    "totalMinor": 0,
    "pricingVersion": "opaque-version"
  },
  "meta": {
    "requestId": "opaque-correlation-id"
  }
}
```

The example's numeric values are structural placeholders, not MFC prices. A production response must contain verified amounts only.

### 6.3 Order submission request (illustrative shape)

```json
{
  "quoteId": "opaque-quote-id",
  "fulfilmentContext": {},
  "customerNote": null
}
```

The customer identity is derived from the session. The API must not accept client-authored line prices, total, assigned branch or status.

### 6.4 Order response (illustrative shape)

```json
{
  "data": {
    "id": "opaque-order-id",
    "reference": "non-sequential-public-reference",
    "status": "SUBMITTED",
    "fulfilmentMode": "delivery",
    "branch": {
      "id": "opaque-branch-id",
      "name": "Verified branch name"
    },
    "amount": {
      "currency": "INR",
      "totalMinor": 0
    },
    "createdAt": "RFC3339-UTC"
  },
  "meta": {
    "requestId": "opaque-correlation-id"
  }
}
```

Do not include internal assignment rationale, staff notes, rider personal details or other customers' information in customer responses.

## 7. Canonical order and delivery state models

### 7.1 Order state

```text
SUBMITTED ──accept──> ACCEPTED ──start──> PREPARING ──ready──> READY
    │                    │                    │                 │
    └──reject──> REJECTED└──cancel*───────────┴──cancel*────────┘
                                                              │
                                                     complete──> COMPLETED
```

`CANCELLED` is an exception outcome subject to the approved cancellation policy. The exact allowed cancellation transitions and actor permissions remain OPEN. Rejection is only valid before acceptance. Dine-in table-session closure is a separate lifecycle and must not be inferred from order completion.

### 7.2 Delivery state

Delivery progress is separate from order preparation state. Proposed states include `UNASSIGNED`, `ASSIGNED`, `IN_TRANSIT`, `DELIVERED` and policy-defined exception states. Final transitions, evidence requirements and actor permissions require the delivery exception policy decision. Do not overload order status with rider availability or assignment state.

### 7.3 Concurrency control

Every transition:
1. Loads the target order/assignment under a row lock or equivalent serializable guard.
2. Verifies branch, actor permission, expected current state and transition rule.
3. Writes the state mutation and append-only event in one transaction.
4. Writes a uniquely keyed outbox event in the same transaction where notification is required.
5. Returns the committed resource representation.

Use database constraints for invariants that must hold across API instances, including one active table session per table and one active rider assignment where policy requires it. Process-local mutexes are not correctness controls.

## 8. Security requirements

- Validate every path, query, header and body with strict schemas and bounded lengths.
- Enforce authentication and authorization in service/application boundaries, not only route middleware or UI controls.
- Use parameterized SQL and least-privilege database credentials.
- Keep production PostgreSQL TLS certificate verification enabled; fail closed if secure connection cannot be established.
- Require explicit CORS origin allowlists. Never reflect arbitrary origins with credentials.
- Protect cookie-authenticated mutations against CSRF; validate Origin/Referer as defense in depth.
- Apply content security policy and output encoding; do not store bearer tokens in browser localStorage/sessionStorage.
- Hash session tokens and password material using a reviewed password-hashing policy; never log credentials, reset tokens, cookies or full payment/address secrets.
- Make customer order reads ownership-scoped in SQL/service queries; never rely on order reference secrecy alone.
- Treat QR tokens as scoped context capabilities only; store hashes, support revocation and rate-limit resolution.
- Bind idempotency keys to customer and operation; compare canonical payload fingerprints.
- Add audit events for acceptance/rejection, kitchen transitions, manual rider assignment/reassignment, staff grants, overrides and table-session closure.
- Return safe error codes and correlation IDs; redact PII from logs and metrics.
- RLS is defense in depth, not a substitute for backend authorization when the API uses a privileged DB role.

## 9. Reliability and operational requirements

- Use bounded database transactions and explicit statement/lock timeouts.
- Use transactional outbox for externally delivered notifications; delivery workers use at-least-once processing with idempotent provider keys where supported.
- Retry only transient failures, with bounded exponential backoff and jitter; do not retry validation, authorization or state conflicts.
- Use unique constraints and deterministic conflict recovery for duplicate submissions and event processing.
- Keep provider calls outside order/assignment transactions.
- Use cursor pagination and indexes aligned with branch + state + creation-time query paths.
- Add structured logs with request ID, actor class, safe actor ID, branch ID and operation; avoid sensitive payload logging.
- Expose readiness failure when PostgreSQL is unavailable; do not silently fall back to local files or in-memory persistence.
- Define backup, restore and migration rollback/recovery procedures before production cutover.

## 10. Client integration rules

### Customer Website
- Uses only customer endpoints and public catalogue/quote endpoints.
- Displays server-returned branch, price, quote expiry and order state.
- Refreshes/requotes when quote expires or menu/pricing version changes.
- Shows only the authenticated customer's order history.
- Does not implement authoritative pricing, branch routing or order transitions in browser code.

### Admin Dashboard
- Uses staff endpoints only.
- Loads role and branch scopes from the authenticated session.
- Hides unavailable actions for usability, but relies on API enforcement for security.
- Requires explicit confirmation and reason for reject, override, reassignment and session closure where policy requires.
- Never treats a selected branch as an authorization grant.

### Rider App
- Uses rider endpoints only.
- Online/Offline affects eligibility for new assignments; existing assignments remain visible.
- Displays only assignments belonging to the authenticated rider.
- Reports delivery progress through explicit state transitions; client-side status edits are not authoritative.

## 11. Implementation package structure

Suggested structure for the existing Node.js backend; adapt to current repository conventions after code inspection rather than duplicating the server:

```text
api/
  src/
    app/
      http/
        routes/
        middleware/
        schemas/
        presenters/
      modules/
        identity/
        branches/
        catalogue/
        pricing/
        quotes/
        orders/
        dine-in/
        kitchen/
        delivery/
        handover/
        notifications/
        audit/
      shared/
        db/
        auth/
        errors/
        idempotency/
        observability/
        validation/
    workers/
      notification-outbox/
    server/
  tests/
    unit/
    integration/
    contract/
    concurrency/
```

Each module exposes application commands/queries and owns its invariants. Route handlers perform transport mapping only. SQL repositories are internal to modules. Avoid circular imports and cross-module table writes that bypass the owning module's service contract.

## 12. Verification and acceptance gates

Before an endpoint is considered complete:

1. Contract tests validate method, path, schema, status code and error envelope.
2. Unit tests cover valid transitions, invalid transitions and boundary values.
3. Integration tests use PostgreSQL and verify transaction rollback and database constraints.
4. Authorization tests prove cross-customer and cross-branch access is denied.
5. Concurrency tests cover duplicate submit, accept/reject races, kitchen transition races, table-session creation and rider assignment races.
6. Security tests cover session revocation, CSRF, CORS, rate limiting, QR revocation, idempotency replay isolation and safe error handling.
7. Client integration tests prove all three apps consume the same canonical order state and do not duplicate business rules.
8. Migration tests run against a sanitized representative legacy snapshot; historical orders are not claimed by customers using name/phone matching.
9. Observability tests confirm correlation IDs and sensitive-data redaction.
10. Production readiness checks verify TLS, secrets, database connectivity, backups, restore path and outbox worker health.

## 13. Open decisions blocking final payload contracts

The following are intentionally not invented by this specification:

- Customer login identifier, verification method and recovery channel.
- Dine-in payment/settlement and table-session closure rules.
- Cancellation windows, rejection reason taxonomy and refund/collection behavior.
- Tax, invoice, discount and delivery-fee policy.
- Delivery coverage, serviceability evidence, rider accept/decline, reassignment and failed-delivery rules.
- Pickup scheduling, capacity and ready-time promises.
- Saved customer address requirements and retention.
- Notification channels, providers, templates and delivery guarantees.
- Exact staff grants for catalogue, pricing, audit and operational overrides.
- Queue ordering/priority and operational display medium.
- Currency confirmation and final money/tax representation rules.

These decisions do not block defining module boundaries or endpoint families, but they do block finalizing some request fields, response amounts, transition rules and release acceptance criteria. Policy-dependent endpoints must remain disabled or return a stable policy-not-configured error until approved.

## 14. Recommended implementation order

1. **API foundation:** versioning, error envelope, request validation, correlation IDs, cookie/CSRF/CORS policy, database transaction utilities.
2. **Identity and authorization:** customer/staff/rider sessions, role grants, branch scopes, rate limiting and security tests.
3. **Branch/catalogue/pricing:** explicit capabilities, branch eligibility, effective pricing and public catalogue.
4. **Quote and order core:** quote expiry, customer-scoped idempotency, immutable snapshots and canonical order lifecycle.
5. **Dine-in:** QR context, table sessions and staff-assisted entry.
6. **Staff operations and kitchen:** acceptance/rejection, automatic queue entry, preparation and ready transitions.
7. **Delivery and rider:** availability, manual assignment, assignment lifecycle and handover.
8. **Notifications and audit:** outbox worker, retries, delivery records and operational views.
9. **Client integration:** Customer Website, Admin Dashboard and Rider App against the versioned contract.
10. **Release certification:** migration, authorization, concurrency, security, recovery and end-to-end tests.

**Release rule:** Do not treat endpoint existence as feature completion. A capability is complete only when its database invariant, authorization, transaction behavior, failure path, observability and client workflow pass their acceptance tests.

---

**Traceability:** This specification follows the approved MFC V1 product scope, functional requirements, target database architecture, database schema/migration specification, order lifecycle, kitchen workflow and rider workflow. Where those documents identify an OPEN decision, this document preserves it as OPEN rather than inventing a business policy.
