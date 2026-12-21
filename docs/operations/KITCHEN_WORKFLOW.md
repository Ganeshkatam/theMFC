# MFC Restaurant V1 — Kitchen Workflow

**Status:** Target workflow specification. Staff acceptance is DECIDED. Kitchen routing topology, station configuration, acknowledgement policy and role details remain OPEN under D-26. This document does not assume a particular kitchen layout, device, printer or staffing model.

## 1. Purpose and boundaries

The kitchen workflow begins only after an order has been accepted by authorized branch staff. It governs preparation visibility and state changes through READY. Customer handover/completion remains part of the fulfilment-mode workflow.

The workflow applies to dine-in, pickup and delivery orders. Dine-in orders remain separate orders even when grouped in one shared table session.

## 2. High-level flow

1. Customer or staff submits an order.
2. Server creates the order in SUBMITTED state.
3. Authorized branch staff accepts or rejects it.
4. Accepted order becomes eligible for kitchen/preparation work.
5. Kitchen/preparation staff see the accepted work for their branch.
6. Authorized staff starts preparation, moving the order to PREPARING.
7. Staff marks the order READY when preparation is complete.
8. Fulfilment staff completes the appropriate handover under the dine-in, pickup or delivery workflow.

Rejected, cancelled or otherwise ineligible orders must not appear as actionable kitchen work.

## 3. Kitchen work queue

The branch work queue must:

- Scope orders to the staff member's authorized branch and role.
- Clearly distinguish pending staff review from accepted kitchen work.
- Show order reference, fulfilment mode, accepted items/options/quantities, relevant service-point or pickup/delivery context, and elapsed time where supported.
- Display dine-in table/service-point and session context without merging separate order identities.
- Avoid exposing unnecessary customer PII to kitchen roles.
- Reflect committed server state, not optimistic client-only state.
- Support refresh/reconnect without losing durable order state.
- Make stale or concurrently changed orders visibly refreshable.

Exact queue grouping, sorting, priority, sound alerts and screen/device layout remain OPEN.

## 4. Preparation state transitions

- Only ACCEPTED orders can transition to PREPARING.
- Only PREPARING orders can transition to READY.
- State changes require an authenticated actor with appropriate branch/operational permission.
- Every transition records actor, timestamp, previous state, new state and optional operational reason.
- Repeated or stale actions must not create duplicate events or overwrite a newer state.
- A READY order is not automatically COMPLETED. Handover confirmation is required by the applicable fulfilment workflow.
- Kitchen staff cannot accept/reject customer orders unless separately granted that role.

## 5. Order and table-session separation

- Each order has its own order state, line snapshot and event history.
- Several dine-in orders may be attached to one active table session.
- Accepting, preparing or marking one order READY does not change sibling orders in that session.
- Kitchen queue may visually group orders by table/session only if each order remains individually actionable and auditable.
- Closing a table session does not automatically mark its orders READY or COMPLETED.
- A kitchen ticket may aggregate presentation only after an approved routing/printing model; aggregation must not destroy order-level identity.

## 6. Exceptions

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

## 7. Reliability, security and audit

- Kitchen queue reads are branch- and role-authorized.
- Every mutation is authorized server-side; UI visibility is not an access-control boundary.
- State transitions use database transactions and expected-state checks.
- Append-only order events provide an audit trail.
- Durable order state is stored in PostgreSQL; transient screen state is not authoritative.
- Reconnect/reload reconstructs work from server state.
- Notification/alert delivery failure must not lose the underlying order or transition.
- Logs must avoid unnecessary customer PII and secrets.
- Kitchen actions must be attributable to individual staff accounts, not shared unaudited identities.

## 8. Decisions still required

1. D-26: Is each branch served by one shared kitchen queue, multiple preparation stations, or a category/item-routed model?
2. Does kitchen staff explicitly acknowledge an accepted order, or does it enter the preparation queue automatically?
3. Which staff roles can accept/reject, start preparation, mark ready and complete handover?
4. Are kitchen tickets displayed on a screen, printed, or both?
5. How should queue priority and sorting work?
6. Are item-level preparation statuses required, or is order-level PREPARING/READY sufficient?
7. How are out-of-stock discoveries, substitutions and partial fulfilment handled?
8. What is the branch-level emergency pause/stop-accepting process?
9. What customer notifications are emitted at ACCEPTED, PREPARING and READY, if any?

## 9. Acceptance criteria

1. SUBMITTED orders never appear as actionable kitchen work.
2. REJECTED and CANCELLED orders cannot start preparation.
3. ACCEPTED orders become visible only to authorized staff for the assigned branch.
4. PREPARING can only follow ACCEPTED.
5. READY can only follow PREPARING.
6. READY does not automatically imply COMPLETED.
7. Each order retains independent state even when multiple dine-in orders share a table session.
8. Unauthorized or cross-branch staff cannot view or mutate kitchen work.
9. Concurrent state changes have one valid winner and stale requests return conflict.
10. Reconnect/reload reconstructs current work from PostgreSQL-backed state.
11. Every kitchen transition is auditable.
12. No specific kitchen topology, printer or station is assumed before D-26 is decided.
