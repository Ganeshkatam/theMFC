# MFC V1 — Database Security Boundary & RLS Model

## Architecture (Trusted-Backend Isolation)

MFC V1 uses a **trusted-backend isolation model** between the Node.js REST API and PostgreSQL (`Supabase PostgreSQL 17.12`):

- **Database role separation (`DEF-016`):**
  - `MIGRATION_DATABASE_URL`: privileged owner/migration role used **only** by the dedicated migration command (`npm --prefix api run migrate`).
  - `DATABASE_URL`: least-privilege runtime role (`mfc_app_role` with `NOSUPERUSER`, `NOCREATEDB`, `NOCREATEROLE`, `NOINHERIT`, `NOBYPASSRLS`). Ordinary API startup does **not** run DDL.
- **Public browser roles revoked (`DEF-005`):**
  - `anon` and `authenticated` have **zero** grants on `public` tables, sequences, and functions.
  - `PUBLIC` has **zero** `EXECUTE` grants on `public` trigger functions.
- **Append-only audit tables:**
  - `authorization_audit_logs`, `catalogue_price_audit_logs`, `order_lifecycle_audit_logs`, `kitchen_ticket_events`, and `delivery_events` grant `SELECT, INSERT` only to `mfc_app_role` (no `UPDATE`, `DELETE`, or `TRUNCATE`) and are additionally protected by immutability triggers.

## Important Limitation (`DEF-021`)

All `mfc_app_role` Row-Level Security (RLS) policies in `008_database_privilege_hardening.sql` currently use:

```sql
USING (TRUE) WITH CHECK (TRUE)
```

This means **RLS is NOT providing database-enforced per-branch or per-customer row isolation**. Specifically:

1. **Branch isolation** is enforced by the API's centralized authorization layer (`api/lib/permissions.mjs` and `authorizeBranch()`) and branch-scoped SQL predicates.
2. **Customer isolation** is enforced by customer session authentication (`mfc_customer_session` + CSRF) and `customer_id`-scoped SQL predicates.
3. **Rider isolation** is enforced by rider session authentication (`mfc_rider_session` / Bearer token) and `rider_id`-scoped SQL predicates.

Do **not** represent MFC V1 as having database-enforced row-level tenant isolation unless a future migration introduces per-request session GUCs (e.g., `app.current_branch_id`, `app.current_customer_id`) and rewrites policies accordingly.

## Future Migration Contract (`DEF-020`)

Every new table added to `api/db/schema.sql` or `api/db/migrations/*.sql`:

1. Must be registered in `api/db/privilege-manifest.json` as either `operationalTables` or `auditAppendOnlyTables`.
2. Must explicitly enable RLS and define `mfc_app_role` policies.
3. If append-only, must revoke `UPDATE, DELETE, TRUNCATE` from `mfc_app_role` and attach an immutability trigger.
4. Is verified statically and against live PostgreSQL 17 by `api/scripts/verify-privileges.mjs` in CI.
