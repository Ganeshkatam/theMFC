# MFC V1 — Deployment and Environment Strategy

**Status:** Proposed deployment contract. **Scope:** Customer Website, Admin Dashboard, Rider App, shared API and PostgreSQL. **Change boundary:** Documentation only.

## 1. Deployment topology
MFC V1 is a modular monolith with three independently delivered clients and one shared backend: Customer Website, Admin Dashboard, Rider App, Shared API and PostgreSQL. Do not introduce microservices or separate databases per application in V1. Exact hosting providers and topology remain deployment decisions.

## 2. Environments
Maintain isolated development, staging and production environments. Each environment must have separate database credentials, session secrets, provider credentials and allowed origins. Production data must not be copied into development or staging.

Staging should mirror production schema and relevant configuration shape without requiring identical scale. Test migrations and release candidates in staging before production.

## 3. Configuration and secrets
- Validate required environment configuration at process startup.
- Separate public client configuration from server-only secrets.
- Never expose database credentials, session signing/encryption keys or provider secrets in browser bundles.
- Store secrets in the hosting platform's secret manager; do not commit environment files.
- Use least-privilege database credentials and rotate compromised or expired credentials.
- Reject wildcard or reflected credentialed CORS origins.
- Fail startup when mandatory security configuration is absent or invalid.

## 4. Database migration process
1. Review migration SQL and its rollback/recovery implications.
2. Validate on a clean database and a copy of the previous supported schema.
3. Check constraints, indexes, query plans and lock impact.
4. Back up production before a destructive or high-risk migration.
5. Apply migrations through the controlled release process, not from browser clients.
6. Verify schema version and critical constraints.
7. Deploy compatible API/client versions.
8. Remove obsolete schema only in a later release after compatibility is proven.

Migrations must be deterministic, versioned and safe to re-run only when explicitly designed as idempotent. Do not edit an already-applied migration; add a corrective migration.

## 5. Release sequence
- Confirm the target commit and migration set.
- Run CI quality gates.
- Deploy API changes that remain compatible with currently deployed clients.
- Apply additive database migrations in the approved order.
- Deploy customer, admin and rider clients.
- Run smoke tests for login, catalogue, quote, submit, staff acceptance, kitchen queue and mode-specific handover.
- Verify logs, error rates and outbox progress.
- Enable branch operations only after branch master data and permissions are verified.

Exact sequencing may change where a migration requires a coordinated release; document that exception before deployment.

## 6. Health and readiness
Expose separate liveness and readiness checks. Liveness indicates process health; readiness verifies database connectivity and required schema compatibility. Do not make a process appear ready when it cannot safely serve core requests.

Use bounded connection pools, request timeouts and graceful shutdown. Stop accepting new work before draining in-flight requests. Background workers must stop claiming new outbox records and safely release or expire claims.

## 7. Rollback and recovery
- Prefer forward-compatible rollback: revert application code while retaining additive schema.
- Do not automatically run destructive down migrations in production.
- For incompatible schema changes, use a documented expand/migrate/contract sequence.
- Restore from backup only under an approved incident procedure; validate restore integrity before reopening traffic.
- Preserve order and audit history during recovery.
- Record release SHA, migration version, operator, timestamps and outcome.

## 8. Operational safeguards
- Restrict production access and require named operator identities.
- Separate deployment permissions from branch operational roles.
- Protect administrative endpoints and dashboards with authentication and least privilege.
- Configure alerts for API failure, database unavailability, elevated 5xx, queue/outbox backlog and repeated authentication abuse.
- Document incident owner and escalation path before launch.

## 9. Unresolved deployment choices
Hosting providers, regions, domain topology, CI/CD platform, secret manager, database connection mode/pooler, backup schedule, retention, restore testing frequency, RPO/RTO, availability target and operational ownership. This document does not assume any provider or numeric SLA.