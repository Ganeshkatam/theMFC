# Batch 1 — Customer Identity & API Security Implementation Plan

**Target branch:** `feat/batch-1-customer-auth`  
**Baseline:** `main` at `506f6a3bf8f55f25dd5d66f898ec130ad0b6b73e`  
**Authentication decision:** Email + password  
**Execution rule:** additive, versioned PostgreSQL migrations; no destructive schema reset; do not change staff identity semantics.

## 1. Verified baseline constraints

The current API is a Node.js ESM HTTP server using `pg` and optional node-redis. The migration entry point is `api/db/migrate.mjs`, which currently executes `api/db/schema.sql` and additive compatibility ALTER statements. Staff identity is stored in `users` and staff sessions in `sessions`. Staff login currently uses a process-local `Map` limiter. CORS currently treats `CORS_ORIGIN=*` as permission to reflect arbitrary request origins while allowing credentials. The catch-all HTTP 500 response must be reviewed and replaced with a stable public error envelope and correlation ID.

The current database schema enables RLS on existing tables and intentionally has no public policies. The standalone API is the only intended database access path. Preserve that boundary: do not add browser-side direct PostgREST access or expose database credentials.

## 2. Target architecture and security invariants

1. Customer identity is stored in `customers`; staff identity remains in `users`. No shared role column or implicit staff/customer conversion.
2. Customer sessions are stored in `customer_sessions`; only SHA-256 token hashes are persisted. Raw session tokens are returned only once in the Set-Cookie response.
3. Session authentication is cookie-only for customer endpoints. Do not accept a customer bearer token from localStorage or an Authorization header.
4. Customer cookie is HttpOnly, Secure in production, Path=/, SameSite=Lax, and bounded by the server-side expiry. Use a separate cookie name from the staff cookie.
5. Every unsafe cookie-authenticated request requires a CSRF token in a custom header. Bind the CSRF token to the session and validate its hash server-side; also validate Origin against the configured allowlist. Do not treat CORS as CSRF protection.
6. CORS is an exact origin allowlist. Never reflect an arbitrary Origin when credentials are enabled. A disallowed origin receives no allow-origin header; preflight requests from disallowed origins must not receive credentialed permission.
7. Rate limiting is shared across API instances. Redis is the preferred atomic counter store, but Redis is optional in this deployment. When Redis is unavailable, use an atomic PostgreSQL-backed limiter; do not silently fail open for authentication endpoints.
8. Authentication failures use generic messages to prevent account enumeration. Password comparison must be constant-time after deriving the candidate hash.
9. Customer-owned resources are always scoped by the authenticated customer ID in SQL. A caller-supplied customer ID is never an authorization input.
10. All customer/auth responses are non-cacheable. No customer data enters the existing public Redis cache.
11. RLS remains enabled on all new tables, with no anon/authenticated policies. The API connection remains server-side only.
12. Database errors, stack traces, SQL text, tokens, passwords, and personal data are never returned in 5xx responses or logged in plaintext.

## 3. Database design

Add a new versioned migration under `api/db/migrations/` and a migration ledger. Do not place new customer DDL only in the bootstrap schema file. Migration execution must be transactional and safe to re-run; record the migration version only after all statements succeed. Existing deployments must retain all current rows.

### 3.1 `customers`

- `id` text primary key (server-generated opaque ID).
- `name` text not null with trimmed length validation.
- `email` text not null; store normalized lowercase email.
- `email_normalized` text not null unique (or use a unique index on normalized email).
- `password_hash` text not null.
- `phone` text nullable; contact detail only, not an authentication factor in Batch 1.
- `active` boolean not null default true.
- `created_at`, `updated_at` timestamptz not null.
- Unique normalized email constraint is the final concurrency guard against duplicate registration.

### 3.2 `customer_sessions`

- `id` text primary key.
- `customer_id` text not null references `customers(id)` on delete cascade.
- `token_hash` text not null unique.
- `csrf_token_hash` text not null.
- `created_at`, `expires_at`, `last_seen_at` timestamptz.
- `revoked_at` timestamptz nullable.
- Indexes on `customer_id`, `expires_at`, and active token lookup.
- Revoke by setting `revoked_at`; cleanup expired/revoked rows in bounded batches.

### 3.3 `customer_addresses`

- `id` text primary key.
- `customer_id` text not null references `customers(id)` on delete cascade.
- Structured fields required by the current checkout address model; confirm the exact shape before coding by inspecting the web checkout contract.
- `label` optional; `is_default` boolean not null default false.
- `created_at`, `updated_at`.
- Enforce one default address per customer with a partial unique index. Address reads, updates, and deletes must always include `customer_id` in the WHERE clause.

### 3.4 Password reset

Create `customer_password_reset_tokens` only with a complete delivery integration contract. Persist only token hashes, expiry, used timestamp, and customer ID. Do not expose a reset endpoint that generates a token but cannot deliver it. If no verified email provider/configuration exists, keep password reset out of the public API and track it as a blocked subtask rather than pretending it is functional.

### 3.5 Rate-limit persistence

If Redis is unavailable, use a small PostgreSQL table keyed by a keyed digest of the normalized client IP + route bucket, with fixed window start and count. Upsert/increment atomically. Do not persist raw IP addresses. Define bounded retention/cleanup. Redis and PostgreSQL implementations must share the same result contract.

## 4. API contract

Prefix: `/customer/auth`. Customer cookie must be distinct from staff `mfc_session`.

| Method | Route | Behavior |
|---|---|---|
| POST | `/customer/auth/register` | Validate name/email/password; create customer and session atomically; set customer session + CSRF cookie; return safe customer profile |
| POST | `/customer/auth/login` | Generic 401 on unknown email, wrong password, or inactive account; create session; set cookies |
| POST | `/customer/auth/logout` | Revoke current session; clear session and CSRF cookies; idempotent |
| GET | `/customer/auth/me` | Return safe profile for active session; otherwise 401 |
| GET | `/customer/auth/sessions` | Return only current customer's sessions, marking current session |
| DELETE | `/customer/auth/sessions/:id` | Revoke only a session owned by the authenticated customer; current-session revocation clears cookies |
| POST | `/customer/auth/sessions/revoke-others` | Revoke all other sessions for the current customer |
| GET/POST/PATCH/DELETE | `/customer/addresses` and `/customer/addresses/:id` | CRUD with customer-scoped ownership checks; mutations require CSRF |

Response contract:
- Success: `{ "ok": true, "data": ... }` (or an existing repository-wide success convention if one is already established).
- Validation: 400 with stable field errors, never echo secrets.
- Unauthenticated: 401 generic.
- Forbidden cross-owner access: return 404 to avoid resource enumeration.
- Rate limited: 429 with bounded `Retry-After`.
- Unexpected error: 500 with `{ "ok": false, "error": { "code": "INTERNAL_ERROR", "message": "Request failed.", "requestId": "..." } }`.
- Every response includes an opaque request/correlation ID header. Do not return internal exception messages.

Registration must not create an authenticated session unless customer and session inserts both commit. Login must not issue a cookie before session persistence succeeds. Logout/revocation must be server-authoritative.

## 5. Password and session implementation

- Use Node's asynchronous `crypto.scrypt` API (never `scryptSync` in request handlers), unique random salt, explicit versioned parameters, and a bounded maxmem setting. Keep the format self-describing so parameters can be upgraded.
- Validate password length and maximum byte length before hashing. Do not trim or silently normalize passwords.
- Derive a dummy hash for unknown accounts so login timing does not trivially reveal email existence.
- Generate session and CSRF values with `crypto.randomBytes`; use high-entropy opaque values.
- Store SHA-256 hashes of session and CSRF values, not raw values.
- Session lookup must check not revoked, not expired, and customer active in one query.
- Session creation, session listing, revocation, and profile/address operations must be repository methods with parameterized SQL.
- Avoid logging email, phone, address, raw tokens, password values, or hashes.

## 6. CORS, CSRF, and request hardening

- Parse `CORS_ORIGIN` as a required comma-separated exact-origin allowlist in production. Reject wildcard configuration when credentials are enabled.
- Normalize and validate configured origins at startup; reject malformed origins and paths.
- Add `Vary: Origin`; emit credential headers only for an exact allowed origin.
- Restrict allowed methods and headers to the actual API contract, including the CSRF header.
- Reject unsafe cookie-authenticated requests when Origin is absent or not allowed, unless an explicit same-origin deployment policy is verified and documented.
- CSRF check: read the non-HttpOnly CSRF cookie and custom request header; require equality and verify the stored session hash. Apply to register/login/logout and all authenticated mutations as appropriate. Login/register also need Origin checks to mitigate login CSRF.
- Enforce JSON content type on JSON mutation routes; cap body size; handle malformed JSON as 400 rather than 500.
- Parse cookies defensively; malformed percent encoding must not crash the request.
- Trust forwarded IP headers only when the deployment proxy configuration is explicitly trusted. Do not accept arbitrary client-supplied X-Forwarded-For as the rate-limit identity.

## 7. Work breakdown and implementation order

### B1-01 — API request boundary and error handling
- Introduce request ID generation/propagation.
- Replace arbitrary CORS reflection with exact allowlist behavior.
- Centralize safe error mapping and malformed-body/oversize handling.
- Add structured server-side logs with request ID and safe error class only.
- Keep existing response contracts for successful staff/customer routes.

### B1-02 — Shared rate limiting
- Extract a rate-limit service with injected Redis and PostgreSQL adapters.
- Redis path must use an atomic operation (Lua or equivalent atomic primitive); do not implement read-then-write counters.
- PostgreSQL fallback must use one atomic upsert/increment statement.
- Add route-specific buckets for staff login and customer register/login; consider IP and normalized account key without exposing the raw email.
- Apply bounded TTL/cleanup and avoid unbounded in-memory maps.
- If both Redis and database limiter operations fail, fail closed with a controlled 503/429 policy and emit an operational alert; never bypass the login limiter.

### B1-03 — Migration framework and schema
- Add migration ledger and transactional version runner.
- Add customers, sessions, addresses, and rate-limit persistence tables.
- Enable RLS on each new table and add no public policies.
- Add indexes and constraints; verify existing schema/data unchanged.
- Keep password-reset migration gated on delivery provider contract.

### B1-04 — Customer repository and domain service
- Add normalized email, password hashing, session lifecycle, and address repository methods.
- Keep SQL parameterized.
- Add service-level validation and typed/stable domain errors.
- Enforce ownership in every query, not only in route middleware.

### B1-05 — Customer authentication endpoints
- Implement register/login/logout/me/sessions/revoke.
- Separate customer cookie/session extraction from staff auth.
- Add CSRF middleware and Origin checks.
- Return safe DTOs only; never return password hashes, token hashes, or session secrets.

### B1-06 — Address management
- Inspect the actual checkout address shape in `web/` and map it explicitly.
- Implement list/create/update/delete/default operations.
- Enforce owner scoping and one-default invariant transactionally.
- Do not silently change guest checkout behavior in this batch.

### B1-07 — Integration and regression tests
- Unit tests for normalization, password hash parsing, CSRF validation, cookie flags, rate-limit atomicity, and safe error mapping.
- HTTP integration tests for all customer endpoints.
- Database integration tests for unique email race, session revocation, default address race, and cross-customer isolation.
- Regression tests for staff auth, guest checkout, existing order idempotency, and public order privacy.
- Add build syntax checks for every new module and run the full API suite.

## 8. Acceptance test matrix

### Registration and validation
1. Valid registration creates exactly one customer and one active session; response contains only safe profile fields.
2. Email normalization is deterministic (trim + lowercase); duplicate normalized email returns 409 even under concurrent requests.
3. Missing/invalid email, name below minimum, password below minimum, and password over maximum are rejected with 400.
4. Password is never stored or logged in plaintext; stored hash uses versioned parameters and unique salt.
5. Registration transaction rollback leaves neither a customer nor a session when session creation fails.
6. Two concurrent registrations for the same normalized email result in one success and one conflict.

### Login and session lifecycle
7. Correct credentials create a session and issue cookies with required flags.
8. Wrong password, unknown email, and inactive customer return indistinguishable 401 bodies.
9. Expired, revoked, malformed, and unknown tokens return 401.
10. Session token hash, not raw token, is stored in PostgreSQL.
11. Logout revokes the server-side session and clears both cookies; replaying the old cookie returns 401.
12. Revoking another session affects only the caller's sessions; cross-customer revoke returns 404.
13. Revoke-others preserves the current session and revokes all other sessions atomically.
14. Session list contains no token or CSRF secret and only returns the caller's sessions.
15. Customer deactivation invalidates all customer sessions on the next request.

### CSRF, CORS, and transport
16. Allowed origin receives exact ACAO and credentials headers.
17. Unknown origin receives no ACAO; arbitrary origin is never reflected.
18. Wildcard CORS with credentials fails startup validation.
19. Unsafe request with missing/mismatched CSRF header is rejected.
20. CSRF token from another session is rejected.
21. Login/register reject disallowed Origin.
22. Production cookies include Secure, HttpOnly on session cookie, SameSite=Lax, Path=/, and correct expiry; development must not weaken production configuration.
23. Malformed cookie encoding and malformed JSON return controlled 400/401, never process crash.
24. Auth responses include Cache-Control: no-store.

### Rate limiting
25. Limit is enforced across two independent API instances sharing Redis.
26. Redis counter updates are atomic under concurrent requests; exactly the configured threshold is allowed.
27. Redis outage uses PostgreSQL fallback and still enforces the limit.
28. Concurrent PostgreSQL fallback increments do not lose updates.
29. Untrusted X-Forwarded-For cannot bypass per-IP limits.
30. Expired rate-limit windows reset; cleanup is bounded.
31. If both limiter backends fail, authentication is not allowed to proceed unthrottled.

### Authorization and data isolation
32. Customer A cannot read, modify, delete, or set default for Customer B's address.
33. Customer A cannot enumerate Customer B's sessions.
34. Every address SQL operation scopes by customer ID.
35. RLS is enabled on every new table; anon/authenticated roles have no direct access policies.
36. Customer endpoints do not accept customer ID as a trusted input.
37. Staff endpoints continue to use staff `users/sessions`; customer session cannot authenticate staff routes and vice versa.

### Regression and operational
38. Existing 32 API tests remain passing.
39. Existing staff login, logout, profile, password change, and branch isolation remain unchanged.
40. Guest checkout still works without a customer account.
41. Existing order idempotency and order privacy tests remain passing.
42. All API modules pass `npm --prefix api run build`.
43. Full suite passes `npm --prefix api test`; test output reports every new test.
44. Migration can be run twice without duplicate objects or data loss.
45. Migration failure rolls back all changes for that version and does not mark it applied.
46. Safe 500 response contains request ID but no internal error detail; matching server log contains the request ID and sanitized error category.

## 9. Required test commands

```powershell
npm --prefix api run build
npm --prefix api test
```

Run database integration tests against a disposable PostgreSQL database with the same major version as production. Do not point destructive test setup at the live Supabase project. Run a two-instance test process for Redis/PostgreSQL rate-limit concurrency.

## 10. Release gates

Batch 1 is complete only when:
- All acceptance tests above pass or are explicitly marked blocked with evidence.
- Existing 32 API tests pass with no regression.
- Migration is reviewed, transactional, additive, and tested twice on a disposable database.
- No public RLS policies are introduced.
- Staff auth and guest checkout remain unchanged.
- Production CORS configuration is explicit and verified.
- Redis-down behavior is proven to remain rate-limited through PostgreSQL.
- No code path logs or returns secrets/PII.
- Deployment configuration and rollback steps are documented.

Do not deploy the migration to production until a backup/restore point is confirmed and the migration has passed on a production-like disposable database.
