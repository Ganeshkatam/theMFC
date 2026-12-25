# MFC Restaurant V1 — Single Kitchen Queue Specification

**Status:** Routing topology DECIDED. This specification defines the logical queue contract; physical ticket delivery and several operating policies remain OPEN.

## 1. Decision

Each MFC branch has one logical shared kitchen queue in V1. Every accepted order assigned to that branch enters that queue, regardless of fulfilment mode. V1 does not route orders by category, item, preparation station or kitchen device.

The two active V1 branches (**Thagarapuvalasa** and **Sangivalasa**; **Pydibhimavaram** excluded) have independent queues. A queue is a logical application boundary, not a statement about the physical kitchen layout.

## 2. Queue membership

| Order state | Queue treatment |
|---|---|
| SUBMITTED | Pending staff review; not actionable kitchen work |
| ACCEPTED | Eligible and visible in assigned branch queue |
| REJECTED | Not actionable; retain audit history |
| PREPARING | Remains in queue as active preparation work |
| READY | Remains visible for fulfilment handover until policy defines removal/archive behavior |
| COMPLETED | No longer active work; retain order history |
| CANCELLED | Not actionable; retain audit history |

Queue membership must be derived from authoritative order state. The exact READY/completed display grouping is a presentation decision, not a change to the order lifecycle.

## 3. Queue entry identity

- One order creates one independently actionable queue entry.
- Queue entry identity is the durable order identity, not the customer session, table session, line item or UI list position.
- Dine-in orders sharing a table session remain separate queue entries.
- The queue entry references the immutable order-line snapshot, including item, configured options and quantity.
- No item-to-station mapping or station assignment is stored for V1.

## 4. Branch and role isolation

- An order appears only in the queue for its persisted assigned branch.
- Staff must be authenticated and authorized for that branch and the requested operation.
- Server-side authorization applies to list, detail and mutation operations.
- A branch switch in the client cannot widen access.
- Kitchen/preparation views expose minimum operational data and omit unnecessary customer PII, payment secrets and internal review notes.
- Staff actions are attributable to an individual actor.

## 5. Supported operations

The queue must support the following domain capabilities, subject to role policy:

1. Read the branch's accepted/active preparation work.
2. Open an individual order's preparation details.
3. Transition ACCEPTED to PREPARING.
4. Transition PREPARING to READY.
5. Refresh/reload from durable state.
6. Preserve event history and actor attribution.

Acceptance/rejection remains a separate staff review capability. READY-to-COMPLETED handover is not a kitchen queue transition and must be specified in the fulfilment workflow.

## 6. Consistency and concurrency

- State changes are database-transactional and conditional on the expected current state.
- Concurrent attempts cannot produce two successful conflicting transitions.
- Stale clients receive a conflict and must refresh.
- Repeated requests are safe against duplicate event creation.
- Queue reads use deterministic ordering and pagination after the ordering policy is approved.
- Reconnect reconstructs state from PostgreSQL; local UI state is never authoritative.
- Queue notification or display failure must not lose an order or its state transition.

## 7. Not included in V1

- Category-based or item-based kitchen routing.
- Multiple preparation station queues.
- Per-device queues.
- Automatic splitting of one order into multiple tickets/queues.
- Item-level preparation state machine.
- Physical printer, kitchen display system or hardware selection.
- Priority override rules or promised-time scheduling.
- Automatic customer messaging.

## 8. Remaining decisions

| Topic | Required decision |
|---|---|
| Acknowledgement | Does accepted work enter the actionable queue immediately, or must staff acknowledge/claim it first? |
| Roles | Which roles can accept/reject, start preparation, mark READY and complete handover? |
| Ticket medium | Screen, printer, both, or another approved staff interface? |
| Ordering | FIFO by acceptance time, promised-time ordering, or another explicit priority policy? |
| READY handling | Separate ready-for-handover view or same queue with a distinct state? |
| Item-level work | Is order-level PREPARING/READY sufficient for all V1 menu items? |
| Exceptions | How are unavailable items, substitutions, partial fulfilment and cancellation handled? |
| Pause | How does a branch pause new acceptance/preparation without losing already accepted work? |
| Handover | What evidence/action completes dine-in service, pickup collection and delivery handover? |

## 9. Testable acceptance criteria

1. An accepted order is present in exactly one queue, matching its assigned branch.
2. Accepted dine-in, pickup and delivery orders use the same branch queue contract.
3. A submitted order is not actionable kitchen work.
4. Rejected/cancelled orders cannot transition to PREPARING.
5. No category/station routing is applied.
6. A user authorized for Branch A cannot read or mutate Branch B's queue.
7. A table session with multiple orders produces multiple independently actionable order entries.
8. Concurrent transition attempts yield one valid state transition and a conflict for stale attempts.
9. Refresh/reconnect reproduces the same authoritative queue membership.
10. Queue and transition events preserve actor and timestamp audit data.

## 10. Approved role and acknowledgement decisions

- V1 has exactly three branch operational role groups: Branch Manager, Order & Handover Staff, and Kitchen Staff. The detailed permission matrix is in D-28 of OPEN_DECISIONS.md.
- Successful acceptance immediately makes the order visible in its assigned branch queue.
- No separate acknowledge/claim action or order state exists.
- Kitchen Staff starts preparation by transitioning ACCEPTED → PREPARING.
- Platform-wide identity/security administration is outside the three branch operational roles and does not automatically grant cross-branch operational access.
