# MFC Restaurant V1 — Table Reservations Specification

**Status:** DECIDED & implemented locally (Migration `025_table_reservations.sql`, Phase 3; pending coordinated production migration & deployment).  
**Scope:** Active V1 branches only — **Thagarapuvalasa** (`thagarapuvalasa`) and **Sangivalasa** (`sangivalasa`). **Pydibhimavaram** (`pydibhimavaram`) is excluded.

## 1. Boundary: separate feature, not a fulfilment mode
**Table reservations** are a standalone booking feature, **not** an ordering fulfilment mode alongside dine-in, pickup and delivery.
- Physical **dining tables** (`dining_tables`) represent restaurant seating inventory.
- Active **dine-in sessions** (`dine_in_sessions`) group live dine-in orders for a seated table until closed.
- **Table reservations** (`table_reservations`) reserve a future time window for a customer party at an active V1 branch.

Checking in a reservation atomically opens a real `OPEN` dine-in session linked to the assigned table; any food ordering after arrival flows through the canonical **`dine_in`** fulfilment mode (QR-code or staff-assisted ordering).

## 2. Database & concurrency invariants
- **`public.table_reservations`:**
  - Links `customer_id` → `customers(id)`, `branch_id` → `branches(id)`, optional `table_id`, and optional `dine_in_session_id` → `dine_in_sessions(id)`.
  - Composite foreign key `fk_table_reservations_table_branch` guarantees `table_id` always belongs to `branch_id`.
  - `CHECK` constraints enforce `guest_count` in `[1, 20]` and `reservation_end > reservation_start`.
  - PostgreSQL **`btree_gist` exclusion constraint** `excl_table_reservations_no_overlap` prevents overlapping `PENDING`, `CONFIRMED` or `CHECKED_IN` reservations for the same `table_id` at the database level (`23P01` → `409 TABLE_ALREADY_RESERVED`), independent of frontend checks.
- **`public.reservation_audit_logs`:**
  - Append-only immutable history recording actor type (`customer` / `staff` / `system`), actor ID/label, action, previous/new status, reason, metadata and UTC timestamp.
  - Trigger `trg_prevent_reservation_audit_mutation` blocks `UPDATE` and `DELETE` even for privileged connections.
  - `mfc_app_role` explicitly revokes default privileges and holds **`SELECT, INSERT` only** (`42501` on `UPDATE`/`DELETE`).

## 3. Lifecycle & allowed transitions
Statuses: `PENDING`, `CONFIRMED`, `REJECTED`, `CANCELLED`, `CHECKED_IN`, `COMPLETED`, `NO_SHOW`.

| Action | Actor | Allowed From | Target Status | Side Effects / Rules |
| --- | --- | --- | --- | --- |
| Create request | Authenticated customer | *(new)* | `PENDING` | Validates active V1 branch, future window (≤ 90 days), duration `30–240` min, guests `1–20`, table availability |
| `approve` | Authorized branch staff | `PENDING` | `CONFIRMED` | Assigns table if specified; verifies no overlap |
| `reject` | Authorized branch staff | `PENDING` | `REJECTED` | Terminal; records decision reason |
| `assign_table` | Authorized branch staff | `PENDING`, `CONFIRMED` | *(unchanged)* | Composite FK + overlap check prevents cross-branch/double booking |
| `reschedule` | Authorized branch staff | `PENDING`, `CONFIRMED` | *(unchanged)* | Revalidates time window & `btree_gist` overlap constraint |
| `check_in` | Authorized branch staff | `CONFIRMED` | `CHECKED_IN` | Atomically creates/links an `OPEN` `dine_in_session` for the table and sets `checked_in_at` |
| `complete` | Authorized branch staff | `CHECKED_IN` | `COMPLETED` | Terminal; sets `completed_at` |
| `no_show` | Authorized branch staff | `CONFIRMED` | `NO_SHOW` | Terminal |
| Customer cancel | Reservation owner | `PENDING`, `CONFIRMED` | `CANCELLED` | Terminal; sets `cancelled_at`; **blocked** once `CHECKED_IN` or `COMPLETED` |

Every transition commits atomically with its `reservation_audit_logs` record inside a PostgreSQL transaction.

## 4. API contracts
- **Public / Availability:**
  - `GET /reservations/availability?branchId=&start=&end=&guests=` — returns eligible active tables with no overlapping active booking. Returns `409 BRANCH_EXCLUDED_V1` for excluded branches (`pydibhimavaram`).
- **Customer (authenticated session + CSRF on mutations):**
  - `GET /customer/reservations` — lists only the authenticated customer's reservations.
  - `POST /customer/reservations` — creates a reservation (`201`, or `409 TABLE_ALREADY_RESERVED` on conflict).
  - `GET /customer/reservations/:id` — returns reservation detail and audit history (cross-customer returns `404`).
  - `POST /customer/reservations/:id/cancel` — cancels an eligible reservation owned by the customer.
- **Admin (branch-scoped staff auth):**
  - `GET /admin/v1/branches/:branchId/reservations` — branch reservation queue.
  - `GET /admin/v1/branches/:branchId/reservations/:id/audit-logs` — immutable audit history for the reservation.
  - `POST /admin/v1/branches/:branchId/reservations/:id/action` — executes `approve`, `reject`, `assign_table`, `reschedule`, `check_in`, `complete`, or `no_show`.

## 5. Applications & UI
- **Customer Website (`/reservations`):** branch selection across active V1 outlets, date/time/guest selector, live availability view, booking submission, reference confirmation, reservation history and cancellation for eligible statuses.
- **Admin Dashboard (`/tables` → `ReservationsQueueCard`):** branch-scoped queue for reviewing, approving, rejecting, assigning tables, rescheduling, checking in (creating an active dine-in session), completing and marking no-shows.

## 6. Acceptance criteria
1. Excluded branch (`pydibhimavaram`) is rejected on availability and booking (`409`).
2. Concurrent overlapping bookings on the same table yield exactly one `201` and one `409 TABLE_ALREADY_RESERVED`.
3. Cross-customer read/cancel returns `404`.
4. Cross-branch table assignment returns `404 TABLE_NOT_FOUND`.
5. `check_in` creates a real `OPEN` `dine_in_session` linked to `dine_in_session_id`.
6. Customer cancellation succeeds on `PENDING`/`CONFIRMED` and fails on `CHECKED_IN`/`COMPLETED`.
7. `reservation_audit_logs` rejects `UPDATE` and `DELETE` under both `mfc_app_role` (`42501`) and superuser trigger.

*Verified in disposable PostgreSQL E2E: `api/tests/e2e/reservations.e2e.mjs` (7/7 checks) and unit tests `api/tests/reservationPolicy.test.mjs`.*
