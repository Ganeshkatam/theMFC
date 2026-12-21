# Cancellation and Refund Policy — V1

## Status
Framework only. It does not approve customer entitlements, deadlines or refund promises. Business/legal approval is required before enabling cancellation/refund behavior.

## Separate state dimensions
Order fulfilment and payment states are independent. Cancellation does not prove payment reversal; refund does not prove kitchen or delivery work has stopped.

## Required decisions
Define customer eligibility by order state/mode, immediate versus staff review, preparation cut-off, branch-manager override, dine-in session treatment, pickup/delivery after READY or rider assignment, partial cancellation/substitution, refund amount/method/timeline/fees, cash/UPI reversal and escalation ownership.

## Safe technical behavior
Reject unapproved transitions. Use idempotent requests, durable audit events, actor/reason/time, order version checks and transactional concurrency controls. Never delete order or financial history. Preserve immutable snapshots. Reconcile provider status before declaring online refunds complete in a later release.

## Proposed workflow (approval required)
Customer requests cancellation → server validates policy/state → immediate outcome or staff decision → operational queue/assignment updated transactionally → payment handling initiated separately → customer receives confirmed outcome.

## Acceptance criteria
Concurrent acceptance/cancellation cannot both succeed inconsistently; repeated requests return same logical result; unauthorized overrides fail; all overrides are audited; financial status is not inferred from order status.

## Release gate
Do not enable cancellation/refunds until state matrix, authority, financial treatment and customer messaging are approved.