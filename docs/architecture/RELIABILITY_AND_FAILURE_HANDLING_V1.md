# MFC V1 — Reliability and Failure-Handling Specification

**Status:** Proposed implementation contract. **Scope:** Shared API, PostgreSQL, notification outbox and three client applications. **Change boundary:** Documentation only.

## 1. Reliability principles
PostgreSQL is the source of truth. A successful business response means the required transaction committed. Client state, realtime delivery and notifications are projections and must be recoverable from durable records. Never report success before commit.

## 2. Transaction invariants
- One business mutation executes in one database transaction.
- Required state, event history, assignment/session records and outbox intent commit atomically.
- No network calls to notification or payment providers occur while holding a database transaction open.
- Use database constraints, conditional updates and row locks for cross-instance correctness.
- Define consistent lock ordering and bounded statement/lock timeouts.
- Retry only transient failures and only for idempotent operations.
- Do not use process-local memory as the authority for idempotency, availability or workflow state.

## 3. Order lifecycle recovery
Canonical flow: SUBMITTED → ACCEPTED → PREPARING → READY → COMPLETED. REJECTED and policy-approved CANCELLED are terminal outcomes.
- If submission fails before commit, no partial order or line records remain.
- If the commit succeeds but the response is lost, a retry with the same idempotency key returns the original order after ownership verification.
- Acceptance and kitchen-ticket creation are atomic. A queue display outage must not lose accepted work.
- Kitchen transitions append events in the same transaction as the state update.
- READY is not completion. Handover confirmation is a separate guarded mutation.
- Reject invalid or stale transitions with a stable conflict response.

## 4. Dine-in session concurrency
- Enforce one active session per table with a database uniqueness constraint.
- The first accepted dine-in order creates the active session; later accepted orders attach to it.
- Concurrent first orders must converge on one session. Handle uniqueness conflicts by safely re-reading the active session.
- Session closure is an authorized, audited operation. It must prevent new orders from attaching after closure.
- A session is not created by quote creation or unaccepted submission.

## 5. Delivery assignment reliability
- Only READY delivery orders are eligible for manual assignment.
- Assignment verifies branch, rider eligibility, rider Online state and absence of an active conflicting assignment.
- Lock or conditionally update the order/rider guard and persist assignment plus audit event atomically.
- Rider going Offline blocks new assignments but does not silently cancel existing assignments.
- Reassignment and failed-delivery policies remain open; do not implement guessed transitions.
- Duplicate assignment requests must resolve deterministically through idempotency and database constraints.

## 6. Notification outbox
- Write notification intent in the same transaction as the business event.
- A worker claims pending records safely, sends outside the transaction and records attempts.
- Delivery is at-least-once; consumers/providers must tolerate duplicates through stable event identifiers.
- Use bounded retry with backoff and a terminal failure/dead-letter state.
- Notification failure never rolls back an already committed order transition.
- Staff can recover queue work by reading the authoritative branch queue; notifications are not the queue source of truth.
- Provider, channels, consent and notification templates remain product decisions.

## 7. Client and network failure behavior
| Failure | Required behavior |
|---|---|
| Request timeout | Client shows unknown/pending result; retry with same idempotency key |
| 401 | Clear invalid session state and require re-authentication |
| 403/404 | Do not reveal unauthorized resource details |
| 409 | Refresh authoritative resource state; do not blindly retry mutation |
| 429 | Respect Retry-After and avoid retry storms |
| 5xx/network loss | Preserve user input where safe; retry only idempotent operations |
| Realtime/display outage | Re-fetch from API; durable DB state remains authoritative |
| Provider outage | Record outbox attempt and retry asynchronously |

## 8. Database and deployment failures
- Use managed PostgreSQL backups and verify restore procedures before launch.
- Keep schema migrations versioned and forward-compatible with deployed application versions.
- Avoid destructive schema changes in the same release that removes old application compatibility.
- Use readiness checks for database connectivity and required schema version.
- Apply bounded connection pools and timeouts; fail fast when the database is unavailable.
- Never silently fall back to stale or fabricated order, price or payment data.

## 9. Recovery and operational runbooks
Prepare runbooks for database unavailable, elevated API errors, stuck outbox, missing kitchen queue display, failed rider assignment, deployment rollback and suspected credential compromise. Each runbook must identify detection signal, safe containment, authoritative state check, recovery action and escalation owner.

RPO, RTO, backup schedule, retention, availability target and on-call ownership are not yet approved. Do not publish numeric commitments until selected.

## 10. Reliability tests
- Concurrent duplicate order submission.
- Commit-success/response-loss retry.
- Concurrent first dine-in orders for one table.
- Concurrent acceptance and cancellation attempts.
- Concurrent rider assignment attempts.
- Rider Offline transition racing with assignment.
- Outbox worker crash before and after provider send.
- Database disconnect during each transaction boundary.
- Migration compatibility and rollback rehearsal.
- Recovery from queue projection/display outage.

## 11. Open decisions
Cancellation and modification policy; rider acceptance/decline and reassignment; failed-delivery handling; notification providers/channels; backup and restore targets; RPO/RTO; operational support ownership; service-level objectives.