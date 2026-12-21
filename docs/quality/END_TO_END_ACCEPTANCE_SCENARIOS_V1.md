# End-to-End Acceptance Scenarios — V1

## Test environment
Use isolated non-production data and synthetic identities. Never run destructive scenarios against production customer/order/payment data.

## Identity
1. Unauthenticated order submission is rejected.
2. Customer can access own profile/address only.
3. Customer A cannot access Customer B's order by changing IDs.
4. Expired/revoked session is rejected.

## Catalogue and checkout
5. Branch override wins over global price; no override uses global.
6. Tampered price/total is rejected or ignored.
7. Inactive item/option and invalid quantity prevent submission.
8. Stale quote requires refresh.
9. Same idempotency key/payload creates one order; changed payload conflicts.

## Review and kitchen
10. Every submission is pending staff review.
11. Authorized branch staff can accept/reject; unauthorized role cannot.
12. Accepted order appears automatically in exactly one branch queue.
13. Kitchen transitions ACCEPTED → PREPARING → READY.
14. Kitchen staff cannot confirm customer handover by default.

## Dine-in
15. QR context is bound to branch/table.
16. First accepted dine-in order creates one active session.
17. Concurrent accepted orders append to one session.
18. Session closure is authorized and idempotent.

## Pickup and delivery
19. Pickup handover requires staff confirmation.
20. Only READY delivery orders can be assigned.
21. Offline rider cannot receive a new assignment; existing assignment remains visible.
22. Reassignment revokes previous rider access.
23. Delivery completion is idempotent and auditable.

## Resilience and security
24. Transaction rollback leaves no partial order/line/event.
25. Outbox provider failure does not lose event.
26. Duplicate outbox processing does not duplicate logical notification.
27. Realtime reconnect restores canonical state.
28. Cross-branch staff/rider access is denied.
29. Error responses expose no stack traces or secrets.

## Evidence
Record scenario ID, environment, build/commit, fixture IDs, expected/actual result, trace/log reference and pass/fail. Acceptance claims require executed evidence.