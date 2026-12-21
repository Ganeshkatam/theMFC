# MFC V1 — Security and Authorization Specification

**Status:** Proposed implementation contract. **Scope:** Customer Website, Admin Dashboard, Rider App and shared API. **Change boundary:** Documentation only.

## 1. Security objectives
Protect customer and staff identities, order ownership, branch isolation, dine-in QR capabilities, rider assignments and payment/collection records. Enforce authorization in the API and database, not through client visibility. Fail closed when identity, branch scope or policy cannot be established.

## 2. Trust boundaries
- Browser and mobile clients are untrusted. Never accept role, customer identity, rider identity, price, order state or branch authority from client claims without server-side resolution.
- The API is the sole application boundary for business mutations. Clients must not hold database credentials.
- PostgreSQL is authoritative for identities, grants, branch scope, order state and audit history.
- External notification/payment services are untrusted integration boundaries. Verify callbacks and treat provider responses as input, not truth.
- Staff permissions are branch-scoped. A branch identifier selects a resource; it does not grant access.

## 3. Authentication and sessions
- Maintain distinct customer, staff and rider identity/session scopes.
- Browser sessions use Secure, HttpOnly, SameSite cookies with CSRF protection for state-changing requests and a strict origin allowlist.
- Rider sessions use revocable credentials stored in platform-secure storage; no embedded long-lived application secret.
- Store only cryptographic hashes of opaque session tokens. Rotate session identifiers after login and privilege changes; support expiry, logout and revocation.
- Enforce shared, atomic authentication rate limits. Do not rely on process-local counters.
- Password hashing parameters, recovery and verification channels must be selected in a separate implementation decision; never invent them in the client.
- Return generic authentication failures where detailed errors would enable account enumeration.

## 4. Authorization matrix
| Actor | Permitted scope |
|---|---|
| Customer | Own profile, quotes and orders; no access by guessed order ID |
| Branch Manager | Explicitly assigned branch operations, order review and permitted audited overrides |
| Order & Handover Staff | Explicitly assigned branch; staff-assisted orders and permitted handovers; review only when granted |
| Kitchen Staff | Explicitly assigned branch; accepted queue and PREPARING/READY transitions |
| Rider | Own profile, availability and assigned delivery work |
| Platform security administrator | Identity/security administration; not an implicit cross-branch operational role |

Resolve actor and grants from persisted session-linked records on every protected request. Check both role and resource branch. Use non-disclosing 404 responses where a 403 would reveal another branch's resource existence. Never rely on hidden UI controls.

## 5. Resource and branch isolation
- Every order has exactly one customer and one branch.
- Customer reads and mutations must include ownership predicates in database queries.
- Staff reads and mutations must include authorized branch scope in the query/transaction.
- Kitchen queue queries must be branch-scoped and include accepted actionable work only.
- Rider queries must be scoped to the authenticated rider and valid assignment history.
- Validate branch consistency across order, table, session, rider and assignment foreign keys.
- Never trust a submitted branch ID as authorization or silently reassign an order.

## 6. Dine-in QR security
- QR values are opaque, high-entropy capabilities; persist only token hashes.
- Resolve a QR token to a table and branch server-side. Do not encode customer PII or privileged credentials in the QR.
- Support revocation and replacement. Rate-limit invalid resolution attempts.
- QR possession permits table-context initiation only; it must not expose other table orders, customer details, staff controls or session closure.
- Enforce one active session per table through a database uniqueness invariant.

## 7. Input, abuse and API controls
- Validate type, length, format, range, enum and cross-field invariants at the API boundary.
- Reject unknown mutation fields. Apply request-body, pagination and timeout bounds.
- Use parameterized SQL and allowlisted sort/filter fields.
- Apply shared rate limits to login, recovery, QR resolution, quote, order submission and public tracking.
- Prevent mass assignment: clients cannot set status, actor IDs, branch authorization, calculated totals or audit fields.
- Return stable error codes and safe messages; never expose stack traces, SQL, secrets or provider payloads.

## 8. Idempotency and replay
- Require idempotency keys for order submission and other retry-sensitive mutations.
- Scope keys to authenticated actor and operation; store request fingerprint and result reference.
- Same key + same fingerprint returns the original result only after ownership authorization.
- Same key + different fingerprint returns a conflict.
- Use unique constraints and transactions; an in-memory map is not sufficient.
- Provider callbacks and outbox deliveries require independent deduplication.

## 9. Data protection and operations
- Enforce TLS with certificate validation for database and provider connections. Do not disable certificate verification as a fallback.
- Keep credentials in deployment secret storage; never commit secrets or expose them to client bundles.
- Minimize PII in logs and analytics. Redact credentials, tokens, addresses and contact details.
- Audit role changes, significant access denials, order overrides, assignment changes and session administration.
- Keep audit events append-only and restrict read access.
- Define retention, backup encryption and data deletion policies before production launch.

## 10. Security verification gates
- Cross-customer order access tests.
- Cross-branch staff and kitchen access tests.
- Rider-to-rider assignment isolation tests.
- QR guessing, revocation and table-session isolation tests.
- CSRF, CORS, session rotation and logout/revocation tests.
- Rate-limit concurrency and distributed-instance tests.
- Idempotency replay and fingerprint mismatch tests.
- SQL injection, mass assignment, oversized payload and error-redaction tests.
- TLS validation and secret-leak scans.

## 11. Unresolved decisions
Authentication identifier and verification method; password policy and recovery channel; exact session lifetimes; rate-limit thresholds; public order tracking mechanism; QR provisioning and replacement ownership; audit retention; data retention/deletion; platform security administrator authority. These remain open and must not be silently decided during UI implementation.