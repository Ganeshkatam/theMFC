# MFC V1 — Order Transaction and State-Transition Specification

**Status:** Proposed technical contract based on the current approved MFC V1 workflows.  
**Scope:** Quote-to-order submission, staff acceptance/rejection, dine-in session association, kitchen transitions, delivery assignment and fulfilment completion.  
**Change boundary:** Documentation only. This file does not implement or execute database migrations.

## 1. Purpose

Define the database transaction boundaries and concurrency rules for the core MFC order lifecycle. The objective is to ensure that every successful mutation is durable, authorized, attributable and safe under retries or concurrent requests.

The specification follows these fixed product rules:

- One order belongs to one customer, one branch and one fulfilment mode.
- Every order begins in `SUBMITTED`.
- Staff acceptance is mandatory before preparation for all ordering channels.
- Acceptance automatically makes the order visible in the assigned branch's single shared kitchen queue.
- Kitchen transitions are `ACCEPTED → PREPARING → READY`.
- `READY` is not completion; fulfilment handover is a separate action.
- Dine-in orders share one active table session per table. The first accepted order creates the session; later orders attach to it.
- Delivery is manually assigned by authorized branch staff to an eligible Online MFC rider after the order is READY.
- PostgreSQL is the source of truth.

## 2. Transaction design principles

1. **One business mutation, one transaction.** All database changes required to make a business action true commit together.
2. **No external network calls inside a transaction.** Email/SMS/push/provider calls happen through an outbox worker after commit.
3. **Database-enforced invariants.** Unique constraints, foreign keys, check constraints and conditional updates protect correctness across API instances.
4. **Explicit concurrency outcome.** Conflicting requests produce one winner and a safe conflict response; they do not silently overwrite each other.
5. **Identity from session.** Customer, staff and rider identities are resolved server-side.
6. **Branch scope from grants.** A request's branch identifier is not authorization.
7. **Immutable commercial snapshot.** The order preserves accepted item names, options, quantities and monetary values even if the catalogue later changes.
8. **Append-only event history.** State changes create durable events; history is not rewritten.
9. **Idempotent retry.** Network retries must not create duplicate orders, assignments, transitions or outbox effects.
10. **Fail closed.** Missing policy, invalid branch context, unavailable item or incomplete quote prevents order creation.

## 3. Canonical order state machine

### 3.1 States

| State | Meaning |
|---|---|
| `SUBMITTED` | Durable order awaiting branch staff review |
| `ACCEPTED` | Authorized branch staff accepted the order |
| `REJECTED` | Authorized branch staff rejected the submitted order |
| `PREPARING` | Kitchen preparation has started |
| `READY` | Preparation is complete; handover is pending |
| `COMPLETED` | Mode-specific fulfilment completion is confirmed |
| `CANCELLED` | Order cancelled under an approved cancellation policy |

### 3.2 Approved normal transitions

| From | To | Actor | Transaction owner |
|---|---|---|---|
| — | SUBMITTED | Authenticated customer or authorized staff-assisted submitter | Orders |
| SUBMITTED | ACCEPTED | Branch Manager or explicitly permitted reviewer | Orders |
| SUBMITTED | REJECTED | Branch Manager or explicitly permitted reviewer | Orders |
| ACCEPTED | PREPARING | Kitchen Staff | Kitchen |
| PREPARING | READY | Kitchen Staff | Kitchen |
| READY | COMPLETED | Authorized mode-specific handover actor/process | Handover / Delivery |

Cancellation transitions are policy-gated. No implementation may infer cancellation eligibility from this document. Rejection and cancellation are distinct outcomes.

### 3.3 State invariants

- No order can enter `PREPARING` before `ACCEPTED`.
- A `REJECTED` order never enters the kitchen queue.
- A `CANCELLED` order is not actionable kitchen work.
- A `READY` order is not automatically `COMPLETED`.
- Each order has one current state and an append-only ordered event history.
- Dine-in session state is independent of each order state.
- Delivery assignment/progress is a separate domain state and must not be represented by changing the order to `OUT_FOR_DELIVERY` or an equivalent legacy status.

## 4. Shared transaction and locking rules

### 4.1 Database transaction wrapper

Each command uses one transaction with:

- Explicit isolation/locking appropriate to its invariant.
- Bounded statement and lock timeouts.
- Consistent lock ordering to reduce deadlocks.
- Parameterized SQL.
- Expected-state checks.
- Database constraints as the final authority.
- Rollback on any failed required write.

Use row-level locks or conditional updates for single-resource transitions. Use unique constraints for cross-request uniqueness. Serializable isolation is not the default requirement; use it only where a specific invariant cannot be enforced more simply.

### 4.2 Lock order

Where a command needs multiple records, define and follow a consistent lock order. Recommended order for order submission and dine-in association:

1. Relevant branch/service-point configuration row(s), if they must be locked against operational closure.
2. Quote/quote-use record, if persisted.
3. Idempotency record.
4. Order row for existing-order transitions.
5. Table-session row / active-session uniqueness guard.
6. Rider row and assignment guard for delivery assignment.
7. Append event and outbox records.

Avoid locking unrelated rows. Re-evaluate the exact order after inspecting the final schema and query plans.

### 4.3 Event and outbox consistency

For each meaningful committed transition, write:
- The canonical resource state.
- One append-only domain event with actor, source, branch, previous state, next state, timestamp and safe reason metadata.
- An outbox event in the same transaction when that event is approved for notification.

Outbox records are not written after commit in a separate best-effort request. A failed outbox insert must roll back the corresponding state transition if the notification event is required by the approved delivery contract.

## 5. Transaction A — Quote creation

**Command:** `CreateQuote`  
**Endpoint:** `POST /api/v1/quotes`  
**Actor:** Authenticated customer.

### Preconditions

- Customer session is valid.
- Fulfilment mode is one of dine-in, pickup or delivery.
- Dine-in context resolves to a valid active service point and branch.
- Pickup/delivery branch eligibility can be established through explicit configuration.
- Every requested item and option exists and is currently orderable.
- Quantity and payload bounds pass validation.
- Effective prices and all required charges are configured.

### Transaction steps

1. Begin database transaction.
2. Resolve customer identity from the session.
3. Validate fulfilment context using authoritative branch configuration.
4. Determine the eligible branch using the approved deterministic routing policy; for dine-in, use the validated service-point branch.
5. Load published catalogue and branch availability.
6. Resolve global base price and any valid branch override using deterministic precedence.
7. Validate all variants/options and calculate line amounts.
8. Calculate only configured, approved charges and totals using integer minor units.
9. Persist a quote snapshot or signed/versioned quote record with customer, branch, mode, item/option snapshots, pricing version and expiry.
10. Commit and return quote.

### Failure behavior

- No eligible branch or incomplete price/fee policy: reject; no quote with a fabricated total.
- Invalid or unavailable line: return field/item validation error; no partial quote.
- Quote expiry: later submission must revalidate and reject/require a new quote.
- Quote creation does not create an order or dine-in table session.

## 6. Transaction B — Submit order

**Command:** `SubmitOrder`  
**Endpoint:** `POST /api/v1/orders`  
**Actor:** Authenticated customer; staff-assisted submission uses a separately authorized actor path but the same order service.  
**Required header:** `Idempotency-Key`.

### Preconditions

- Valid customer session, or authorized staff-assisted context with an explicitly resolved customer/ordering attribution policy.
- Valid, unexpired quote owned by the authenticated customer (or authorized staff-assisted quote context).
- Canonical request fingerprint matches quote and submitted context.
- Branch remains active, open and eligible.
- All items/options remain orderable and effective prices still match/requote policy.
- Mode-specific context is still valid.
- Customer identity and all required order details are present.
- All required price/fee components are resolved.

### Transaction steps

1. Begin transaction.
2. Resolve actor and customer identity from authenticated server context. Never accept a client-supplied customer ID as proof of ownership.
3. Normalize request and compute canonical payload fingerprint.
4. Insert or lock the idempotency record scoped by customer + operation + key.
5. If key already exists:
   - Same fingerprint and same customer: return the stored original outcome.
   - Different fingerprint: return `409 IDEMPOTENCY_KEY_REUSED`.
   - In-progress request: wait only within bounded limits or return a retryable conflict response; never create a second order.
6. Lock/read quote and verify ownership, expiry and one-time-use policy.
7. Revalidate branch eligibility, fulfilment context, catalogue availability, option validity and authoritative prices.
8. If pricing changed beyond the approved quote policy, abort with a stale-quote response; do not silently charge a different total.
9. Insert order with exactly one branch, customer, mode, `SUBMITTED` state and immutable fulfilment snapshot.
10. Insert immutable order lines and option snapshots with accepted amounts.
11. Insert initial `SUBMITTED` order event with actor/source and timestamp.
12. For dine-in, persist validated service-point context on the order. Do not create a table session at submission: the approved table-session workflow states that the first accepted order creates the session.
13. Mark quote consumed/linked to the order according to the final quote schema.
14. Persist idempotency outcome referencing the created order.
15. Insert the order-submitted outbox event if customer/staff notification for submission is enabled by policy.
16. Commit.
17. Return durable order reference and `SUBMITTED` state.

### Atomicity requirement

The order, line snapshots, initial event, idempotency result, quote consumption and any required outbox event either all commit or all roll back.

### Failure behavior

| Failure | Required result |
|---|---|
| Invalid quote/context/line | 4xx validation response; no order |
| Branch becomes ineligible | Fail closed; no unassigned order |
| Duplicate same key and payload | Return original order outcome |
| Same key, different payload | 409 conflict |
| Database failure before commit | Roll back all writes |
| Client timeout after commit | Retry returns original order via idempotency |
| Notification provider unavailable | Order remains committed; outbox worker retries |

## 7. Transaction C — Staff accept order

**Command:** `AcceptOrder`  
**Endpoint:** `POST /api/v1/staff/orders/:orderId/accept`  
**Actor:** Branch Manager or staff member with explicit order-review permission.

### Preconditions

- Valid staff session.
- Actor has accept permission for the order's assigned branch.
- Order is currently `SUBMITTED`.
- Order is not rejected, cancelled or already accepted.
- Required operational review checks pass.

### Transaction steps

1. Begin transaction.
2. Resolve staff identity and current branch-scoped grants.
3. Lock target order row.
4. Verify order branch is within actor's authorized scope.
5. Verify expected current state is `SUBMITTED`.
6. Apply conditional transition `SUBMITTED → ACCEPTED`.
7. Insert append-only order event with actor, branch, previous/next state and timestamp.
8. Create/ensure exactly one kitchen-visible queue work record or durable queue projection for this order and branch. The accepted order must become visible automatically; no acknowledgement/claim state is created.
9. For dine-in, atomically find or create the one ACTIVE table session for the order's service point and attach the order. Enforce one active session per service point with a database constraint. If a concurrent accept created the session, attach to the winning active session using bounded conflict recovery.
10. Insert outbox event for acceptance if enabled.
11. Commit.
12. Return accepted order.

### Critical invariant

The order cannot be `ACCEPTED` without its kitchen queue visibility and, for dine-in, successful table-session association. If the queue is a direct query over accepted orders rather than a separate persisted work record, document that implementation and omit the redundant insert; do not create duplicate sources of truth.

### Concurrent accept/reject

Two staff actors may race. The transaction that first successfully changes `SUBMITTED` wins. The other returns `409 ORDER_STATE_CONFLICT` and must refresh. No second acceptance event or queue entry is created.

## 8. Transaction D — Staff reject order

**Command:** `RejectOrder`  
**Endpoint:** `POST /api/v1/staff/orders/:orderId/reject`  
**Actor:** Branch Manager or staff member with explicit order-review permission.

### Preconditions

- Valid staff session and branch-scoped reject permission.
- Order is `SUBMITTED`.
- Rejection reason meets the approved internal reason policy.

### Transaction steps

1. Begin transaction.
2. Resolve staff identity and permission.
3. Lock order row.
4. Verify branch scope and expected state `SUBMITTED`.
5. Apply conditional transition `SUBMITTED → REJECTED`.
6. Insert append-only event with actor, branch, reason code and safe metadata.
7. Persist customer-safe rejection reason/message separately from internal staff notes if required by policy.
8. Insert outbox event if rejection notifications are enabled.
9. Commit and return rejected order.

A rejected order does not create actionable kitchen work and does not create a dine-in table session. If a session already exists from earlier accepted orders, rejection does not mutate or close it.

## 9. Transaction E — Kitchen transition

**Commands:** `StartPreparation`, `MarkReady`  
**Endpoints:** `POST /api/v1/staff/kitchen/orders/:orderId/preparing`, `POST /api/v1/staff/kitchen/orders/:orderId/ready`  
**Actor:** Kitchen Staff with permission for the assigned branch.

### Preconditions

- Valid staff session.
- Explicit Kitchen Staff permission for order branch.
- Current state is exactly the expected source state.

### Transaction steps

1. Begin transaction.
2. Resolve actor and branch grants.
3. Lock order row.
4. Verify order branch and role scope.
5. Verify transition:
   - `ACCEPTED → PREPARING`, or
   - `PREPARING → READY`.
6. Apply conditional state update.
7. Append order event with actor, previous/next state and timestamp.
8. Update a persisted queue projection/ticket only if the chosen implementation requires it; order state remains authoritative.
9. Insert outbox event if the corresponding customer notification is approved.
10. Commit.

### Failure behavior

- Attempt to start before acceptance: 409 state conflict.
- Wrong branch or role: 403/404 according to disclosure policy.
- Concurrent/stale transition: 409; do not append a duplicate transition event.
- Repeated identical request may return current state only if safely recognized as an exact idempotent replay; otherwise return conflict.

## 10. Transaction F — Manual rider assignment

**Command:** `AssignDelivery`  
**Endpoint:** `POST /api/v1/staff/delivery/assignments`  
**Actor:** Authorized branch staff.

### Preconditions

- Order is `READY` and fulfilment mode is `delivery`.
- Staff has delivery-assignment permission for the order branch.
- Rider is active, assigned to the same branch and Online.
- Rider has no conflicting active assignment if the approved capacity model is one active delivery per rider.
- Order has no conflicting active delivery assignment.

### Transaction steps

1. Begin transaction.
2. Resolve staff actor and branch scope.
3. Lock order row.
4. Lock rider availability/assignment guard row.
5. Verify order branch, delivery mode and `READY` state.
6. Verify rider active status, branch assignment and Online availability.
7. Verify no active assignment conflicts under the approved capacity rule.
8. Insert delivery assignment with order, rider, branch, assigning staff actor and timestamp.
9. Insert assignment event.
10. Insert outbox event if rider assignment notification is enabled.
11. Commit.
12. Return assignment details.

### Concurrency behavior

- Two staff requests attempting to assign the same order: one wins; the other returns 409.
- Two requests attempting to exceed rider capacity: database guard/unique constraint or locked capacity record ensures only permitted assignments commit.
- Rider going Offline concurrently with assignment must serialize against the assignment eligibility check. If Offline commits first, assignment fails. If assignment commits first, the assignment remains visible and is not silently removed by the later Offline change.

**Open policy:** Rider acceptance/decline and exact assignment capacity are unresolved. Do not implement a rider acceptance state or assume a numeric capacity until approved.

## 11. Transaction G — Delivery progress and completion

**Command:** `UpdateDeliveryProgress`  
**Endpoint:** `POST /api/v1/rider/assignments/:assignmentId/status`  
**Actor:** Assigned rider; any staff override requires separate explicit permission and audit.

### Preconditions

- Rider is authenticated.
- Assignment belongs to the rider.
- Assignment is active and transition is permitted by the approved delivery policy.
- Order is READY before delivery progress begins.
- Completion evidence requirements are satisfied once defined.

### Transaction steps

1. Begin transaction.
2. Resolve rider identity.
3. Lock assignment and linked order in the documented lock order.
4. Verify assignment ownership and current delivery state.
5. Verify requested delivery transition and evidence.
6. Update delivery state and append delivery event.
7. If the transition is approved delivery completion, update order `READY → COMPLETED` in the same transaction and append order event.
8. Insert required outbox event.
9. Commit.

Do not mark the order `COMPLETED` from a rider request that lacks the approved completion evidence. Failed delivery, customer unavailable, return-to-branch and reassignment behavior remain policy-gated.

## 12. Transaction H — Dine-in and pickup handover

**Command:** `ConfirmHandover`  
**Endpoint:** `POST /api/v1/staff/orders/:orderId/handover`  
**Actor:** Order & Handover Staff with branch permission; any alternative actor requires explicit policy.

### Preconditions

- Order is `READY`.
- Fulfilment mode is dine-in or pickup.
- Actor has handover permission for assigned branch.
- Mode-specific completion evidence is present under the approved workflow.

### Transaction steps

1. Begin transaction.
2. Resolve actor and branch permission.
3. Lock order row.
4. Verify branch, fulfilment mode and current `READY` state.
5. Validate mode-specific handover evidence.
6. Transition order `READY → COMPLETED`.
7. Insert order event and handover event.
8. Insert outbox event if completion notification is enabled.
9. Commit.

Dine-in table session remains ACTIVE until separately closed by authorized staff. Completing one order does not complete sibling orders or close the session.

## 13. Dine-in table-session concurrency

The approved rule is one ACTIVE session per service point. The first **accepted** dine-in order creates it; later accepted dine-in orders attach to it.

### Atomic association procedure

Within the successful acceptance transaction:

1. Lock/validate the service point and branch context.
2. Read the active session for that service point.
3. If found, attach the accepted order.
4. If absent, attempt to insert a new ACTIVE session and attach the order.
5. A database-enforced partial unique index prevents a second ACTIVE session.
6. If a unique conflict occurs, read the winning ACTIVE session and attach the order within bounded retry logic.
7. If session closure races with association, serialize using the service-point/session guard. A closed session must never receive a new order; the operation either attaches to the still-active session or creates a new session only if the approved close/reopen policy permits it.

The last rule needs a final schema-level decision about session creation after closure. Do not silently reopen a CLOSED session.

### Invariants

- At most one ACTIVE session per service point.
- An order can attach to at most one table session.
- Session and order must belong to the same branch/service point.
- Duplicate order submission cannot create duplicate session associations.
- Session close is an explicit, separately authorized transaction and never changes order states.

## 14. Idempotency and replay policy

### 14.1 Submission idempotency

Unique scope: customer + operation + idempotency key. The database must enforce uniqueness. Persist a canonical request fingerprint and durable outcome reference.

- Same key + same fingerprint + same customer: return original outcome.
- Same key + different fingerprint: 409.
- Same key from another customer: never disclose the original order; return a non-disclosing conflict/not-found response according to the API security contract.
- Concurrent first requests: one creates the order; all equivalent retries resolve to that order.
- Retention period and cleanup policy must be selected before implementation.

### 14.2 Transition idempotency

Use an operation/request identifier for state-changing staff/rider commands where clients may retry after timeout. Enforce one event/effect per operation key. Expected-state checks remain mandatory; idempotency does not authorize a stale transition.

### 14.3 Outbox idempotency

Give each outbox event a deterministic unique event key based on the domain event identity and notification purpose. Worker retries must not create duplicate logical notifications. Delivery remains at-least-once unless the provider offers stronger guarantees; consumers/provider adapters must tolerate retries.

## 15. Data consistency and schema requirements

The final schema must support these invariants, whether through existing tables or reviewed new structures:

- Order has non-null customer, branch and fulfilment mode.
- Order lines preserve immutable accepted item/option/price/quantity snapshots.
- Order state is constrained to canonical values.
- Order events are append-only and reference actor/source.
- Idempotency uniqueness is scoped by customer + operation + key.
- Quote ownership, expiry and consumption are enforceable.
- Kitchen visibility is derived from accepted orders or a uniquely constrained projection.
- At most one ACTIVE table session exists per service point.
- Session/order association cannot cross branch/service-point boundaries.
- Delivery assignment links one READY delivery order to an eligible rider/branch.
- Active assignment uniqueness/capacity is database-enforced after policy confirmation.
- Outbox event identity is unique and processing attempts are durable.
- Foreign keys and check constraints prevent invalid references and state values.

Do not create duplicate persisted queue state if the accepted-order query is sufficient. Do not create a new table simply to mirror an existing invariant that can be enforced reliably by current structures.

## 16. Failure matrix

| Scenario | Expected behavior |
|---|---|
| Database unavailable before transaction | 503/temporary failure; no local fallback |
| Transaction fails before commit | Full rollback |
| Client loses response after commit | Retry resolves through idempotency |
| Quote expires before submission | Reject; request a fresh quote |
| Item becomes unavailable | Reject submission; no partial order |
| Branch closes before submission | Reject; do not route to closed branch |
| Staff accept/reject race | One winner; other receives 409 |
| Kitchen transition race | One valid transition; stale request receives 409 |
| Table-session creation race | Unique invariant preserves one active session; retry attaches to winner |
| Session closes during append | Serialize; never attach to closed session |
| Rider goes Offline during assignment | Serialize availability and assignment; preserve any already committed assignment |
| Duplicate assignment request | Return same assignment only for exact idempotent replay; otherwise 409 |
| Notification provider fails | Domain transaction remains committed; outbox retries |
| Outbox worker crashes | Unprocessed events remain durable and are retried |
| Unexpected exception | Safe error envelope + request ID; detailed redacted server log |

## 17. Required test suite

### Unit tests

- Allowed and forbidden order transitions.
- Quote expiry and pricing-version mismatch.
- Canonical request fingerprint stability.
- Role/branch permission matrix.
- Delivery transition allowlist.
- Mode-specific handover validation.
- Outbox event-key determinism.

### PostgreSQL integration tests

- Submission commits order, lines, initial event, idempotency and outbox atomically.
- Forced failure at each write boundary rolls back all required records.
- Same idempotency key and payload returns one order.
- Same key with different payload returns conflict.
- Cross-customer replay cannot expose an order.
- Concurrent accept/reject has one winner.
- Accepted order becomes visible exactly once in its branch queue.
- Rejected order never enters actionable queue.
- Kitchen transitions reject wrong state and wrong branch.
- Concurrent first accepted dine-in orders produce one active session and attach correctly.
- Session close racing with append cannot attach an order to a closed session.
- Concurrent rider assignment cannot violate order/rider capacity constraints.
- Rider Offline racing with assignment follows serialized database outcome.
- Delivery completion and order completion commit atomically.
- Outbox event exists if and only if its corresponding required domain mutation commits.

### Security tests

- Customer cannot submit for another customer ID.
- Staff cannot accept/reject or view another branch's order.
- Kitchen role cannot accept/reject by default.
- Rider cannot read or mutate another rider's assignment.
- QR context cannot disclose session membership or orders.
- Replayed idempotency key cannot disclose another customer's order.
- Error responses do not expose SQL, stack traces or provider secrets.

## 18. Implementation order

1. Implement reusable transaction, locking, error and idempotency primitives.
2. Implement quote validation and server-authoritative pricing.
3. Implement atomic order submission and customer-scoped replay.
4. Implement staff accept/reject with automatic kitchen visibility.
5. Implement dine-in session creation/association within acceptance transaction.
6. Implement kitchen PREPARING/READY transitions.
7. Implement manual rider assignment and availability serialization.
8. Implement mode-specific handover and delivery completion after policy approval.
9. Implement outbox worker, retry and deduplication.
10. Run migration, integration, concurrency and authorization certification against a sanitized legacy database snapshot.

## 19. Open decisions that remain policy gates

This document does not decide:
- Customer authentication identifier, verification or recovery.
- Tax, invoice, discount, delivery fee and final quote components.
- Cancellation and modification eligibility, authority, cutoff and refund behavior.
- Dine-in payment/settlement and combined table billing.
- Mode-specific completion evidence and customer/representative handover rules.
- Delivery zones, service hours, rider acceptance/decline, capacity, failed delivery and reassignment.
- Quote lifetime and stale-price customer experience.
- Notification channels, consent, providers and exact event subscriptions.
- Idempotency retention period.
- Session behavior when a table session is closed while further service is requested.
- Queue ordering and operational escalation.

Any endpoint dependent on an unresolved decision must remain disabled or return a stable policy-not-configured response until the decision is approved.

---

**Traceability:** Derived from `ORDER_LIFECYCLE.md`, `COMMERCE_ARCHITECTURE.md`, `TARGET_DATABASE_ARCHITECTURE_V1.md`, `DATABASE_SCHEMA_AND_MIGRATION_SPEC_V1.md`, `API_AND_SERVICE_ARCHITECTURE_V1.md`, `KITCHEN_WORKFLOW.md`, `RIDER_APP_WORKFLOW.md` and `TABLE_SESSION_WORKFLOW.md`. Where those documents mark a policy OPEN, this specification preserves it as OPEN.
