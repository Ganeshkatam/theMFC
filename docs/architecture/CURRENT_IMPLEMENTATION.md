# Current Implementation Baseline

**Inspection target:** branch `main` (updated 2026-12-22)  
**Purpose:** accurate snapshot of the live repository implementation.

## 1. Repository structure observed
- **Customer storefront:** `web/` (Next.js 16.5.1, React 19.3.1, TypeScript 5, Tailwind CSS 4, Zod 4.6.7, `@tanstack/react-query`, Leaflet).
  - Routes under `web/src/app/`: `/`, `/menu`, `/menu/[category]`, `/sweets`, `/namkeen`, `/bakery`, `/food-court`, `/search`, `/cart`, `/checkout`, `/orders/[orderId]`, `/branches`, `/branches/[slug]`, `/catering`, `/qr`, `/qr/[branchCode]`, `/manager`, `/version`.
  - Feature modules under `web/src/features/` (`branches`, `cart`, `catalog`, `checkout`).
  - Shared UI/state under `web/src/components/` (`SiteHeader`, `MenuMegaDropdown`, `MenuExplorer`, `ProductDetailModal`, `CartContext`, `CartDrawer`, `LocationContext`, `LocationPickerModal`, `QueryProvider`, `StoreSyncPoller`).
- **Admin dashboard:** `admin/` (Next.js 16.5.1, React 19, TypeScript 5, Tailwind CSS 4) with overview analytics, orders, catalogue, branches, staff, audit logs, and brand settings.
- **Backend API:** `api/` (Node.js >= 20 ESM, `http.createServer`, `pg` for Supabase PostgreSQL, `redis` `node-redis` for optional TLS caching).
  - Core modules: `api/server.mjs`, `api/db/repository.mjs`, `api/db/migrate.mjs`, `api/db/schema.sql`, `api/db/analytics.mjs`, `api/lib/redisClient.mjs`, `api/lib/cache.mjs`, `api/lib/branchHours.mjs`, `api/lib/fulfillmentRouter.mjs`, `api/lib/cartGrouping.mjs`.
  - Automated tests: `api/tests/*.test.mjs` (**32/32 passing**).

## 2. Database schema & authoritative configuration (PostgreSQL / Supabase)
All tables enable Row Level Security (RLS) with no public browser policies; only the standalone API connects via `DATABASE_URL`:
- `brand_settings` — brand metadata, floor showcase, and **`fulfillmentRules`** (`maxDeliveryRadiusKm`, `maxPickupRadiusKm`, `maxCodRadiusKm` — strictly database-driven).
- `branches` — 3 active branches (`thagarapuvalasa`, `sangivalasa`, `pydibhimavaram`) with hours, contacts, `image_url`, `latitude`, and `longitude`.
- `categories` — 17 single-purpose categories (`sweets`, `namkeen`, `bakery`, `cakes`, `pastries`, `biryani`, `curries`, `roti-naans`, `kababs`, `starters`, `fried-chicken`, `noodles`, `fried-rice`, `burgers`, `mocktails`, `milkshakes`, `beverages`).
- `menu_items` — 212 individual menu records (including 191 dishes & printed prices from the MFC family dining menu cards).
- `menu_item_variants` — normalized pack-size variants (`250 g`, `500 g`, `1 kg` with `multiplier`, optional `override_rate`, `available`, `sort_order`).
- `orders`, `order_items`, `order_status_events` — transactional order records with `idempotency_key`, `idempotency_fingerprint`, `access_token_hash`, and unique branch-prefixed IDs (`MFC<BR><timestamp36><hex8>`).
- `users`, `sessions`, `audit_logs` — owner/manager auth (atomic first-owner bootstrap via advisory lock), session management, and audit trail.

## 3. Caching & sync architecture
- **Backend (`api/lib/redisClient.mjs` + `api/lib/cache.mjs`):**
  - Optional shared `node-redis` TLS client configured via `REDIS_URL`, `CACHE_ENABLED`, `CACHE_NAMESPACE`, `CACHE_VERSION`.
  - Graceful fallback to PostgreSQL when Redis is disabled, unconfigured, or unreachable.
  - Domain TTLs with ±10% jitter, versioned keys, single-flight in-process deduplication, bounded hot-key locks, and domain-specific post-commit invalidation (`invalidateProduct`, `invalidateCategory`, `invalidateBranch`, `invalidateHomepage`).
  - `POST /orders/quote` and `POST /orders` **always bypass Redis** via `getFreshStore()` to guarantee authoritative prices and availability.
  - `GET /health` exposes safe cache status (`enabled`, `mode`, `redisReady`, `hitRatio`, `invalidationFailures`, `pendingInvalidations`, `avgRedisLatencyMs`).
- **Frontend (`web/`):**
  - Centralized `@tanstack/react-query` client (`staleTime: 60s`, `gcTime: 10m`, `refetchOnWindowFocus: false`, `refetchOnMount: false`).
  - `StoreSyncPoller` polls `GET /store/version` every 30s while the tab is visible (paused on `/checkout`) and silently refreshes only when `updatedAt` changes.
- **CDN headers:** `public, max-age=0, s-maxage=15, stale-while-revalidate=30` on `GET /store`, `/menu`, `/branches` only; `no-store, private` on auth, admin, order, and quote endpoints.

## 4. Location, fulfilment routing, cart & ordering
- **Location experience:** Header, cart drawer, full cart page, and checkout use customer location/address (`LocationContext` + `LocationPickerModal`) with structured fields (**Door/Flat No.**, **Street/Area/Landmark**, **City/Locality**, **6-digit PIN**). Geolocation is never requested on initial page load.
- **Server-side routing (`POST /location/resolve`, `api/lib/fulfillmentRouter.mjs`):** Scores eligible branches by operating status, verified hours, PIN match, capabilities (`delivery`, `pickup`, `dineIn`, `catering`), product availability, and distance. Approximate IP location (`ip-approx`) is never treated as a verified delivery destination.
- **Strict COD enforcement:** `maxCodRadiusKm` (from `brand_settings.data.fulfillmentRules`) is enforced unconditionally on `POST /orders`, even when `branchId` is explicitly supplied.
- **Multi-location cart awareness:** Items requiring different fulfilment groups (`grp-bakery-sweets`, `grp-kitchen-dining`, `grp-general`) trigger an explicit confirmation modal before mutating the cart.
- **Saved-address confirmation at checkout:** Reuses already-provided delivery addresses and requires explicit checkbox confirmation (`Yes, deliver to this saved address`) before submitting.
- **Pack variant validation:** `resolveOrderLinePack()` validates every `packMultiplier` strictly against PostgreSQL `menu_item_variants` rows.
- **Order privacy & idempotency:** Public `GET /orders/:orderId` redacts PII unless authorized via `X-Order-Token` header. `POST /orders` enforces `Idempotency-Key` + payload fingerprint (`409` on mismatch). Order status transitions use `ALLOWED_ORDER_TRANSITIONS` with `SELECT ... FOR UPDATE`.

## 5. Known gaps / pending items
- Customer accounts / authentication (`D-17`) are not yet implemented; storefront checkout is currently guest-based.
- Online payment gateway & automated rider dispatch are deferred (Cash/UPI collection first).
- 2 category images (`mocktails`, `milkshakes`) are awaiting image-generation quota reset and temporarily reuse existing beverage/combo images.
- Live Render + Upstash Redis production telemetry (p50/p95/p99, DB connections, Redis hit ratio) has not yet been benchmarked under traffic.
- `api/data/mfc-store.json` is retained only for initial empty-database seeding in `api/db/migrate.mjs`, not runtime fallback.
