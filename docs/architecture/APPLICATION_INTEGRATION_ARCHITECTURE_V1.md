# MFC V1 — Application Integration Architecture

**Status:** Proposed integration contract aligned with the approved product scope and API/service architecture.  
**Scope:** Customer Website, Admin Dashboard and Rider App.  
**Implementation status:** Documentation only; no application code, database migration or production data changed.

## 1. Integration model

MFC has three independent client applications backed by one modular-monolith API and one PostgreSQL source of truth.

- Customer Website: customer discovery, ordering and personal order access.
- Admin Dashboard: branch operations, staff workflows, catalogue administration and manual delivery assignment.
- Rider App: rider availability and assigned delivery execution.
- MFC API: authentication, authorization, validation, business rules, transactions and canonical state.
- PostgreSQL: durable source of truth for all business records and state transitions.

The applications are separate clients, not separate commerce systems. They must not implement independent order, pricing, branch-routing or delivery state machines.

## 2. Logical system topology

```text
┌──────────────────────┐
│   Customer Website   │
└──────────┬───────────┘
           │ HTTPS /api/v1
┌──────────▼───────────┐       ┌──────────────────────┐
│                      │       │    Admin Dashboard   │
│       MFC API        │◄──────┤                      │
│   Modular Monolith   │       └──────────────────────┘
│                      │
│ Identity / Catalogue │       ┌──────────────────────┐
│ Orders / Kitchen     │◄──────┤       Rider App      │
│ Delivery / Audit     │       └──────────────────────┘
└──────────┬───────────┘
           │
┌──────────▼───────────┐
│      PostgreSQL      │
│   Source of Truth    │
└──────────────────────┘
```

All client-to-backend communication uses HTTPS and the versioned API. Clients do not access PostgreSQL directly and must not contain database credentials, service-role keys or backend secrets.

## 3. Application responsibilities

### 3.1 Customer Website

**Owns the user experience for:**
- Public MFC landing and branch information.
- Published menu, item options, prices and availability.
- Cart editing and checkout.
- Dine-in entry through table QR context.
- Pickup and delivery context collection.
- Customer registration, login, logout and account recovery UI.
- Quote review and order submission.
- Personal order history and authorized status timeline.

**Consumes:**
- Customer identity/session endpoints.
- Public branch and catalogue endpoints.
- Dine-in QR/context endpoints.
- Fulfilment validation and quote endpoints.
- Customer order endpoints.

**Must not:**
- Calculate authoritative prices or charges.
- Select/override the final branch.
- Set order state or claim staff acceptance.
- Read another customer's order.
- Expose internal staff notes, rider private data or operational audit records.

### 3.2 Admin Dashboard

**Owns the user experience for:**
- Staff login and session management.
- Branch-scoped pending order review.
- Accept/reject operations.
- Staff-assisted order entry.
- Kitchen operations where explicitly granted.
- Dine-in table/session operations.
- Menu, category, branch availability and pricing administration.
- Rider availability visibility and manual assignment of READY delivery orders.
- Permitted handover, operational reporting and audit views.

**Consumes:**
- Staff identity/session and authorization context.
- Staff order, acceptance and rejection endpoints.
- Staff-assisted order and dine-in session endpoints.
- Kitchen queue and transition endpoints.
- Branch/catalogue/pricing administration endpoints.
- Eligible-rider and delivery assignment endpoints.
- Handover, audit and reporting endpoints.

**Must not:**
- Treat a selected branch in the UI as an authorization grant.
- Perform direct database writes.
- infer permissions from route visibility or client-side role labels.
- assign a rider to a non-READY or non-delivery order.
- bypass the canonical order state machine with administrative status edits.

### 3.3 Rider App

**Owns the user experience for:**
- Rider login/logout.
- Online/Offline availability control.
- Assigned delivery list and detail.
- Delivery progress updates.
- Delivery completion confirmation.
- Own delivery history.

**Consumes:**
- Rider identity/session endpoints.
- Rider availability endpoint.
- Own assignment list/detail endpoints.
- Approved delivery progress endpoint.

**Must not:**
- Browse unassigned branch orders or other riders' assignments.
- Assign or reassign deliveries.
- change order state directly.
- access unnecessary customer information.
- silently discard existing assignments when going Offline.

## 4. Shared API contract

All clients use `/api/v1` and the common success/error envelope defined in `API_AND_SERVICE_ARCHITECTURE_V1.md`.

### Shared client rules

- Parse and validate response envelopes at the API boundary.
- Treat server state as authoritative; local state is a view/cache only.
- Use opaque resource identifiers, never database sequence IDs.
- Include a request/correlation ID in client-side error telemetry where supplied.
- Distinguish validation errors, authentication expiry, permission denial, state conflict, rate limiting and temporary server failure.
- Never retry a mutation blindly unless it is protected by a documented idempotency/operation key.
- Do not expose raw backend error messages to customers or staff.
- Apply bounded request timeouts and safe retry behavior.
- Clear protected client state after logout/session revocation.
- Keep secrets out of source control, client bundles, analytics and logs.

## 5. Authentication and session integration

### 5.1 Customer Website

- Customer authentication is mandatory before order placement.
- Browser session uses the approved secure HttpOnly cookie model.
- State-changing cookie-authenticated requests include CSRF protection.
- The frontend does not read or persist session bearer tokens in localStorage or sessionStorage.
- On 401, attempt only the approved session refresh/re-authentication flow; preserve non-sensitive cart state where safe.
- Customer identity and order ownership are always resolved by the API.

### 5.2 Admin Dashboard

- Staff session is separate from customer and rider sessions.
- Load the authenticated staff's roles and branch scopes from the server.
- Branch switching changes the view context only; the API independently enforces scope.
- Privilege changes and session revocation must take effect server-side.
- Do not persist long-lived bearer tokens in browser storage.

### 5.3 Rider App

- Rider session is separate from staff/customer sessions.
- Store device credentials only using platform-secure storage.
- Support revocation and logout.
- Assignment access is derived from authenticated rider identity, not a rider ID supplied by the client.

## 6. Cross-application workflows

### 6.1 Customer order lifecycle

```text
Customer Website
   │
   ├─ Browse catalogue
   ├─ Validate fulfilment context
   ├─ Request quote
   ├─ Submit order + Idempotency-Key
   │
   ▼
MFC API / PostgreSQL
   │
   └─ Create SUBMITTED order
           │
           ▼
Admin Dashboard
   ├─ Review pending order
   ├─ Accept or reject
   │
   ├─ ACCEPTED ───────────────┐
   │                          ▼
   │                    Kitchen queue
   │                          │
   │                    PREPARING → READY
   │                          │
   └─ REJECTED                ▼
                       Mode-specific handover
                              │
                           COMPLETED
                              │
                              ▼
                       Customer Website
                       displays status
```

The Customer Website may show the current server-confirmed status, but cannot advance it.

### 6.2 Dine-in QR and staff-assisted orders

- QR resolves to a safe branch/service-point context only.
- Staff-assisted order entry requires staff identity and branch permission.
- Both channels call the same quote and order services.
- Every order starts as SUBMITTED and requires explicit staff acceptance.
- On acceptance, the order attaches to the one active table session for that service point; the first accepted order creates the session.
- Table-session closure is a separate authorized Admin Dashboard action.
- The Customer Website must not receive other table orders or session membership unless a separate approved customer-visible feature is defined.

### 6.3 Delivery assignment

1. Customer Website submits delivery order.
2. Admin Dashboard reviews and accepts it.
3. Kitchen marks it READY.
4. Admin Dashboard requests eligible Online riders for the order's branch.
5. Authorized staff manually assigns the order.
6. Rider App receives the assignment through a server-backed refresh or supported delivery mechanism.
7. Rider updates delivery progress.
8. Approved delivery completion is committed by the API and reflected in the Customer Website/Admin Dashboard.

Automatic dispatch is excluded. Rider accept/decline and exception handling remain policy-gated.

## 7. Data ownership and synchronization

| Data/domain | Authoritative owner | Client behavior |
|---|---|---|
| Customer/staff/rider identity | Identity module + PostgreSQL | Display only authenticated context |
| Branch capability/status | Branch module + PostgreSQL | Display server-provided eligibility |
| Menu/prices/availability | Catalogue & Pricing + PostgreSQL | Render effective server values |
| Quote | Quote module + PostgreSQL or approved signed/versioned record | Treat as expiring |
| Order and order events | Orders module + PostgreSQL | Render server state; submit via API |
| Dine-in session | Dine-in module + PostgreSQL | Display only permitted session context |
| Kitchen queue | Kitchen module over durable order state | Refresh/reconnect from API |
| Rider availability/assignment | Delivery module + PostgreSQL | Render own/current server state |
| Notification status | Notification outbox | Never treat delivery as domain success |
| Audit events | Audit module + PostgreSQL | Read only with explicit permission |

A client may retain non-authoritative presentation state, but must not become the source of truth for business state.

## 8. Real-time updates and refresh strategy

The V1 source documents do not approve a real-time transport or notification provider. Therefore:

- Use API reads and bounded refresh/revalidation as the initial integration baseline.
- Do not assume WebSocket, Socket.IO, SSE, push notifications or a third-party realtime service.
- If a real-time transport is later approved, it is an optimization for state delivery, not a second source of truth.
- Every real-time event should contain an opaque resource ID, event/version identifier and safe changed-state summary only.
- Clients must recover from missed/duplicate/out-of-order events by fetching authoritative state.
- Kitchen/Admin queues must reconstruct from PostgreSQL-backed API state after refresh or reconnect.
- Never place customer PII, credentials, full addresses or internal notes in broadcast payloads.

Refresh intervals and latency targets require operational measurement and are not invented here.

## 9. Client-side state boundaries

### Customer Website
- Session state: server session is authoritative.
- Cart state: provisional only; server validates every quote/submission.
- Quote state: expires and must be revalidated.
- Order state: read-only server projection.
- Dine-in context: opaque validated context; never a trusted branch ID.

### Admin Dashboard
- Session/permissions: server authoritative.
- Selected branch: presentation filter only.
- Pending orders and kitchen queue: server-authoritative lists.
- Mutation controls: pending UI state only; final result comes from API.
- Audit history: append-only server records.

### Rider App
- Session and rider identity: server authoritative.
- Online/Offline state: API mutation and server-confirmed result.
- Assignment list: server authoritative.
- Delivery progress: API transition result is authoritative.
- Local offline display may show last-known data but must clearly indicate staleness and must not allow unvalidated completion.

## 10. Error and recovery behavior

| Condition | Customer Website | Admin Dashboard | Rider App |
|---|---|---|---|
| 401/session expired | Prompt re-authentication; preserve safe cart state | Return to staff login; clear protected data | Require rider re-authentication |
| 403 | Show action unavailable | Show permission denial; do not infer role | Show access denied |
| 404/non-disclosable | Show resource unavailable | Refresh list; avoid cross-branch disclosure | Show assignment unavailable |
| 409/state conflict | Refresh order/quote and explain state changed | Refresh affected order/queue before retry | Refresh assignment state |
| 422/validation | Highlight relevant checkout fields | Show field/operation validation | Show safe action validation |
| 429 | Respect Retry-After; avoid rapid retries | Respect Retry-After | Respect Retry-After |
| 5xx/503 | Show temporary failure; retain safe cart | Show temporary failure; preserve current server snapshot as stale | Show temporary failure; retain last-known assignment as stale |

No client may convert an uncertain timeout into a claim that an order, assignment or status transition failed. For mutations, resolve uncertainty using the operation's idempotency/replay contract or refetch the resource.

## 11. Security and privacy boundaries

- Separate customer, staff and rider route namespaces and authorization policies.
- Server validates every action; client route guards are usability only.
- Customer can access only own orders and profile.
- Staff access is constrained by persisted branch grants and role permissions.
- Rider access is constrained to own assignments.
- Kitchen responses contain only operationally necessary data.
- QR resolution reveals service-point context only, never order/session data.
- Do not expose rider personal data to customers or customer PII to kitchen roles unnecessarily.
- Use strict CORS allowlist, CSRF protection for cookie sessions, secure cookies, CSP and safe output encoding.
- No database secrets, privileged keys or session bearer credentials in client bundles.
- Redact PII and credentials from logs, analytics, crash reports and real-time payloads.

## 12. Deployment and environment boundaries

The three clients may be deployed independently, but must target the same compatible API version and backend environment.

Required environment categories (actual names/values are defined in deployment configuration, not this document):

- Public API base URL per environment.
- Public application origin(s) for strict CORS/CSRF configuration.
- Backend-only database connection secret and trusted TLS configuration.
- Backend session-signing/hash secrets.
- Shared rate-limit store configuration.
- Notification provider secrets, only after provider selection.
- Observability endpoint/keys with restricted access.

Rules:
- No production secrets in frontend build-time public variables.
- Preview/staging clients must not point to production data by default.
- Database migration is a controlled backend release step, not a client deployment side effect.
- Deploy backend contract changes compatibly before dependent clients.
- Maintain rollback-compatible API behavior during staged client rollout.
- Health/readiness endpoints must not reveal secrets or internal topology.

## 13. Versioning and compatibility

- API prefix is `/api/v1`.
- Additive response fields may be introduced when clients safely ignore unknown response fields.
- Breaking request/response semantics require a new version or an explicitly managed compatibility window.
- Do not remove fields while any deployed client still depends on them.
- Keep contract tests for all three clients.
- Backend deploys before clients when new optional capabilities are introduced.
- For breaking changes, deploy a compatible backend, migrate clients, observe adoption, then retire old contract only after a defined support window.

## 14. Observability

Use a shared request ID across client request, API logs, database operation context and outbox processing where possible.

Capture:
- API request latency and status by route class.
- Authentication failures and rate-limit outcomes without credential logging.
- Order submit/accept/reject and transition counts.
- Quote rejection/staleness rates.
- Branch queue age and transition latency.
- Delivery assignment and completion outcomes.
- Outbox backlog, retry count and permanent failures.
- Client crash/error rates and API connectivity failures.

Do not log full request bodies, passwords, cookies, session tokens, QR secrets, full payment details or unnecessary customer addresses. Observability data must not become a shadow store of sensitive records.

## 15. Integration test scenarios

### Customer Website
- Customer login required before order submit.
- Quote changes/expiry are handled without trusting stale client totals.
- Dine-in QR resolves context only.
- Pickup/delivery branch is server-selected and shown after order submission.
- Duplicate submit with same idempotency key creates one order.
- Customer cannot read another customer's order.
- Customer UI cannot advance staff/kitchen/delivery states.

### Admin Dashboard
- Staff sees only authorized branch orders.
- Unauthorized role cannot accept/reject or perform kitchen transitions.
- Concurrent accept/reject yields one winner.
- Accepted order appears in the correct branch queue automatically.
- Kitchen Staff cannot perform order review or handover by default.
- Manual assignment accepts only READY delivery orders and eligible Online riders.
- Branch selector cannot bypass server authorization.
- Session closure does not mutate order state.

### Rider App
- Rider can toggle Online/Offline.
- Offline rider cannot receive new assignment.
- Existing assignment remains visible after going Offline.
- Rider cannot read another rider's assignment.
- Stale delivery status update returns conflict.
- Delivery completion requires approved evidence and commits linked order completion consistently.

### Cross-application
- One order appears consistently across Customer Website, Admin Dashboard and Rider App according to permissions.
- All applications render the same canonical order state.
- Backend state remains correct if a client disconnects during a mutation.
- Outbox/notification failure does not roll back order state.
- API compatibility is maintained during staged deployment.

## 16. Implementation sequence

1. Finalize shared API client and error-envelope handling.
2. Implement independent customer, staff and rider session integrations.
3. Integrate Customer Website catalogue, quote and order flows.
4. Integrate Admin Dashboard review, acceptance/rejection and branch operations.
5. Integrate Kitchen queue and preparation transitions.
6. Integrate dine-in context and session workflows.
7. Integrate manual delivery assignment and Rider App availability/assignment/progress.
8. Add approved notification transport only after provider/channel decisions.
9. Add cross-application contract, authorization and concurrency test suites.
10. Certify staged deployment, rollback and observability.

## 17. Decisions intentionally not made

- Real-time transport and refresh frequency.
- Notification channels/provider and consent.
- Customer verification and recovery channels.
- Rider accept/decline behavior.
- Delivery proof, failed-delivery and reassignment.
- Dine-in settlement and session closure/receipt behavior.
- Queue sorting and preparation-time promises.
- Final pickup scheduling, delivery fee, tax and quote policy.
- Exact branch staff grants for catalogue, pricing and audit.
- Mobile framework and device support baseline.

These remain explicit product/technical decisions. Do not invent them during client implementation.

---

**Traceability:** Derived from `PRODUCT_SCOPE_V1.md`, `APPLICATION_OVERVIEW.md`, `API_AND_SERVICE_ARCHITECTURE_V1.md`, `ORDER_TRANSACTION_AND_STATE_TRANSITION_SPEC_V1.md`, `RIDER_APP_WORKFLOW.md` and `KITCHEN_WORKFLOW.md`. The document preserves unresolved decisions as OPEN.
