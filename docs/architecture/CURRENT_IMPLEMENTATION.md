# Current Implementation Baseline

**Updated:** 2026-12-27 (branch `main`)  
**Purpose:** Accurate snapshot of the current MFC Restaurant V1 repository architecture.

## 1. Repository structure
- **Customer website (`web/`):** Next.js 16.5.1, React 19.3.1, TypeScript 5, Tailwind CSS 4, Zod 4.6.7, `@tanstack/react-query`, Leaflet, Playwright E2E.
  - Routes under `web/src/app/`: `/`, `/menu`, `/menu/[category]`, `/food-court`, `/search`, `/cart`, `/checkout`, `/orders/[orderId]`, `/reservations`, `/branches`, `/branches/[slug]`, `/qr`, `/qr/[branchCode]`, `/login`, `/register`, `/verify-email`, `/reset-password`, `/account`, `/manager` (redirects to `NEXT_PUBLIC_ADMIN_URL`), `/version`.
  - Canonical design tokens: orange (`saffron`), black (`charcoal`) and cream/canvas (`#ffffff`, `#fff9f3`). Zero legacy `maroon` or `#4A0E14` references.
- **Admin dashboard (`admin/`):** Next.js 16.5.1 staff-only operations app covering orders, kitchen KDS, pickup handover, deliveries/riders, dining tables & sessions, table reservations queue (`ReservationsQueueCard`), branch pricing overrides, catalogue & merchandising, offers, staff invitations and audit logs.
- **Rider app (`rider/`):** Dedicated Next.js static export + Capacitor Android wrapper for MFC's own riders (availability toggle, assigned deliveries, verification-code handover, completion).
- **Backend API (`api/`):** Node.js >= 20 ESM, `http.createServer`, `pg` (managed PostgreSQL), optional `redis` TLS caching.
  - Core domains: customer auth/account, authenticated PostgreSQL cart, restaurant catalogue & offers, quote/order/idempotency, multi-branch internal allocation, kitchen queues, dine-in sessions, table reservations, own-rider delivery, transactional outbox & FCM/ZeptoMail adapters (Resend retained only as legacy fallback).

## 2. Database schema & authoritative configuration (PostgreSQL)
All tables enable Row Level Security (RLS) with least-privilege runtime role `mfc_app_role` (`NOBYPASSRLS`):
- `branches` — two active V1 branches (`thagarapuvalasa`, `sangivalasa`); `pydibhimavaram` remains inactive/excluded.
- `categories` — 9 active restaurant categories (`biryani`, `curries`, `roti-naans`, `kababs`, `starters`, `fried-chicken`, `noodles`, `fried-rice`, `burgers`) with `image_url`, `is_spotlight` and `sort_order` (Migration `026`).
- `menu_items` & `menu_item_variants` — restaurant dishes, descriptions, pack-size variants, `is_chef_combo` and `combo_sort_order` (Migration `026`), plus branch-level override tables (`branch_menu_item_overrides`, `branch_variant_overrides`).
- `offers`, `offer_products`, `offer_categories`, `offer_redemptions` — database-backed promotions and atomic coupon redemption (Migration `022`).
- `carts`, `cart_items` — authenticated-only PostgreSQL cart with optimistic concurrency (Migration `024`).
- `dining_tables`, `dine_in_sessions`, `table_reservations`, `reservation_audit_logs` — live dine-in seating/sessions and separate reservation capability with `btree_gist` overlap exclusion and immutable audit trigger (Migration `025`).
- `orders`, `order_items`, `order_status_events`, `order_branch_groups`, `deliveries`, `delivery_stops`, `payment_events` — immutable order snapshots, internal allocation, own-rider delivery and payment tracking.
- `customers`, `customer_sessions`, `customer_addresses`, `customer_tokens`, `customer_reviews` — backend-managed customer identity domain.
- `users`, `sessions`, `staff_branch_memberships`, `staff_invitations`, `audit_logs`, `authorization_audit_logs`, `catalogue_price_audit_logs` — staff authorization and immutable audit tables.
- Migration `027_restaurant_only_cleanup.sql` safely disables any legacy non-restaurant menu items and removes unreferenced non-restaurant category rows without altering historical orders.

## 3. Caching & sync architecture
- **Backend (`api/lib/redisClient.mjs` + `api/lib/cache.mjs`):** Optional `node-redis` TLS client with single-flight deduplication, bounded hot-key locks and targeted post-commit invalidation (`invalidateProduct`, `invalidateBranchOverride`, `invalidateBranch`). `POST /orders/quote` and `POST /orders` always bypass cache via `getFreshStore()`.
- **Frontend (`web/`):** `@tanstack/react-query` paired with `StoreSyncPoller` and `cataloguePatchCore.ts` performing targeted item patching, microsecond UTC/offset cursor comparison and overlapping-poll rollback safety.

## 4. Fulfilment, cart, ordering & reservations
- **Cart & checkout:** Authenticated-only PostgreSQL cart with pack-multiplier line identity, distinct unique-product and total-unit counts, zero `localStorage` fallback, mandatory login (`401 CUSTOMER_AUTH_REQUIRED`), server-authoritative pricing/offers and customer-scoped idempotency (`409 IDEMPOTENCY_KEY_CONFLICT`).
- **Fulfilment modes:**
  - **Dine-in (`dine_in`):** QR-code ordering (`/qr`, `/qr/[branchCode]`) and staff-assisted ordering share one validation/quote/session/order pipeline.
  - **Pickup (`pickup`):** internal server-side branch assignment (branch allocation metadata hidden from customers in V1).
  - **Delivery (`delivery`):** server-side serviceability & COD radius validation; fulfilled by MFC's own riders via manual branch assignment once `READY`.
- **Table reservations (`/reservations`):** separate booking capability (not a fulfilment mode); check-in atomically opens an `OPEN` dine-in session linked to the assigned table.
- **Tracking (`/orders/[orderId]`):** polls only while non-terminal and stops on terminal statuses (`COMPLETED`, `REJECTED`, `CANCELLED`, `DELIVERED`, `HANDED_OVER`).

## 5. Transactional email delivery
- **Primary provider:** Zoho ZeptoMail REST API v1.1 (`api/lib/zeptomailProvider.mjs`), defaulting to the India endpoint (`https://api.zeptomail.in/v1.1/email`, overridable via `ZEPTOMAIL_API_URL` or `ZEPTOMAIL_REGION`).
- **Four public business sender identities** (`api/lib/emailIdentities.mjs`), each supporting an independent token (`ZEPTOMAIL_API_KEY_<IDENTITY>`) or a shared fallback (`ZEPTOMAIL_API_KEY` / `ZEPTOMAIL_TOKEN`):
  - `notifications` — `MFC Notifications <noreply@mfc.grkone.in>` (verification, password reset, security alerts)
  - `orders` — `MFC Orders <orders@mfc.grkone.in>` (order updates, cancellations)
  - `support` — `MFC Customer Support <support@mfc.grkone.in>` (customer assistance & reply-to)
  - `accounts` — `MFC Accounts <accounts@mfc.grkone.in>` (billing, payments, refunds)
- **Legacy fallback:** Resend (`api/lib/resendProvider.mjs` and `/webhooks/resend`) remains in the codebase only when `EMAIL_PROVIDER=resend` is explicitly set or when Resend credentials are present without ZeptoMail keys.
- **Safety:** Tokens are normalized automatically if pasted with a `Zoho-enczapikey ` prefix, requests support strict `AbortSignal` timeouts, and secrets/raw auth tokens are never logged. Click tracking should stay disabled on ZeptoMail Mail Agents handling auth emails so verification/reset URLs are not rewritten.
