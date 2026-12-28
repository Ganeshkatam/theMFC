# MFC Admin — Four Role-Based Workspaces Architecture

## Overview

The MFC Admin application (`admin.mfc.grkone.in`) uses four **independent Next.js App Router workspaces** with distinct layouts, navigation hierarchies, and role-specific workflows — instead of a single dashboard with hidden menu items.

No duplicate `/admin` prefix is used because the Admin app is deployed on its own subdomain. Riders continue using the dedicated **Rider App** (`rider-app/`) and are excluded from Admin.

## Workspace & Route Map

| Workspace | Layout | Default Route | Routes |
| --- | --- | --- | --- |
| **01 — Owner** (`users.role = 'owner'`) | Executive white topbar + pill rail (`src/app/owner/layout.tsx`) | `/owner/overview` | `overview`, `orders`, `kitchen`, `pickup`, `deliveries`, `tables`, `pricing`, `catalog`, `categories`, `offers`, `gallery`, `branches`, `staff`, `reports`, `audit`, `settings`, `profile` |
| **02 — Branch Manager** (`staff_branch_memberships.role = 'branch_manager'`) | Persistent left operational sidebar + mobile drawer (`src/app/manager/layout.tsx`) | `/manager/overview` | `overview`, `orders`, `kitchen-monitor` *(read-only)*, `tables`, `reservations`, `deliveries`, `pricing`, `catalog`, `staff`, `audit`, `profile` |
| **03 — Order & Handover Staff** (`order_handover_staff`) | Counter/POS desk header with `+ New Order` CTA (`src/app/operations/layout.tsx`) | `/operations/orders` | `orders`, `new-order`, `pickup`, `tables` *(read-only)*, `profile` |
| **04 — Kitchen Staff** (`kitchen_staff`) | High-contrast dark KDS station bar (`src/app/kitchen/layout.tsx`) | `/kitchen/queue` | `/kitchen` *(All)*, `/kitchen/queue`, `/kitchen/preparing`, `/kitchen/ready` |
| **Unassigned / Legacy** | Fail-closed resolution screen | `/access-pending` | `/access-pending` |

Legacy routes (`/`, `/orders`, `/pickup`, `/catalog`, `/categories`, `/offers`, `/gallery`, `/branches`, `/staff`, `/staff/new`, `/audit`, `/settings`, `/profile`) render `LegacyWorkspaceRedirect`, which maps strictly from the server-returned `/auth/me` role and active memberships — never client query params.

## Authorization Invariants

Source of truth: `api/lib/permissions.mjs` and `admin/src/lib/authz.ts`.

- **No silent legacy `manager` escalation:**
  - `authorizeLegacyBranchOp` in `api/server.mjs` no longer falls back to `resolveBranchScope()` when a non-owner has zero active `staff_branch_memberships`.
  - `resolveAdminAccess()` routes any non-owner without active explicit branch memberships to `/access-pending` with zero granted routes or permissions.
- **`order_handover_staff` stays strictly bounded:**
  - Granted: `branch.view`, `orders.view`, `orders.create_assisted`, `orders.handover`, `catalogue.view`, `tables.view`.
  - Optional grantable extra: `orders.review` only (surfaced in `/auth/login` and `/auth/me` via `memberships[].extraPermissions`).
  - Excluded by default: `tables.manage`, `deliveries.view`, `deliveries.manage`, `kitchen.transition`.
- **`branch_manager`:**
  - Never inherits `kitchen.transition` (`/manager/kitchen-monitor` runs `KitchenBoard mode="monitor"` read-only).
  - Uses strictly branch-scoped endpoints (`/admin/v1/branches/:branchId/{staff-memberships,staff-invitations,catalogue,audit-logs,deliveries,tables,sessions,reservations,kitchen}`).
- **`kitchen_staff`:**
  - Cannot accept/reject orders or access analytics/pricing/staff.

## Staff-Assisted Ordering (`orders.create_assisted`)

- **Endpoint:** `POST /admin/v1/branches/:branchId/orders/assisted`
- **No separate order lifecycle or schema migration:** Reuses `createOrder()` in `api/db/repository.mjs` with `allowStaffAssisted: true, staffActor: auth.user`.
- **Guarantees:**
  - Server-authoritative prices and branch override/variant validation via `resolveEffectiveLinePrice()` (`getFreshStore()`).
  - Atomic stock reservation via `reserveStockForOrderTx()`.
  - Optional linked `customerId` validation (active check in `customers`), or `NULL` for walk-in counter guests.
  - Idempotency key namespaced per branch (`assisted:${branchId}:${key}`) with payload fingerprint check (`409 IDEMPOTENCY_KEY_CONFLICT` on mismatch).
  - Immutable price snapshots in `order_items`, actor metadata in `order_status_events` (`reason = 'staff_assisted_order'`), and `ASSISTED_ORDER_CREATED` entry in `audit_logs`.
- **UI:** `admin/src/features/operations/AssistedOrderBuilder.tsx` (`/operations/new-order`).

## Verification Checklist

1. `npm.cmd --prefix api run build` and `npm.cmd --prefix api test`
2. `npx.cmd --prefix admin tsc --noEmit -p admin/tsconfig.json`
3. `node --experimental-strip-types --test admin/tests/*.test.mjs`
4. `npm.cmd --prefix admin run build`
5. Visual/responsive check at `360px`, `390px`, `430px`, `768px`, `1024px`, and `1440px` across `/kitchen/queue`, `/operations/orders`, `/operations/new-order`, `/manager/overview`, `/owner/overview`, and `/access-pending`.

## Rollout Notes

- No database migrations were required for this migration.
- `tables/page.tsx`, `deliveries/page.tsx`, and `branch-pricing/page.tsx` remain intact and are shared directly by `/owner/*` and `/manager/*` until extracted into standalone feature modules in a future cleanup.
- Live Supabase audit at rollout time confirmed `1` active `owner` account and `0` unassigned legacy `manager` accounts.
