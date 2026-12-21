# MFC Restaurant V1 — Order Lifecycle

**Status:** Staff acceptance is DECIDED. This specification defines the target lifecycle and control boundaries. Cancellation, refund, payment, notification and mode-specific completion policies remain subject to the decision register.

## 1. Acceptance policy

Every customer-submitted order requires an explicit staff decision before it enters preparation.

- Successful checkout means **submitted**, not accepted by the restaurant.
- Server validation confirms that the request is structurally and commercially valid; it does not replace staff acceptance.
- An authorized staff member reviews the pending order and either accepts or rejects it.
- No order may enter preparation before acceptance.
- This applies to dine-in QR, customer pickup and customer delivery orders.
- Staff-assisted orders are also recorded as submitted orders and must pass the same acceptance state machine. The staff member who enters an order must not implicitly bypass the acceptance rule.
- Acceptance/rejection must be attributable to an authenticated staff actor with branch scope.

## 2. Canonical order states

| State | Meaning | Who/what can cause it |
|---|---|---|
| `SUBMITTED` | Order was durably created and awaits staff review | Customer/staff submission through server |
| `ACCEPTED` | Authorized staff accepted the order | Branch-authorized staff |
| `REJECTED` | Authorized staff rejected the order | Branch-authorized staff |
| `PREPARING` | Kitchen/preparation work has started | Authorized operational staff |
| `READY` | Preparation is complete and handover can occur | Authorized operational staff |
| `COMPLETED` | Fulfilment is confirmed complete | Authorized operational staff |
| `CANCELLED` | Order was cancelled under an approved policy | Authorized actor/system policy |

These are proposed canonical names for the V1 state machine. Before implementation, map existing code and database enums to these meanings; do not blindly rename persisted values. Rejected and cancelled are distinct: rejection is the restaurant's decision not to accept a submitted order; cancellation occurs after submission under a separately approved policy.

## 3. Allowed transitions

```text
SUBMITTED ──staff accepts──> ACCEPTED ──work starts──> PREPARING
    │                                              │
    └──staff rejects──> REJECTED                   └──preparation complete──> READY
                                                                                │
                                                                                └──handover/fulfilment confirmed──> COMPLETED

SUBMITTED / ACCEPTED / PREPARING / READY
    └──approved cancellation policy──> CANCELLED
```

The exact cancellation eligibility by state, actor and fulfilment mode remains OPEN. Do not allow arbitrary client-driven transitions. Terminal states are REJECTED, CANCELLED and COMPLETED unless an explicitly approved correction workflow is designed; no reopening is assumed.

## 4. Submission and staff review

1. Server validates mode, branch/service-point context, item availability, options, price and quote.
2. Server creates order, immutable line snapshots, initial `SUBMITTED` event and idempotency outcome atomically.
3. Order appears in the assigned branch's pending-review queue.
4. Authorized staff reviews the order and any operational constraints.
5. Staff accepts or rejects with a recorded actor and timestamp. A rejection reason is required internally; customer-facing wording must not expose sensitive staff notes.
6. Acceptance makes the order eligible for preparation. Rejection prevents kitchen preparation.

Pending orders must be visible, clearly distinguished from accepted work and protected from duplicate review actions.

## 5. Branch and staff authorization

- Each order belongs to exactly one branch.
- Staff can review or mutate orders only within authorized branch scope.
- Server checks authorization on every state mutation; hiding UI controls is not authorization.
- Staff identity, branch, action, previous state, new state, timestamp and relevant reason are recorded.
- Concurrent accept/reject attempts must have one winner. Use conditional updates/row locking or an equivalent database transaction; stale actions return a conflict and do not overwrite the winning decision.
- A staff member cannot accept an order already rejected, cancelled or accepted by another staff member.
- Privileged overrides, reassignment and reopening are not implied.

## 6. Fulfilment completion

The shared order lifecycle has common states, but the final handover evidence differs by mode:

- **Dine-in:** completion must reflect the approved table service/collection process. Table session closure is separate from individual order completion.
- **Pickup:** completion must reflect handover to the customer or approved representative.
- **Delivery:** completion must reflect the approved delivery handover/confirmation process.

The evidence and authorized actor for each mode remain OPEN until the operational workflows are approved. Do not mark an order completed merely because it became ready.

## 7. Relationship to table sessions

- Dine-in orders attach to the table's shared active session as already decided.
- Each order retains its own state and event history.
- Accepting or completing one order does not automatically accept or complete other orders in the session.
- Closing a table session does not automatically complete, cancel or settle its orders.
- Session closure and order completion are separate staff actions unless a future approved workflow explicitly coordinates them.

## 8. Reliability and integrity

- Order creation, line snapshots, initial event, branch assignment, dine-in session association and idempotency result commit atomically.
- State changes use a transaction and compare expected current state.
- Persist append-only order events; do not overwrite history.
- Use database constraints for valid state values and referential integrity.
- Idempotency protects submission retries; state-transition concurrency controls protect staff decisions.
- Emit notifications only from committed state transitions, through an outbox or equivalent reliable dispatch mechanism when notifications are enabled.
- Store timestamps in UTC and render in the configured branch/customer timezone.
- Never expose internal rejection notes or staff-only data in public order tracking.

## 9. Failure behavior

- Invalid quote/context/item: reject submission before order creation with a structured validation response.
- Duplicate submission: return the original outcome for the same idempotency key and payload.
- Conflicting idempotency reuse: reject as conflict.
- No eligible branch: fail closed; do not create an unassigned order.
- Staff lacks branch permission: deny mutation and audit security-relevant denial as appropriate.
- Stale review action: return conflict and refresh queue state.
- Kitchen must not receive an order as actionable preparation work before staff acceptance.
- Notification failure must not roll back a committed order or state transition; retry asynchronously if notification delivery is enabled.

## 10. Decisions still open

- D-19: cancellation and modification eligibility, cutoff, authority and refund handling.
- D-20: customer notification channels, consent and exact events.
- D-26: kitchen routing, acknowledgement, preparation workflow and operational roles.
- D-08 / D-11: payment timing, merchant/invoice issuer and settlement.
- Mode-specific completion evidence for dine-in, pickup and delivery.
- Whether rejection requires a reason code, free-text note, or both; customer-safe rejection messages.
- Staff queue assignment, escalation and pending-order timeout policy.
- Whether accepted orders can be modified and which staff role may approve modifications.

## 11. Acceptance criteria

1. Customer submission creates an order in `SUBMITTED`, never directly in `ACCEPTED`.
2. Pending orders appear only in the assigned branch's authorized review queue.
3. Only authorized branch staff can accept or reject.
4. Rejected orders cannot enter preparation.
5. Preparation cannot start before acceptance.
6. Two concurrent staff decisions cannot both succeed.
7. Every transition records actor/source, previous state, new state and timestamp.
8. QR, pickup and delivery orders follow the same staff acceptance rule.
9. Staff-assisted order entry does not bypass acceptance.
10. Order completion does not automatically close a dine-in table session.
11. Table-session closure does not mutate individual order states.
12. Idempotent submission retries do not create duplicate orders.
13. Public order status omits internal notes and staff-only data.
