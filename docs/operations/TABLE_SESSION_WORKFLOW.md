# MFC Restaurant V1 — Shared Dine-in Table Session

**Status:** DECIDED. MFC uses one shared active session per dine-in table/service point. Multiple orders can be added to that session. Authorized staff closes it.

## 1. Purpose and semantics

A table session represents one continuous dine-in service period at a physical MFC table/service point. It groups related orders; it is not itself an order, payment, invoice or customer identity.

- A table has at most one active session at a time.
- The first successfully accepted order creates the session.
- Later orders from QR or staff-assisted ordering attach to that same active session.
- An authorized staff member closes the session when table service is complete.
- Session closure preserves all orders and their individual histories.

## 2. Lifecycle

`NO_ACTIVE_SESSION → ACTIVE → CLOSED`

### Start
- Resolve the table through a valid QR context or authorized staff selection.
- During order placement, atomically find the active session.
- If none exists, create one and attach the order.
- Do not create a session for a cart, quote or abandoned checkout.

### Append order
- Validate the table context, branch capability, catalogue, quote and order payload.
- Find the existing active session for the service point.
- Attach the newly created order to it.
- If two first orders arrive concurrently, only one active session may be created; both valid orders must attach to that session or one request must safely retry after the winning transaction.

### Close
- Only authenticated staff with permission for the session's branch can close it.
- Closure is an explicit audited mutation with actor and timestamp.
- Closing prevents new orders from attaching.
- Existing orders remain independently traceable and retain their own status/event histories.

## 3. Cross-channel behavior

QR and staff-assisted ordering share the same session service. The session lookup key is the canonical service-point identity, not a client-supplied table label. Staff cannot create a second active session by using a different entry channel.

## 4. Data and integrity requirements

Conceptual data:
- DineInTableSession: identifier, service point, branch, state, opened_at, opened_by/source, closed_at, closed_by.
- SessionOrder: session/order association, or an equivalent order.session_id foreign key if one order can belong to exactly one session.
- Unique database constraint/index allowing at most one ACTIVE session per service point.
- Foreign keys ensure session and order belong to the same branch/service point.
- Immutable session/order audit events for open, append and close actions.

Do not create these exact tables/columns until current migrations and order schema are inspected. Prefer the simplest relational representation that enforces the invariants.

## 5. Concurrency and failure rules

- Session creation and order attachment occur in the same database transaction as durable order creation.
- Use a partial unique index or equivalent database-enforced invariant for one active session per service point.
- Handle unique-conflict races by re-reading the winning active session and retrying attachment within bounded transaction logic.
- Idempotency is still required per order submission; session uniqueness does not replace order idempotency.
- A closed session is never silently reopened.
- If the table is disabled, branch dine-in is closed, or no valid session operation can complete, reject the order safely.
- Never expose session membership or other orders through public QR context resolution.

## 6. Still unresolved

- Whether staff may explicitly reopen a recently closed session or must always start a new one.
- Table reassignment, merging and splitting.
- Whether customers can see a combined table order summary.
- Payment timing, combined bill, split bill, partial payment and settlement.
- Invoice/receipt ownership and issuance.
- Kitchen ticket grouping and whether tickets are per order or per session.
- Whether a session auto-closes after a configured idle period. No automatic timeout is approved yet.

## 7. Acceptance criteria

1. First accepted order creates exactly one active session for the table.
2. Additional QR orders attach to the existing active session.
3. Staff-assisted orders attach to the same session.
4. Concurrent first-order requests cannot create multiple active sessions for one table.
5. Replayed order submission does not create a duplicate order or duplicate association.
6. Closing requires authorized staff and records actor/time.
7. Closed sessions reject further order attachment.
8. Closing never deletes orders or order history.
9. QR endpoints reveal no session membership or other customers' orders.
10. Tests cover simultaneous first orders, append-after-open, append-after-close, unauthorized close and idempotent retry.
