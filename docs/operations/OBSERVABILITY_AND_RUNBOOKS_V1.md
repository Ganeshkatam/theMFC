# MFC V1 — Observability and Operational Runbooks

**Status:** Proposed operational contract. **Scope:** Shared API, PostgreSQL, background workers and three client applications. **Change boundary:** Documentation only.

## 1. Observability goals
Operators must be able to answer: Is ordering available? Are submitted orders reaching branch staff? Are accepted orders visible to the kitchen? Are delivery assignments progressing? Are notifications delayed? Is one branch affected or the whole platform?

PostgreSQL remains authoritative. Dashboards and alerts must not become alternate sources of business truth.

## 2. Structured logging
Emit structured logs with timestamp, severity, environment, service, request ID, trace/correlation ID, route template, duration, result code and safe actor/branch references where justified.

Never log passwords, raw session tokens, QR tokens, authorization headers, payment secrets, full addresses or unnecessary contact details. Redact request bodies by default. Do not return stack traces or SQL details to clients.

## 3. Metrics
- HTTP request count, latency distribution and status-code rate by route class.
- Authentication success/failure and rate-limit events.
- Database pool saturation, connection failures, query latency and transaction conflicts.
- Order submissions, accept/reject transitions and transition conflicts.
- Age/count of SUBMITTED orders awaiting staff review, by branch.
- Age/count of accepted orders awaiting kitchen progress, by branch.
- READY delivery orders awaiting assignment, by branch.
- Online rider counts by branch, without exposing rider PII in broad dashboards.
- Outbox pending count, oldest pending age, retry count and terminal failures.
- Client/API error rates and deployment version.

Do not create metrics with unbounded customer/order IDs as labels.

## 4. Tracing and correlation
Propagate a generated request ID across client request, API logs, database operation metadata where supported, outbox event and provider attempt. A single order workflow should be traceable without placing PII or credentials in trace attributes.

## 5. Alerts
Define thresholds only after baseline traffic and operational capacity are measured. Required alert categories:
- API unavailable or sustained elevated 5xx.
- Database unavailable, pool exhaustion or sustained transaction failures.
- Sudden rise in authentication abuse or rate-limit events.
- Submitted-order review backlog beyond the approved operational threshold.
- Kitchen queue projection/display unavailable or stale.
- READY delivery backlog or no eligible Online rider.
- Outbox backlog growth or oldest event exceeding the approved delivery target.
- Backup/restore job failure and unexpected deployment health regression.

Thresholds, recipients and hours of coverage remain to be approved.

## 6. Branch operations dashboard
The Admin Dashboard should expose operational queues scoped to authenticated staff branch grants. Show pending review, accepted/kitchen work, READY orders awaiting handover and delivery assignment status. Do not aggregate across branches unless the actor has explicitly authorized platform-level reporting permission.

## 7. Runbook — Database unavailable
1. Confirm readiness failure and database provider status.
2. Stop retry storms; preserve bounded client retry behavior.
3. Do not accept new order mutations when commit cannot be guaranteed.
4. Check connection saturation, network/TLS and credential rotation events.
5. Restore connectivity and verify schema compatibility.
6. Reconcile uncertain client requests through idempotency records.
7. Confirm branch queues and outbox resume from durable state.

## 8. Runbook — Submitted orders not reviewed
1. Check authoritative SUBMITTED orders in the affected branch.
2. Verify staff session, branch grants and dashboard/API health.
3. Confirm orders are not rejected or cancelled.
4. Restore branch queue access; refresh from API.
5. Escalate operational backlog to the Branch Manager.
6. Do not auto-accept orders or move them to kitchen state.

## 9. Runbook — Kitchen queue appears empty or stale
1. Verify accepted orders in PostgreSQL for the branch.
2. Check branch-scoped queue query and API response.
3. Check client connectivity and refresh from the authoritative API.
4. Confirm acceptance transaction and kitchen ticket consistency.
5. Repair projection/display only from durable order state; never fabricate tickets.

## 10. Runbook — Outbox backlog
1. Inspect oldest pending event, attempts and worker health.
2. Check provider availability and credentials without exposing secrets.
3. Confirm worker claim lease and duplicate-delivery protections.
4. Resume bounded retries or quarantine terminal failures.
5. Verify delivery status and preserve event history.
6. Do not reverse committed order state because notification delivery failed.

## 11. Runbook — Suspected account or credential compromise
1. Revoke affected sessions and credentials.
2. Restrict suspicious access and preserve security audit records.
3. Rotate relevant secrets through the approved secret manager.
4. Review affected customer, branch, rider and order access.
5. Notify affected parties only under the approved incident/notification policy.
6. Document scope, containment, recovery and follow-up controls.

## 12. Operational decisions still required
Metric thresholds, alert routing, on-call coverage, incident severity policy, customer communication process, log retention, trace retention, notification delivery targets, backup monitoring and named runbook owners.