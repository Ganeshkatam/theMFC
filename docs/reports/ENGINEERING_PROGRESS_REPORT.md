# Engineering Progress Report — MFC Restaurant V1

> **Temporary report — not a canonical specification.** Product and architecture authority lives in `../product/`, `../operations/`, `../architecture/`, `../requirements/` and `../decisions/`.

**Updated:** 2026-12-25  
**Current local HEAD:** `df5e876` (ahead of `origin/main`; **not pushed**)  
**Deployment status:** **NOT DEPLOYED.** Migrations `024`, `025` and `026` remain **unapplied** to production Supabase.

## Domain status snapshot

| Domain | Status | Evidence |
| --- | --- | --- |
| Customer experience | Verified locally | DB-driven categories (9) & chef combos (4), zero `maroon`/`#4A0E14`, Playwright desktop (`1440×900`) & mobile (`390×844`) 10/10 pass |
| Catalogue & offers | Verified locally | Migration `022` offers engine + Migration `026` merchandising columns & fresh-DB seeding, microsecond UTC/offset sync cursor & overlapping-poll rollback guard (`catalogueSync.e2e.mjs` 3/3) |
| Cart | Verified locally | Migration `024` authenticated PostgreSQL cart with optimistic concurrency; zero `localStorage` fallback (`customerCart.e2e.mjs` 8/8 + browser reload/cross-viewport check) |
| Checkout | Verified locally | Mandatory login (`401 CUSTOMER_AUTH_REQUIRED`), server-authoritative pricing/offers, customer-scoped idempotency |
| Fulfilment (dine-in / pickup / delivery) | Verified locally | `qrDineIn.e2e.mjs` (5/5), strict 2-branch allowlist (`thagarapuvalasa`, `sangivalasa`), own-rider delivery workflows |
| Table reservations | Verified locally | Migration `025` (`btree_gist` overlap exclusion, composite FK, immutable `reservation_audit_logs`, check-in opens `OPEN` session; `reservations.e2e.mjs` 7/7) |
| Orders & kitchen | Verified locally | Terminal polling stop in `OrderTrackingClient.tsx`, parent-order-first concurrency locking |
| Delivery (MFC riders) | Verified locally | Rider web/authz tests passing (`5/5` admin authz, `133/133` API tests) |
| Administration | Verified locally | `admin/` production build passing; `/tables` mounts `ReservationsQueueCard`; `/manager` redirects server-side when `NEXT_PUBLIC_ADMIN_URL` is configured |
| Security & DB privileges | Verified locally | `verify-privileges.mjs --live`: **54 tables / 64 policies** (`ok: true`) under restricted `mfc_app_role` |
| CI pipeline | Updated locally | `api-ci.yml` wired with `catalogueSync`, `customerCart`, `qrDineIn`, `reservations` + all `web/tests/*.test.mjs`; pending push to run against `postgres:17.12-alpine` |

## Pending release gates
1. Push local commits and confirm all GitHub Actions jobs pass on **`postgres:17.12-alpine`** (local runs used Scoop PostgreSQL `18.x`).
2. Confirm `CREATE EXTENSION IF NOT EXISTS btree_gist;` is permitted for the migration role on production Supabase.
3. Take a production database backup and apply additive Migrations **`024` → `025` → `026`** in order, verifying `node api/db/migrate.mjs` twice and `verify-privileges.mjs --live`.
4. Deploy `api/` → `admin/` & `web/` and run production smoke checks.
5. Decide whether to update legacy LLP legal name / social handles in `api/data/mfc-store.json`.
6. Optional follow-up: add `isChefCombo` / `comboSortOrder` toggles inside `admin/src/components/views/CatalogView.tsx` (API already supports both fields).

## Historical snapshot note
Prior dated audit snapshot (2026-12-23, commit `28a2d3e`, CI run `51325334863`) is archived in [MFC_V1_PROGRESS_AND_CI_AUDIT_2026-12-23.md](../audits/MFC_V1_PROGRESS_AND_CI_AUDIT_2026-12-23.md).
