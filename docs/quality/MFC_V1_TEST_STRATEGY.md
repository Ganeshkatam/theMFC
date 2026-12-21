# MFC V1 — Test Strategy and Quality Gates

**Status:** Proposed verification plan. **Scope:** Customer Website, Admin Dashboard, Rider App, API and PostgreSQL. **Change boundary:** Documentation only.

## 1. Quality objective
Prove that approved customer and branch workflows work end-to-end while protecting order ownership, branch isolation, financial correctness and concurrency invariants. Passing unit tests alone is not release evidence.

## 2. Test layers
| Layer | Coverage |
|---|---|
| Unit | Price resolution, validation, state-transition policy, permission evaluation and pure domain rules |
| Repository/integration | SQL constraints, transaction boundaries, locking, idempotency, ownership and branch predicates |
| API contract | Request/response schemas, error codes, authentication, authorization and pagination |
| Application integration | Customer Website, Admin Dashboard and Rider App against the same API contract |
| End-to-end | Full ordering, acceptance, kitchen, handover, dine-in and delivery journeys |
| Security | Cross-actor isolation, CSRF/CORS, abuse controls, QR capability and secret handling |
| Resilience | Retry, timeout, provider failure, outbox recovery and database interruption |
| Accessibility/usability | Keyboard operation, semantic controls, responsive behavior and understandable errors |

## 3. Critical business scenarios
### Customer ordering
- Authenticated customer creates a quote and submits a valid order.
- Unauthenticated customer cannot submit.
- Customer cannot alter price, branch, actor or state by request manipulation.
- Invalid, unavailable or stale catalogue data blocks submission.
- Duplicate submit with same key creates one order; changed payload with same key conflicts.
- Customer A cannot read or mutate Customer B's order.

### Branch operations
- Each branch sees only its own orders, queue, tables and riders.
- Staff role permissions match the approved three role groups.
- Staff cannot use a client-supplied branch ID to expand scope.
- Every submitted order requires staff acceptance or rejection.
- Rejected orders never enter kitchen work.

### Kitchen and dine-in
- Acceptance creates exactly one queue item.
- Kitchen transitions only ACCEPTED → PREPARING → READY.
- Kitchen staff cannot accept/reject or confirm handover by default.
- Concurrent first accepted orders for one table create one active table session.
- Later accepted dine-in orders append to that session.
- QR access does not expose other orders or customer PII.
- Closing a session blocks subsequent attachment according to approved session policy.

### Delivery
- Only READY delivery orders can be assigned.
- Only eligible Online branch riders can receive new assignments.
- Rider can view only own assigned deliveries.
- Offline transition does not erase current assignments.
- Concurrent assignment attempts cannot create conflicting active assignments.
- Delivery completion requires approved handover evidence.

## 4. Boundary and negative tests
Test zero, minimum, maximum and over-maximum quantities; empty carts; duplicate item lines; invalid option combinations; malformed UUIDs; unknown fields; oversized strings and payloads; invalid enum values; expired quotes; stale state versions; missing idempotency keys; duplicate keys; cross-branch identifiers; revoked sessions; invalid/revoked QR tokens; and database uniqueness conflicts.

Money tests must cover paise precision, rounding rules once approved, zero/negative values, large totals and branch price override precedence. Do not assume tax, discount or delivery-fee rules before approval.

## 5. Concurrency and fault injection
- Run duplicate requests from separate API instances.
- Race order acceptance against other state changes.
- Race table-session creation.
- Race rider availability changes against assignment.
- Simulate lost responses after successful commits.
- Crash outbox worker before send, after send and before attempt acknowledgement.
- Interrupt database connections during transactions.
- Verify rollback leaves no partial state and retry does not duplicate effects.

## 6. Test data and isolation
Use synthetic fixtures only. Never copy production customer PII into test environments. Create explicit customer, staff-role, branch, rider, table, catalogue and order fixtures. Reset data deterministically between tests. Tests must not depend on execution order or shared mutable external accounts.

## 7. CI quality gates
Required before merge:
- Type checking and linting.
- Unit and repository integration suites.
- API contract tests.
- Migration validation against a clean database and an upgrade from the supported previous schema.
- Security regression tests for ownership and branch isolation.
- Build verification for all three applications and the shared API.

Required before production release:
- Full critical-path end-to-end suite.
- Cross-branch and cross-customer authorization suite.
- Concurrency/idempotency suite.
- Backup restore and deployment rollback rehearsal.
- Secret and dependency vulnerability scans.
- Manual operational acceptance by branch roles.

## 8. Defect severity
- **Blocker:** data exposure, unauthorized mutation, duplicate financial/order effect, cross-branch leakage or unrecoverable order loss.
- **Critical:** core ordering/acceptance/kitchen/delivery path unavailable with no safe workaround.
- **Major:** important workflow degraded with safe workaround.
- **Minor:** cosmetic or low-impact issue without data/security/workflow impact.

No blocker or critical defect may remain open at release. Severity does not replace documented risk acceptance.

## 9. Evidence
Every release candidate should retain commit SHA, migration version, test run links/results, security scan result, unresolved defect list, rollback evidence and acceptance sign-off. A test that was not executed must be marked NOT RUN, not PASS.