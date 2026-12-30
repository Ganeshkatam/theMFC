# MFC Restaurant V1 — Table Reservations Specification

**Status:** DECIDED (Migration `025_table_reservations.sql`; pending coordinated production migration & deployment).  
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
- **Customer Website (`/reservations`):** branch selection across active V1 outlets, date/time/guest selector, live availability view, booking submission, reference confirmation, inline reservation history (**My Reservations**, primary experience) and cancellation for eligible statuses.
  - **Accessible dropdown controls (Phase 1):** All reservation selectors use the shared `CustomDropdown` combobox/listbox primitive (zero native `<select>` elements):
    - **Duration:** `id="resv-duration"`, `ariaLabel="Reservation duration"`, `variant="pill"`, `align="right"`, `buttonClassName="min-h-[36px] min-w-[92px] rounded-lg px-2.5 py-1 text-[11px] font-semibold"`, fed by `RESERVATION_DURATION_OPTIONS` (`60`, `90`, `120` min). Preserves `durationMinutes` state and availability-request query parameter.
    - **Floor / section filter:** `id="resv-section-filter"`, `ariaLabel="Filter by floor or section"`, `variant="pill"`, `align="left"`, `buttonClassName="min-h-[38px] max-w-[220px] rounded-xl px-3 text-xs font-bold"`, rendered conditionally when `sections.length > 0`. Filters both **Table Layout** and **List View**.
  - **Keyboard interaction & accessibility:** Supports `Enter` / `Space` to open, `ArrowDown` / `ArrowUp` to navigate options (updating `aria-activedescendant`), `Home` / `End` to jump to boundaries, `Enter` to commit selection, `Escape` to dismiss, and focus restoration to the combobox trigger. Options enforce `min-h-[40px]` touch targets.
  - **Responsive behavior (`360px`, `390px`, `1440px`):** `align="left"` on the section filter prevents left-edge clipping when the toolbar wraps at `360px` / `390px`; `align="right"` + `min-w-[92px]` keeps the duration control compact without width jitter at desktop widths (`1440px`). Neither parent card clips `z-50` popovers (`overflow-hidden` omitted), and vertical placement flips upward automatically near the viewport bottom.
  - **Cross-route navigation contract:** Inline **My Reservations** stays the primary management view on `/reservations`. The booking confirmation banner includes a secondary **View in My Account** link to `/account?tab=reservations` so customers can reach the unified Account hub directly.
- **Admin Dashboard (`/tables` → `ReservationsQueueCard`):** branch-scoped queue for reviewing, approving, rejecting, assigning tables, rescheduling, checking in (creating an active dine-in session), completing and marking no-shows.

## 6. Acceptance criteria
1. Excluded branch (`pydibhimavaram`) is rejected on availability and booking (`409`).
2. Concurrent overlapping bookings on the same table yield exactly one `201` and one `409 TABLE_ALREADY_RESERVED`.
3. Cross-customer read/cancel returns `404`.
4. Cross-branch table assignment returns `404 TABLE_NOT_FOUND`.
5. `check_in` creates a real `OPEN` `dine_in_session` linked to `dine_in_session_id`.
6. Customer cancellation succeeds on `PENDING`/`CONFIRMED` and fails on `CHECKED_IN`/`COMPLETED`.
7. `reservation_audit_logs` rejects `UPDATE` and `DELETE` under both `mfc_app_role` (`42501`) and superuser trigger.
8. Zero native `<select>` elements exist in `ReservationsClient.tsx`; both `CustomDropdown` controls pass keyboard navigation, focus return, and non-clipping checks at `360px`, `390px`, and `1440px`.
9. `/account?tab=reservations` remains reachable via the confirmation banner's **View in My Account** link.

## 7. Known limitations (Phase 1)
- `CustomDropdown.tsx:161` carries a pre-existing `react-hooks/exhaustive-deps` lint warning (scheduled for Phase 4 lint cleanup).
- Floor/section filter E2E coverage uses a mocked `/reservations/availability` response because the live test database may not have multi-section dining tables seeded.
- Unrelated pre-existing `storefront.spec.ts` failures (homepage `View Full Menu` selector, `/menu/biryani` redirect timing, missing live `T1` table on `/qr`) are tracked outside Phase 1.

*Verified in disposable PostgreSQL E2E: `api/tests/e2e/reservations.e2e.mjs` (7/7 checks), unit tests `api/tests/reservationPolicy.test.mjs`, `web/tests/reservationSlots.test.mjs` + `web/tests/customDropdown.test.mjs` (`97/97` web unit suite passing), and Playwright reservation keyboard/clipping tests (`4/4` passing across desktop `1440×900`, mobile `390×844`, and `360px`).*
