# End-to-End Acceptance Scenarios — V1

## Test environment
Use isolated non-production PostgreSQL databases (e.g. disposable local PG and CI `postgres:17.12-alpine`) under restricted `mfc_app_role` and synthetic identities. Never run destructive scenarios against production customer/order/payment data.

## Identity, cart & scope
1. Unauthenticated cart mutation and order submission are rejected (`401 CUSTOMER_AUTH_REQUIRED`).
2. Customer can access own profile, addresses, cart, orders and reservations only.
3. Customer A cannot access Customer B's order, cart or reservation (`404` / `403`).
4. Expired/revoked session and missing CSRF token on mutations are rejected.
5. Authenticated PostgreSQL cart preserves line quantities, pack-multiplier independence, unique product count vs total quantity, and optimistic concurrency (`409 CART_VERSION_CONFLICT`); zero `localStorage` fallback.
6. Only active V1 branches (`thagarapuvalasa`, `sangivalasa`) and 9 restaurant categories appear in customer APIs/UI; `pydibhimavaram` and all 8 deferred categories are excluded/blocked.

## Catalogue, offers and checkout
7. Branch override wins over global price; no override uses global; branch A override change does not alter branch B's version or catalogue.
8. Tampered price/total/discount is ignored or rejected; server calculates single non-stacking offers and coupons atomically.
9. Inactive/hidden item, invalid option or bad quantity prevents submission (`409` / `422`).
10. Stale quote requires refresh; live price change before submit charges authoritative database price.
11. Same customer-scoped idempotency key/payload replays one order; cross-account or changed-payload reuse returns `409 IDEMPOTENCY_KEY_CONFLICT` with zero data leak.
12. Targeted catalogue sync compares UTC and non-UTC offset microseconds accurately and prevents older failed polls from rolling back a newer cursor.

## Review and kitchen
13. Every submission starts as `SUBMITTED` (pending staff review).
14. Authorized branch staff can accept/reject; unauthorized role or cross-branch staff cannot.
15. Accepted order appears automatically in exactly one branch queue.
16. Kitchen transitions `ACCEPTED` → `PREPARING` → `READY`.
17. Kitchen staff cannot confirm customer handover by default.

## Dine-in (QR-code and staff-assisted ordering)
18. Valid QR resolves active V1 branch (`thagarapuvalasa` or `sangivalasa`), matching table and `OPEN` session; preserves context through login/verification redirects.
19. Excluded branch (`pydibhimavaram`), cross-branch table, inactive table and closed-session dine-in requests are rejected (`409` / `404`).
20. QR-code ordering and staff-assisted ordering share the identical authenticated quote, validation, pricing and order lifecycle pipeline.
21. First accepted dine-in order creates one active session; concurrent accepted orders append to one session.
22. Session closure is authorized, audited and idempotent.

## Pickup and delivery (MFC's own riders)
23. Pickup uses internal server-side branch assignment (hidden from customer payloads) and requires authorized staff handover confirmation.
24. Delivery requires serviceable address validation; only `READY` delivery orders can be assigned to MFC's own riders.
25. Offline or cross-branch rider cannot receive a new assignment; existing assignment remains visible.
26. Reassignment revokes previous rider access.
27. Delivery completion and COD collection are idempotent, audited and serialized against concurrent order rejection/cancellation (no active assignment, collected stop or paid flag on a rejected order).

## Table reservations (separate feature — not a fulfilment mode)
28. Availability check returns matching active tables and rejects excluded branch (`pydibhimavaram`, `409`).
29. Simultaneous overlapping reservation requests on the same table serialize via PostgreSQL `btree_gist` exclusion constraint (`201` / `409 TABLE_ALREADY_RESERVED`).
30. Cross-branch table assignment is rejected (`404 TABLE_NOT_FOUND`).
31. Staff lifecycle works end-to-end: `approve` → `reschedule` → `check_in` (atomically opening a real `OPEN` `dine_in_session`) → `complete` / `no_show`.
32. Customer cancellation succeeds on `PENDING` / `CONFIRMED` and is blocked on `CHECKED_IN` / `COMPLETED`.
33. `reservation_audit_logs` rejects `UPDATE`/`DELETE` under both `mfc_app_role` (`42501`) and superuser trigger.

## Resilience, browser UI and security
34. Transaction rollback leaves no partial order/line/event/cart clear.
35. Outbox provider failure does not lose event; duplicate processing does not duplicate logical notification.
36. Order tracking stops polling on terminal statuses (`COMPLETED`, `REJECTED`, `CANCELLED`, `DELIVERED`, `HANDED_OVER`).
37. Playwright desktop (`1440×900`) and mobile (`390×844`) journeys pass with zero horizontal overflow, DB-driven categories/combos, zero maroon/`#4A0E14` styling, deferred route 404 UI, QR validation and PostgreSQL cart reload persistence.
38. Cross-branch staff/rider access is denied; error responses expose no stack traces or secrets.

## Evidence
Record scenario ID, environment, build/commit, fixture IDs, expected/actual result, trace/log reference and pass/fail. Acceptance claims require executed evidence.
