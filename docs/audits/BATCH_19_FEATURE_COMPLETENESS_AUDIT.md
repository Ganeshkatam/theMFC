# MFC V1 — Batch 19: End-to-End Feature Completeness Audit

**Date:** 2026-12-23  
**Repository:** `Ganeshkatam/theMFC` (`main`)  
**Audited Commit (Baseline):** `28a2d3e`  
**Audit Mode:** Read-only source & schema inspection (no implementation changes, no DB resets, no push/deploy, no real-device certification)  
**V1 Scope Constraints Preserved:** Email + Password customer auth (no SMS/OTP in V1); 4 business email identities (`noreply@`, `orders@`, `support@`, `accounts@mfc.grkone.in`, excluding private owner inbox); `mfc_app_role` runtime isolation; canonical order lifecycle (`SUBMITTED` → `ACCEPTED` | `REJECTED`).

> **Provider Update (2026-12-27):** Historical findings below reference Resend as of `2026-12-23`. Outgoing transactional email has since migrated to **Zoho ZeptoMail REST API v1.1** (`001d0e0`, `api/lib/zeptomailProvider.mjs`), and all 4 distinct sender identities (`noreply@`, `orders@`, `support@`, `accounts@mfc.grkone.in`) passed live local send verification against `https://api.zeptomail.in/v1.1/email`. Render environment variable cutover and deployment remain pending.

---

## 1. Executive Summary

MFC V1 has a **strong, hardened backend foundation** (`api/` + PostgreSQL migrations `004`–`014`, 40 tables, 45 RLS policies, 57 indexes, `mfc_app_role` separation, transactional outbox, FCM HTTP v1 safeguards, canonical state machines). However, **end-to-end feature completeness across the 4 applications is NOT ready for production launch** due to **6 P0/P1 frontend-to-backend integration breaks** that were hidden because UI screens existed and built cleanly without contract tests or live cross-app E2E verification.

### Overall Weighted Planning Indicator (Not an Objective Release Metric)

> **Note:** The percentage below is a planning indicator for prioritizing remediation, not an objective release certification metric. Release readiness is gated strictly by closing verified defects and passing full CI/E2E certification.

| Domain | Features Audited | Weighted Score | Release Readiness |
| --- | :---: | :---: | --- |
| 1. Customer Website (`web/`) | 11 | **64%** | Partially Complete (P0 tracking CSRF bug, missing dine-in session wiring, no branch pricing in browse) |
| 2. Admin Dashboard (`admin/`) | 10 | **58%** | Partially Complete (P0 kitchen item names blank, P0 branch pricing field mismatch, V1 staff role login/nav gaps) |
| 3. Kitchen Operations | 6 | **76%** | Backend Strong; UI Display Broken (`it.itemName` vs `it.name`) |
| 4. Rider Application (`rider/`) | 8 | **55%** | Partially Complete (P0 `listRiderDeliveries` missing order JOIN + empty History tab, env var mismatch) |
| 5. Backend & Database (`api/`) | 9 | **89%** | Strong (2 minor API gaps: `GET /tracking` CSRF bug, missing customer profile/password-change routes) |
| 6. Integration & Operations | 8 | **62%** | Blocked on FE/BE contract fixes, unpushed CI run, live Resend/FCM keys, and release APK signing |
| **Overall MFC V1 Composite** | **52** | **67%** | **NOT READY FOR RELEASE (Fix P0/P1 integration bugs + certify E2E first)** |

---

## 2. Explicit Scoring Rubric

Every feature below is scored strictly against this rubric (UI screens alone never earn > 25%):

| Score | Meaning | Criteria |
| :---: | --- | --- |
| **0%** | Missing | Neither backend nor frontend exists. |
| **25%** | Stub / Single-Layer Only | Schema or UI screen exists, but API or wiring is missing/broken. |
| **50%** | Core Logic Implemented | Backend or core logic works, but FE/BE contract is broken, incomplete, or disconnected. |
| **75%** | FE + BE Integrated | Traced end-to-end across UI → API → DB with matching contracts, missing edge cases/tests/UX polish. |
| **90%** | Automated Tests + Edge Cases | End-to-end contract matches and automated tests cover happy + failure/concurrency/authz paths. |
| **100%** | Fully Certified | E2E verified in CI/live env + security + operational monitoring + real-device/provider checks passed. |

Statuses: `Fully Implemented`, `Partially Implemented`, `Missing`, `Broken`, `Unverified`.

---

## 3. Complete V1 Feature Inventory

### 3.1 Customer Website (`web/`)

| ID | Feature | Score | Status | Evidence & Notes |
| --- | --- | :---: | --- | --- |
| C-01 | Registration, login, email verification & password reset | **75%** | Partially Implemented | Routes exist (`/login`, `/register`, `/verify-email`, `/reset-password`) wired to `/customer/auth/*`. Gaps: Resend API keys unset in `api/.env` (live email delivery unverified); `AccountClient.tsx` has no **Resend Verification Email** button despite `POST /customer/auth/resend-verification` existing (`api/server.mjs:3139`). |
| C-02 | Customer profile & account management | **50%** | Partially Implemented | `AccountClient.tsx` supports orders, saved addresses, notifications, sessions. Missing: edit display name and change password UI + backend routes (`PATCH /customer/auth/me`, `POST /customer/auth/change-password` do not exist in `api/server.mjs`). `SiteHeader.tsx:285-296` shows User icon on desktop/header bar, but mobile drawer lacks an Account/Sign-In entry. |
| C-03 | Branch selection & branch-specific catalogue | **45%** | Partially Implemented | `LocationContext` + `/location/resolve` work; however `GET /store` (`api/server.mjs:842`) and `GET /menu` (`api/server.mjs:861`) return **global catalogue only** without calling `loadBranchOverrides(branchId)`. Customers always see global prices/availability until checkout quote. |
| C-04 | Product variants, pricing & availability | **75%** | Partially Implemented | Server-side pricing engine (`api/lib/pricingEngine.mjs`) enforces strict precedence (`branch variant > global variant > branch item > global item`) on `/orders/quote` & `POST /orders`. `MenuExplorer.tsx` supports `packMultiplier` variants on global rates, not branch-overridden rates. |
| C-05 | Cart persistence & validation | **75%** | Partially Implemented | `CartContext.tsx` persists cart to `localStorage` (`mfc_takeaway_cart_v1`), handles multi-location confirmation dialog, and validates server-side via `/orders/quote`. No cross-tab price-change banner before checkout submit. |
| C-06 | Checkout & authenticated order creation | **70%** | Partially Implemented | `CheckoutClient.tsx` sends `credentials: "include"` + `Idempotency-Key`, binds `customerId` strictly from session cookie (`api/server.mjs:1244-1246`), supports saved addresses. Gap: **no `paymentMethod` selector (COD vs online)** — `POST /orders` has COD validation (`api/server.mjs:1136`), but checkout never sends `paymentMethod`. No online payment gateway integrated. |
| C-07 | Dine-in QR ordering & table-session association | **25%** | Broken | `web/src/app/qr/[branchCode]/page.tsx:56` links to `/checkout?table=<code>`. `CheckoutClient.tsx:66` only pre-fills `instructions: "Dine-in Table <code>"` and **never sends `fulfillment: "dine_in"` or `dineInSessionId`** to `POST /orders` (`api/server.mjs:1079` rejects `dine_in` without `dineInSessionId`). |
| C-08 | Pickup & delivery selection | **80%** | Partially Implemented | `CartContext.tsx` and `CheckoutClient.tsx` support `pickup` and `delivery` toggle, map pin picker (`AddressMapPicker`), saved address confirm checkbox, and server-side branch routing. |
| C-09 | Order history & tracking | **40%** | Broken | `AccountClient.tsx` lists orders (`GET /customer/orders`). However, `GET /orders/:id/tracking` (`api/server.mjs:1337-1342`) **wrongly enforces `requireCustomerCsrf` on a safe, read-only GET request**, causing `403 Invalid CSRF token` for signed-in customers revisiting orders across tabs without the original tab's `X-Order-Token`. Correct fix: remove CSRF check from this GET route while keeping customer ownership, valid guest order-token, and branch staff auth checks intact. |
| C-10 | Notifications & preferences | **75%** | Partially Implemented | `AccountClient.tsx` supports in-app notifications, mark-read, email/in-app preferences, and FCM Web Push toggle. Gap: `CustomerAuthContext.tsx:28` stores CSRF token only in `sessionStorage` (`mfc_customer_csrf`); refreshing in a new tab drops CSRF and blocks mutations until re-login. |
| C-11 | Client-side CSRF session resilience | **50%** | Partially Implemented | `CustomerAuthContext.tsx:45-58` reads CSRF from `sessionStorage` only; `GET /customer/auth/me` does not re-issue CSRF token on reload in a new tab/window. |

### 3.2 Admin Dashboard (`admin/`)

| ID | Feature | Score | Status | Evidence & Notes |
| --- | --- | :---: | --- | --- |
| A-01 | Owner & branch-manager access | **45%** | Broken | `POST /auth/login` & `GET /auth/me` (`api/server.mjs:690-740`, `api/db/repository.mjs:669-687`) return `users.role` (`owner`/`manager`) **without loading `branch_memberships`**. `AdminProvider.tsx:90,159` only handles `user.role === "manager"`. `AdminShell.tsx:28` shows `Home` (`/`) unconditionally to all roles, causing `DashboardView.tsx` to fire 6 `/admin/analytics/*` calls returning `403` for `branch_manager`, `order_handover_staff`, and `kitchen_staff`. |
| A-02 | Branch management | **75%** | Partially Implemented | `BranchesView.tsx` edits hours, verified flag, and image URL via `PATCH /branches` (guarded by `authorizeLegacyBranchOp`). No branch creation/deactivation UI. |
| A-03 | Catalogue & pricing management | **40%** | Broken | Global catalogue (`CatalogView.tsx`) works for owners (including descriptions + image upload). **Branch pricing (`admin/src/app/branch-pricing/page.tsx`) is broken due to API contract mismatch**: reads `it.effectiveRate`, `it.effectiveAvailable`, and `it.overrideRate`, while `resolveEffectiveItem()` (`api/lib/pricingEngine.mjs:78-91`) returns `rate`, `available`, and `branchOverride.overrideRate`. Result: effective price shows `—`, availability always shows `Hidden`, and toggle always sends `available: true`. Also missing **variant-level override UI** (`PATCH .../catalogue/variants/:variantId` unused). |
| A-04 | Staff invitations, roles & branch memberships | **75%** | Partially Implemented | `StaffView.tsx` manages legacy staff + V1 branch memberships/invitations (owner-only nav visibility in `AdminShell.tsx:36`). `accept-invite/page.tsx` completes activation. Note: `StaffView.tsx` hides `/staff` from `branch_manager` even for branch-scoped review. No invitation resend/email delivery status view. |
| A-05 | Order acceptance & rejection | **80%** | Partially Implemented | `OrdersView.tsx` uses canonical `SUBMITTED` → `ACCEPTED` / `REJECTED` with `expectedStatus` and rejection reason. Gaps: no auto-polling, no new-order alert badge/sound. |
| A-06 | Kitchen operations UI | **35%** | Broken | `admin/src/app/kitchen/page.tsx:18,162` reads **`it.itemName` & `it.variantLabel`**, but `kitchenDineInRepository.mjs:409` returns **`{ id, productId, name, quantity, unit, note }`**. Ticket item names render blank! Also no elapsed timer, no double-click lock, raw `branchId` shown. |
| A-07 | Pickup & delivery operations UI | **45%** | Partially Implemented | `pickup/page.tsx` verifies 6-digit code (`POST .../handover`), but `listPickupReadyQueue()` (`pickupDeliveryRepository.mjs:608`) returns no `customerName`, phone, items, or amount. `deliveries/page.tsx` assigns/reassigns riders and manages rider accounts, but `listBranchDeliveries()` returns no `riderName` or `deliveryAddress` (both render blank/fallback). |
| A-08 | Rider management & assignment | **75%** | Partially Implemented | `deliveries/page.tsx` creates riders, toggles active/suspended, assigns/reassigns eligible online riders. Missing: rider revocation button (`revoked` status), delivery event history modal, assignment conflict refresh hint. |
| A-09 | Audit logs & analytics | **60%** | Partially Implemented | `DashboardView.tsx` renders 6 analytics widgets (with legacy copy at line 246: `"Placed, confirmed, preparing, or out"`). `AuditView.tsx` only reads legacy `/admin/audit-logs`; V1 branch audit endpoints (`authz-audit-logs`, `catalogue/audit-logs`, `orders/audit-logs`, `outbox-events`) have **no UI**. |
| A-10 | Legacy dead code hygiene | **25%** | Partially Implemented | `admin/src/components/AdminWorkspace.tsx` (1,166 lines) is completely unreferenced dead legacy code left in the repository. |

### 3.3 Kitchen Operations

| ID | Feature | Score | Status | Evidence & Notes |
| --- | --- | :---: | --- | --- |
| K-01 | Kitchen ticket creation | **90%** | Fully Implemented | Atomic inside `transitionOrderStatus()` (`orderLifecycleRepository.mjs:159-168`) on `ACCEPTED` only; never created for `REJECTED`. |
| K-02 | Ticket status transitions | **85%** | Fully Implemented | `QUEUED` → `IN_PREPARATION` → `READY` enforced with `FOR UPDATE`, `expectedCurrentStatus`, and atomic `kitchen_ticket_events` append (`kitchenDineInRepository.mjs`). |
| K-03 | Order-to-ticket association & item display | **50%** | Broken | Backend stores exact `order_items` snapshots cleanly, but Admin UI (`kitchen/page.tsx:162`) reads `it.itemName` instead of `it.name` — items render blank in KDS. |
| K-04 | Duplicate ticket prevention | **90%** | Fully Implemented | `ON CONFLICT (order_id) DO NOTHING` + unique constraint in DB (`005_kitchen_and_dine_in.sql`). |
| K-05 | Kitchen staff authorization | **85%** | Partially Implemented | Backend enforces `kitchen.view` & `kitchen.transition` per branch. UI login gap (`A-01`) blocks seamless `kitchen_staff`-only login experience (nav/home `403`). |
| K-06 | Order readiness propagation | **85%** | Fully Implemented | Transition to `READY` appends outbox event atomically and unlocks pickup handover queue (`pickupDeliveryRepository.mjs:608`). |

### 3.4 Rider Application (`rider/`)

| ID | Feature | Score | Status | Evidence & Notes |
| --- | --- | :---: | --- | --- |
| R-01 | Authentication & session lifecycle | **80%** | Partially Implemented | Separate rider auth (`POST /rider/auth/login`, `/logout`, `/me`) with Bearer token + cookie support, account suspension/revocation invalidation. |
| R-02 | Assigned delivery listing & history | **30%** | Broken | `listRiderDeliveries()` (`pickupDeliveryRepository.mjs:372-380`) runs `SELECT * FROM deliveries WHERE current_rider_id = $1 AND status IN ('ASSIGNED', 'ACCEPTED', 'PICKED_UP')` — **no JOIN to `orders`** and **excludes `DELIVERED`**. Result: **History tab is permanently empty** (`rider/src/app/page.tsx:104-107`). |
| R-03 | Delivery details & customer contact | **25%** | Broken | `rider/src/app/page.tsx:314-357` renders `customerName`, `customerPhone`, `deliveryAddress`, Call & Navigate buttons — all undefined because `listRiderDeliveries()` does not join `orders`. Also missing: order items, instructions, COD/order amount, and Call Branch button. |
| R-04 | Pickup & delivery confirmation | **75%** | Partially Implemented | Backend enforces `ASSIGNED` → `ACCEPTED` → `PICKED_UP` → `DELIVERED` with constant-time 6-digit code verification and single-use hash clearing. UI lacks per-card button loading locks (double-tap risk) and failed-delivery reporting flow. |
| R-05 | Verification-code handling | **85%** | Fully Implemented | SHA-256 hashed, 2h TTL, single-use, cleared on completion (`pickupDeliveryRepository.mjs:465-483`). Raw codes never stored/logged. |
| R-06 | Offline & network recovery behavior | **50%** | Partially Implemented | UI shows offline banner (`navigator.onLine`). No offline retry queue or optimistic state recovery; push registration errors are not surfaced in UI. |
| R-07 | Push notification integration | **70%** | Partially Implemented | FCM HTTP v1 backend hardened (`28a2d3e`, Batch 17) and Capacitor plugin wired with hardened token lifecycle (`6cf1666`). Gaps: cross-tab `navigator.locks` not implemented for web fallback; real-device Android push delivery untested. |
| R-08 | Branch & rider isolation | **90%** | Fully Implemented | Backend enforces `current_rider_id === rider.id` (`403 CROSS_RIDER_ACCESS_DENIED`) and active branch membership on assignment. |

### 3.5 Backend & Database (`api/`)

| ID | Feature | Score | Status | Evidence & Notes |
| --- | --- | :---: | --- | --- |
| B-01 | Route → service → repository integration | **85%** | Partially Implemented | Clean separation across domain repositories and `lib/*` state machines. Gap: `api/server.mjs` is a 3,509-line monolith (maintainability risk) and lacks `PATCH /customer/auth/me` & `POST /customer/auth/change-password`. |
| B-02 | Business transaction boundaries | **95%** | Fully Implemented | Order create/accept/reject, kitchen ticket creation/transition, rider assign/reassign, delivery verify, pickup handover, and outbox enqueue run inside explicit `BEGIN`/`COMMIT`/`ROLLBACK` blocks. |
| B-03 | Idempotency & concurrency | **90%** | Fully Implemented | Order `Idempotency-Key` + payload fingerprint, `FOR UPDATE` row locking on state machines, `FOR UPDATE SKIP LOCKED` outbox claiming, lease heartbeats, dedup constraints. |
| B-04 | Order lifecycle consistency | **95%** | Fully Implemented | Canonical `SUBMITTED` → `ACCEPTED` | `REJECTED` strictly separated from kitchen (`QUEUED`/`IN_PREPARATION`/`READY`) and delivery (`UNASSIGNED`..`DELIVERED`). |
| B-05 | Branch isolation & role authorization | **85%** | Partially Implemented | Centralized `permissions.mjs` + `authorizeBranch()` + `authorizeLegacyBranchOp()` (`97ddc53`, `0dbc778`). Note: `authz.e2e.mjs` has NOT yet executed against disposable PG17/CI. |
| B-06 | Database constraints & indexes | **95%** | Fully Implemented | 40 tables, 45 RLS policies, 57 indexes across `schema.sql` + migrations `004`–`014`, immutable audit tables verified by `verify-privileges.mjs`. |
| B-07 | Outbox & notification reliability | **90%** | Fully Implemented | Transactional outbox, exponential backoff, DLQ, Resend multi-identity adapters + Svix webhook check, FCM HTTP v1 with strict `AbortSignal` timeout + retry classification + token cleanup (`28a2d3e`). |
| B-08 | Error handling & API response contracts | **75%** | Partially Implemented | Correlation IDs & safe errors exist; however contract drift hit 4 UI screens (`branch-pricing`, `kitchen`, `pickup`/`deliveries`, `rider`) and `GET /orders/:id/tracking` wrongly checks CSRF. |
| B-09 | Runtime database privileges (`mfc_app_role`) | **90%** | Fully Implemented | Migrations `008`–`014` applied on live Supabase PG 17.12 (`40` tables, `45` policies); `MIGRATION_DATABASE_URL` separated from runtime `DATABASE_URL`. |

### 3.6 Integration & Operations

| ID | Feature | Score | Status | Evidence & Notes |
| --- | --- | :---: | --- | --- |
| O-01 | Customer → Admin order flow | **75%** | Partially Implemented | Works end-to-end for pickup/delivery orders with global prices; broken for dine-in QR (`C-07`) and branch-specific browsing (`C-03`). |
| O-02 | Admin → Kitchen flow | **45%** | Broken | Ticket is created atomically on `ACCEPTED`, but Admin KDS (`kitchen/page.tsx`) displays blank item names (`A-06`). |
| O-03 | Kitchen → Rider flow | **50%** | Broken | Rider assignment works in DB, but Rider app lacks customer/address/item details and completed history (`R-02`, `R-03`). |
| O-04 | Rider → Customer tracking flow | **45%** | Broken | Tracking projection exists, but signed-in customers hit `403 Invalid CSRF token` on `GET /orders/:id/tracking` (`C-09`). |
| O-05 | Notification propagation | **70%** | Partially Implemented | Backend outbox + FCM + Resend adapters built & unit-tested; blocked on live Resend keys (`api/.env` empty) and real-device FCM test. |
| O-06 | Environment-variable consistency | **50%** | Partially Implemented | **Mismatch:** `rider/src/lib/api.ts:2` uses `NEXT_PUBLIC_API_URL` while `web/` & `admin/` use `NEXT_PUBLIC_MFC_API_URL`. `rider/.env.example` matches `rider/`, `api/.env.example` & `web/.env.example` & `admin/.env.example` are present. `web/.env.example` still lists unused legacy `MFC_MANAGER_PIN=1996`. |
| O-07 | Deployment configuration | **55%** | Partially Implemented | `web/vercel.json` and `admin/vercel.json` exist; no `rider/vercel.json` or `render.yaml` IaC file. `rider/android/app/build.gradle` `release` buildType has **no `signingConfig`** (cannot produce signed Play/production APK yet). |
| O-08 | Logging & operational observability | **65%** | Partially Implemented | `/health` reports `dbReady` + Redis cache stats (`api/server.mjs:503-517`). Missing: outbox backlog/DLQ count, FCM config readiness, structured error tracking (e.g., Sentry), and pending remote CI run for commits `97ddc53`..`28a2d3e`. |

---

## 4. Defect Register

| ID | Severity | Component | File & Line | Evidence & Impact |
| --- | :---: | --- | --- | --- |
| **B19-001** | **P0 — Critical** | Customer Tracking API | `api/server.mjs:1337-1342` | `GET /orders/:id/tracking` wrongly enforces `requireCustomerCsrf` on a safe, read-only GET request. Signed-in customers returning from `/account` or another tab receive `403 Invalid CSRF token`. **Correct remediation:** remove CSRF enforcement from the GET tracking route while preserving customer authentication + ownership, guest access strictly via valid `X-Order-Token`, and branch-scoped staff auth; ensure GET never mutates state. Do NOT work around by adding `X-CSRF-Token` to the tracking client. |
| **B19-002** | **P0 — Critical** | Kitchen Display UI | `admin/src/app/kitchen/page.tsx:18,162`, `api/db/kitchenDineInRepository.mjs:409` | UI reads `it.itemName` & `it.variantLabel`, backend returns `{ id, productId, name, quantity, unit, note }`. Every kitchen ticket item name renders **blank** (`2 × `). |
| **B19-003** | **P0 — Critical** | Branch Pricing UI | `admin/src/app/branch-pricing/page.tsx:17-22,131-162`, `api/lib/pricingEngine.mjs:78-91` | UI reads `effectiveRate`, `effectiveAvailable`, and top-level `overrideRate`. Backend returns `rate`, `available`, and `branchOverride.overrideRate`. Effective price shows `—`, every item displays `Hidden`, saved override inputs stay blank, and toggling always sends `available: true` (cannot hide items). |
| **B19-004** | **P0 — Critical** | Rider Deliveries API & History | `api/db/pickupDeliveryRepository.mjs:372-380`, `rider/src/app/page.tsx:100-107,314-357` | `listRiderDeliveries()` does `SELECT * FROM deliveries` with **no JOIN to `orders`** and filters `status IN ('ASSIGNED','ACCEPTED','PICKED_UP')`. Customer name, phone, address, Call/Navigate buttons are blank, and the **History tab is permanently empty**. |
| **B19-005** | **P0 — Critical** | Dine-In QR Checkout | `web/src/app/qr/[branchCode]/page.tsx:56`, `web/src/features/checkout/CheckoutClient.tsx:66,184-205` | QR flow passes `?table=<code>` which only populates `instructions` text and never sends `fulfillment: "dine_in"` or `dineInSessionId`. Backend rejects `dine_in` without `dineInSessionId` (`api/server.mjs:1079`). End-to-end dine-in ordering is disconnected. |
| **B19-006** | **P1 — High** | Admin V1 Staff Login & Nav | `api/db/repository.mjs:669-687`, `admin/src/components/AdminProvider.tsx:90,159`, `admin/src/components/AdminShell.tsx:28` | `/auth/login` & `/auth/me` do not return `branch_memberships` for V1 roles (`branch_manager`, `order_handover_staff`, `kitchen_staff`). `AdminShell.tsx` sends every role to `/` (`DashboardView`), firing 6 `/admin/analytics/*` calls that return `403`. |
| **B19-007** | **P1 — High** | Admin Pickup & Deliveries Lists | `api/db/pickupDeliveryRepository.mjs:572-580,606-618`, `admin/src/app/pickup/page.tsx:117`, `admin/src/app/deliveries/page.tsx:177-180` | `listBranchDeliveries()` omits `riderName`, `deliveryAddress`, `customerName`. `listPickupReadyQueue()` omits `customerName`, phone, items, and amount. Admin operators lack essential handover/dispatch context. |
| **B19-008** | **P1 — High** | Storefront Branch Pricing | `api/server.mjs:842-887`, `web/src/features/catalog/queries.ts` | `/store` & `/menu` return global catalogue only — never apply branch overrides. Customers see stale global prices/availability until `/orders/quote`. |
| **B19-009** | **P1 — High** | Customer CSRF Persistence | `web/src/components/CustomerAuthContext.tsx:28,45-58` | CSRF token lives only in `sessionStorage` (`mfc_customer_csrf`). Opening a new tab drops the token and breaks authenticated mutations (`addresses`, `preferences`, `push-token`, `verification-code`, `logout`). |
| **B19-010** | **P2 — Medium** | Env Var Inconsistency | `rider/src/lib/api.ts:2`, `web/.env.example:7` | Rider reads `NEXT_PUBLIC_API_URL` while web/admin read `NEXT_PUBLIC_MFC_API_URL`. `web/.env.example` retains obsolete `MFC_MANAGER_PIN=1996`. |
| **B19-011** | **P2 — Medium** | Missing Customer Account Features | `web/src/app/account/AccountClient.tsx`, `api/server.mjs` | No **Resend Verification Email** button on `/account` (endpoint exists), no profile name edit or password change (neither UI nor API route exists), and no Account/Sign-In link in `SiteHeader.tsx` mobile drawer. |
| **B19-012** | **P2 — Medium** | Checkout COD / Payment Gap | `web/src/features/checkout/CheckoutClient.tsx:184-205` | Checkout never sends `paymentMethod` (`cod` vs online). COD validation in `api/server.mjs:1136` is effectively unreachable from the storefront UI. |
| **B19-013** | **P2 — Medium** | Tables QR & Branch Slug | `admin/src/app/tables/page.tsx:120-128,225` | Hardcodes `https://mfc.grkone.in/qr/...`, uses `branchId` instead of `slug`, provides text copy only (no printable QR SVG/PNG), and has no active-session orders/bill view. |
| **B19-014** | **P2 — Medium** | Admin Operational UX & Audit Gaps | `admin/src/components/views/OrdersView.tsx`, `admin/src/app/audit/page.tsx`, `admin/src/components/dashboard/DashboardView.tsx:246` | No auto-polling/new-order alert on `OrdersView`; no variant override UI on `branch-pricing`; no UI for V1 `authz-audit-logs`, `catalogue/audit-logs`, `orders/audit-logs`, or `outbox-events`; legacy copy (`"Placed, confirmed, preparing, or out"`) in `DashboardView.tsx:246`; `AdminWorkspace.tsx` (1,166 lines) is dead legacy code. |
| **B19-015** | **P2 — Medium** | Rider Operational UX & Signing | `rider/src/app/page.tsx`, `rider/android/app/build.gradle:26-30` | No double-tap loading locks on Accept/Pickup/Deliver, no order items/instructions/amount/Call Branch, no failed-delivery flow, push errors not surfaced, and Android `release` buildType has no `signingConfig`. |
| **B19-016** | **P2 — Medium** | Cross-Tab Push Token Concurrency | `web/src/lib/pushTokenCore.ts`, `rider/src/lib/pushTokenCore.ts` | In-memory mutex + epoch counters do not coordinate across multiple browser tabs (`navigator.locks` absent). |
| **B19-017** | **P2 — Medium** | ESLint Baseline & Monorepo CI | `docs/lint-baseline.md`, `.github/workflows/api-ci.yml` | `web/` has 12 `react-hooks/set-state-in-effect` errors & 30 warnings (`continue-on-error: true`); `admin/` & `rider/` have no ESLint config. Commits `97ddc53`, `e15934f`, `0dbc778`, `28a2d3e` are unpushed, so Android CI fix and `authz.e2e.mjs` under `mfc_app_role` remain unverified remotely. |
| **B19-018** | **P2 — Medium** | Operational Readiness & Health | `api/server.mjs:503-517`, `api/.env` | `/health` omits outbox lag/DLQ count and FCM config status; `RESEND_*` API keys and webhook secrets remain empty in local `.env`; no `render.yaml` or `rider/vercel.json`. |

---

## 5. Frontend / Backend Integration Gap Summary

| Screen | Frontend Expects | Backend Actually Returns | Impact |
| --- | --- | --- | --- |
| `admin/src/app/kitchen/page.tsx` | `ticket.items[].itemName`, `variantLabel` | `ticket.items[].name`, `unit`, `note` | Blank item names on KDS |
| `admin/src/app/branch-pricing/page.tsx` | `effectiveRate`, `effectiveAvailable`, `overrideRate` | `rate`, `available`, `branchOverride.overrideRate` | Wrong prices, stuck `Hidden`, broken toggle |
| `admin/src/app/pickup/page.tsx` | `queue[].customerName` | `pickup_handovers.*` + `kitchenStatus` only | Missing customer/items/amount |
| `admin/src/app/deliveries/page.tsx` | `deliveries[].riderName`, `deliveryAddress` | `deliveries.*` only | Blank rider name & address |
| `rider/src/app/page.tsx` | `customerName`, `customerPhone`, `deliveryAddress`, `DELIVERED` rows | `deliveries.*` only, active statuses only | Blank contact/maps + empty History |
| `web/src/app/orders/[orderId]/OrderTrackingClient.tsx` | `GET /orders/:id/tracking` via cookie auth | Enforces `requireCustomerCsrf` on `GET` | `403 Invalid CSRF token` |
| `web/src/features/checkout/CheckoutClient.tsx` | `?table=<code>` → dine-in order | Requires `fulfillment: "dine_in"` + `dineInSessionId` | Dine-in QR disconnected |
| `web/src/features/catalog/queries.ts` | Branch-specific prices/stock | Global `/store` & `/menu` only | Price surprise at checkout |
| `admin/src/components/AdminProvider.tsx` | `user.role` = V1 branch role + `branchId` | Legacy `users.role` (`owner`/`manager`) only | V1 staff land on `403` dashboard |
| `rider/src/lib/api.ts` | `NEXT_PUBLIC_API_URL` | Standard across apps is `NEXT_PUBLIC_MFC_API_URL` | Deployment config drift |

---

## 6. Missing Business Workflows

1. **Dine-In QR Table Session Resolution & Multi-Order Billing** (public safe endpoint to resolve active `tableCode` → open session, attach order as `dine_in`, view session bill in Admin Tables).
2. **Customer Self-Service Profile & Password Change** (`PATCH /customer/auth/me`, `POST /customer/auth/change-password`, resend-verification CTA on `/account`).
3. **Branch-Aware Storefront Browsing** (optional `?branchId=` query on `/store` & `/menu` returning effective rates/availability).
4. **Online Payment / Explicit COD Selection** (V1 checkout selector for `cod` + future payment gateway hook).
5. **Failed Delivery / Return-to-Branch Flow** (rider inability to deliver, cancellation/re-attempt reason logging, admin visibility).
6. **Printable Table QR Codes** (SVG/PNG generation using `branch.slug` and configured storefront base URL).
7. **Admin V1 Audit & Outbox DLQ Console** (surface `authz-audit-logs`, `catalogue/audit-logs`, `orders/audit-logs`, `outbox-events`).

---

## 7. Security & Data-Integrity Findings

### Strengths Confirmed
- Separate identities and session cookies/tokens for **customers**, **staff**, and **riders**.
- Customer identity derived strictly from authenticated session cookie on `POST /orders` (`api/server.mjs:1244-1246`).
- Verification codes for pickup/delivery are SHA-256 hashed, constant-time verified, single-use, 2h TTL, and cleared upon completion.
- All 40 tables have RLS enabled, 45 policies, least-privilege `mfc_app_role` applied on live Supabase PG 17.12, and `MIGRATION_DATABASE_URL` separated from runtime `DATABASE_URL`.
- Outbox events persist atomically with business state transitions; Resend webhooks verify Svix HMAC signatures; FCM provider enforces strict `AbortSignal` timeouts and strips sensitive tokens/keys from logs.

### Risks Requiring Remediation
- **CSRF misuse on `GET /orders/:id/tracking`** (`B19-001`) breaks legitimate reads while providing no CSRF benefit on idempotent GETs.
- **Session-only CSRF persistence** (`B19-009`) encourages users to re-login unnecessarily in new tabs.
- **Unverified remote CI** for `97ddc53`, `e15934f`, `0dbc778`, `28a2d3e` — especially `authz.e2e.mjs` under `mfc_app_role` and Android SDK fix (`B19-017`).
- **Unsigned Android release build** (`B19-015`) — release keystore & signing config must be set outside git before distribution.
- **Missing cross-tab mutex** for web push token cleanup (`B19-016`).
- **Dead legacy `AdminWorkspace.tsx`** (`B19-014`) increases confusion and risk of editing the wrong file.

---

## 8. Prioritized Implementation Roadmap

### P0 Integration & Contract Fixes (Unblock Core Flows)
1. **Fix `GET /orders/:id/tracking`** (`B19-001`): remove `requireCustomerCsrf` from the safe, read-only GET handler (preserve customer ownership, valid guest order-token, and branch-scoped staff auth; do NOT add CSRF headers to GET client requests) and add regression test.
2. **Fix Admin Kitchen Item Display** (`B19-002`): update `kitchen/page.tsx` to read `it.name` and `it.note` (plus add elapsed timer & button lock).
3. **Fix Admin Branch Pricing Contract** (`B19-003`): update `branch-pricing/page.tsx` to read `rate`, `available`, and `branchOverride?.overrideRate`; add variant-level override editing.
4. **Fix Rider Deliveries API & History** (`B19-004`): join `orders` in `listRiderDeliveries()` to return `customerName`, `customerPhone`, `deliveryAddress`, `knownSubtotal`, `instructions`, and line items; support `?includeHistory=true` or return recent `DELIVERED` rows for the History tab.
5. **Wire Dine-In QR Flow** (`B19-005`): add safe table-lookup endpoint + attach `fulfillment: "dine_in"` & `dineInSessionId` in `CheckoutClient.tsx` when table session is active.

### P1 Auth, Operational Data & Storefront Alignment
6. **V1 Staff Role Login & Landing Routing** (`B19-006`): include active `branch_memberships` in `/auth/login` & `/auth/me`; route `kitchen_staff` → `/kitchen`, `order_handover_staff` → `/pickup`, `branch_manager` → `/orders` instead of owner analytics `/`.
7. **Enrich Admin Pickup & Delivery Queues** (`B19-007`): join `orders` & `riders` in `listPickupReadyQueue()` and `listBranchDeliveries()`.
8. **Branch-Aware Storefront Reads** (`B19-008`): support optional `?branchId=` on `/store` & `/menu` returning effective rates/availability.
9. **Fix Customer CSRF Cross-Tab Persistence** (`B19-009`): re-issue/derive CSRF token on `GET /customer/auth/me` or store safely for same-origin tabs.

### P2 Completeness, Hygiene & Release Readiness
10. **Standardize Env Vars & Config** (`B19-010`, `B19-018`): align Rider to `NEXT_PUBLIC_MFC_API_URL` (with fallback), remove `MFC_MANAGER_PIN`, add `rider/vercel.json` / `render.yaml`, enrich `/health` with outbox lag/DLQ & FCM readiness.
11. **Customer Account & Checkout Polish** (`B19-011`, `B19-012`): resend-verification button, edit name / change password API+UI, mobile drawer account link, explicit COD selector in checkout.
12. **Admin & Rider UX Polish + Dead Code Cleanup** (`B19-013`–`B19-016`): delete `AdminWorkspace.tsx`, fix `DashboardView.tsx` legacy wording, add `OrdersView` polling, printable table QR codes + session bill view, V1 audit/DLQ UI tabs, rider double-tap locks / Call Branch / failed-delivery flow, Android release `signingConfig`, and cross-tab `navigator.locks` for web push cleanup.
13. **Lint & Certification Gates** (`B19-017`): push pending commits (`97ddc53`..`28a2d3e` + Batch 19 audit), confirm all 5 GitHub Actions jobs pass (including `authz.e2e.mjs` under `mfc_app_role` and Android APK artifact), add contract tests for every FE/BE pair above, configure live Resend keys & webhook secrets, and run final real-device FCM + end-to-end production smoke test.

---

## 9. Unverified Gates (Explicitly Not Claimed Passed)

- Remote GitHub Actions execution for local commits `97ddc53`, `e15934f`, `0dbc778`, `28a2d3e` (4 commits unpushed on `main`).
- Live PG17 execution of `api/tests/e2e/authz.e2e.mjs` under `mfc_app_role` (syntax-checked only).
- Real-device Android & Web Push FCM delivery end-to-end test.
- Live Resend transactional email sending & webhook delivery (API keys/secrets currently unset in `api/.env`).
- Production Render/Vercel deployment environment variables and signed Android release APK.
