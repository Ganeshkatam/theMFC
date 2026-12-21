# MFC Restaurant V1 — Kitchen Workflow

**Status:** Target workflow specification. Staff acceptance and one shared logical kitchen queue per branch are DECIDED. Queue acknowledgement, role permissions, ticket medium, sorting and handover remain OPEN. This document does not assume a particular physical kitchen layout, device, printer or staffing model.

## 1. Purpose and boundaries

The kitchen workflow begins only after an order has been accepted by authorized branch staff. It governs preparation visibility and state changes through READY. Customer handover/completion remains part of the fulfilment-mode workflow.

The workflow applies to dine-in, pickup and delivery orders. Dine-in orders remain separate orders even when grouped in one shared table session.

## 2. High-level flow

1. Customer or staff submits an order.
2. Server creates the order in SUBMITTED state.
3. Authorized branch staff accepts or rejects it.
4. Accepted order becomes eligible for the assigned branch's single shared kitchen queue.
5. Authorized kitchen/preparation staff view the order in that branch queue.
6. Authorized staff starts preparation, moving the order to PREPARING.
7. Staff marks the order READY when preparation is complete.
8. Fulfilment staff completes the appropriate handover under the dine-in, pickup or delivery workflow.

Rejected, cancelled or otherwise ineligible orders must not appear as actionable kitchen work.

## 3. Queue topology and scope

- Each branch has exactly one logical shared kitchen queue in V1.
- The queue includes accepted orders assigned to that branch across dine-in, pickup and delivery.
- No category-based routing, station assignment, station-specific queue, or per-device queue is part of V1.
- Branch queues are isolated. An order assigned to one branch must never appear in another branch's queue.
- The queue is a logical application concept. This decision does not imply a particular physical kitchen layout, staffing arrangement, screen, printer or ticketing device.
- An order remains one independently actionable queue entry. Multiple orders from the same dine-in table session must not be merged into one order or lose their individual references.
- A queue view may group or visually relate orders only if order-level identity, actions and audit history remain intact.

## 4. Queue entry and visibility

- SUBMITTED orders are pending staff review and are not actionable kitchen work.
- An order becomes eligible for the queue only after the successful ACCEPTED transition.
- REJECTED and CANCELLED orders are not actionable.
- Queue reads are restricted to authenticated staff with the appropriate assigned-branch kitchen/preparation permission.
- Queue records should expose only operationally necessary information: order reference, fulfilment mode, accepted item/options/quantities, relevant service-point or pickup/delivery context, and timestamps/elapsed time where supported.
- Kitchen roles must not receive unnecessary customer PII, payment secrets or internal review notes.
- Queue state is derived from durable server state. Client-only optimistic state is not authoritative.
- Refresh/reconnect must reconstruct the queue from PostgreSQL-backed state.
- Whether a staff member must explicitly acknowledge/claim an accepted order before preparation remains OPEN. The accepted order must nevertheless be represented in the branch queue.

## 5. Preparation state transitions

- Only ACCEPTED orders can transition to PREPARING.
- Only PREPARING orders can transition to READY.
- State changes require an authenticated actor with appropriate branch/operational permission.
- Every transition records actor, timestamp, previous state, new state and optional operational reason.
- Repeated or stale actions must not create duplicate events or overwrite a newer state.
- A READY order is not automatically COMPLETED. Handover confirmation is required by the applicable fulfilment workflow.
- Kitchen staff cannot accept/reject customer orders unless separately granted that role.
- No station-specific or category-specific state is introduced in V1.

## 6. Order and table-session separation

- Each order has its own order state, line snapshot and event history.
- Several dine-in orders may be attached to one active table session.
- Accepting, preparing or marking one order READY does not change sibling orders in that session.
- Kitchen queue may visually group orders by table/session only if each order remains individually actionable and auditable.
- Closing a table session does not automatically mark its orders READY or COMPLETED.
- Ticket presentation may aggregate information only after an approved display/print model; aggregation must not destroy order-level identity.

## 7. Exceptions

The system must safely handle:

- Item unavailable after submission but before acceptance.
- Order rejected before kitchen work begins.
- Order cancelled under an approved policy.
- Staff attempts to start preparation before acceptance.
- Concurrent PREPARING/READY actions.
- Branch temporarily stops accepting or preparing orders.
- Kitchen display/network interruption and reconnection.
- Order modification after acceptance, if that capability is approved.
- Partial preparation or an item-level issue, if that capability is approved.

Do not invent substitution, partial cancellation, item-level status or re-routing behavior. These require explicit policy and data-model decisions.

## 8. Reliability, security and audit

- Kitchen queue reads are branch- and role-authorized.
- Every mutation is authorized server-side; UI visibility is not an access-control boundary.
- State transitions use database transactions and expected-state checks.
- Append-only order events provide an audit trail.
- Durable order state is stored in PostgreSQL; transient screen state is not authoritative.
- Reconnect/reload reconstructs work from server state.
- Notification/alert delivery failure must not lose the underlying order or transition.
- Logs must avoid unnecessary customer PII and secrets.
- Kitchen actions must be attributable to individual staff accounts, not shared unaudited identities.
- Queue pagination/refresh must use deterministic ordering and stable cursors once a sort policy is approved; do not rely on client array position as an identifier.

## 9. Decisions still required

1. Does kitchen staff explicitly acknowledge/claim an accepted order, or does it enter the preparation queue automatically with no acknowledgement step?
2. Which staff roles can accept/reject, start preparation, mark ready and complete handover?
3. Are kitchen tickets displayed on a screen, printed, or both?
4. What queue sort/priority policy applies (for example, acceptance time, promised time or an authorized priority override)?
5. Are item-level preparation statuses required, or is order-level PREPARING/READY sufficient?
6. How are out-of-stock discoveries, substitutions and partial fulfilment handled?
7. What is the branch-level emergency pause/stop-accepting process, and what happens to already accepted queue entries?
8. What customer notifications are emitted at ACCEPTED, PREPARING and READY, if any?
9. What mode-specific handover action moves READY to COMPLETED?

## 10. Acceptance criteria

1. SUBMITTED orders never appear as actionable kitchen work.
2. REJECTED and CANCELLED orders cannot start preparation.
3. ACCEPTED orders appear in exactly one logical queue: the queue for their assigned branch.
4. The branch queue contains accepted dine-in, pickup and delivery orders.
5. No category/station routing is required or applied in V1.
6. Authorized staff cannot read or mutate another branch's kitchen queue.
7. PREPARING can only follow ACCEPTED.
8. READY can only follow PREPARING.
9. READY does not automatically imply COMPLETED.
10. Each order retains independent state even when multiple dine-in orders share a table session.
11. Concurrent state changes have one valid winner and stale requests return conflict.
12. Reconnect/reload reconstructs current work from PostgreSQL-backed state.
13. Every kitchen transition is auditable.
14. The specification does not assume a physical kitchen layout, printer or station.

## 5.1 Three operational roles and queue acknowledgement

- **Branch Manager:** review, accept/reject submitted orders; view branch operations; manage branch staff assignments/permissions where authorized; perform audited branch-level overrides.
- **Order & Handover Staff:** create staff-assisted orders; accept/reject only with explicit order-review permission; view operational order details; confirm dine-in, pickup and delivery handovers.
- **Kitchen Staff:** read accepted orders in the assigned branch queue; transition ACCEPTED → PREPARING → READY. No acceptance/rejection or customer handover permission by default.
- Handover is combined with Order & Handover Staff; no separate Handover Staff role exists.
- Branch Manager does not automatically inherit kitchen transition permissions.
- Platform-wide identity/security administration is separate from the three branch operational roles.
- Role assignments are branch-scoped and every permission is checked server-side.
- Successful acceptance automatically adds the order to the assigned branch queue. No acknowledgement/claim state or action is required.
- Queue visibility does not mean preparation has started; Kitchen Staff starts work with ACCEPTED → PREPARING.
