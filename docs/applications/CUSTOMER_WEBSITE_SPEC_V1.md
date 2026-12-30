# Customer Website Specification — V1

**Status:** Aligned to MFC V1 implementation (active branches: **Thagarapuvalasa** and **Sangivalasa**; **Pydibhimavaram** excluded; restaurant-only catalogue of 9 categories).

## Role
Customer-facing Next.js web storefront for MFC restaurant menu discovery, account management, authenticated PostgreSQL cart, dine-in/pickup/delivery checkout, table reservations and authenticated order tracking.

## Screens
- **Home (`/`):** hero, database-driven restaurant categories (`categories.is_spotlight`, `categories.sort_order`, `categories.image_url`), active offers, popular dishes, database-driven chef combos (`menu_items.is_chef_combo`, `menu_items.combo_sort_order`), gallery, dining experience, heritage, verified reviews & outlets, final CTA. No homepage branch picker and no legacy non-restaurant or maroon styling.
- **Menu & discovery (`/menu`, `/menu/[category]`, `/search`, `/food-court`):** 9 active V1 restaurant categories only; deferred categories return `404` / not-found UI.
- **Cart (`/cart`) & Drawer:** authenticated-only PostgreSQL cart (`GET/POST/PATCH/DELETE /customer/cart`) with optimistic concurrency, pack-multiplier line identity, distinct **unique product count** vs **total quantity** semantics, and zero `localStorage` cart fallback.
- **Checkout (`/checkout`):** authenticated-only (`401 CUSTOMER_AUTH_REQUIRED` if signed out), supports all three canonical fulfilment modes:
  - **Dine-in (`dine_in`):** preserves QR context through login/verification redirects (`?next=`).
  - **Pickup (`pickup`):** internal server-side branch assignment (branch allocation details hidden from customers).
  - **Delivery (`delivery`):** saved/new delivery address, server-side serviceability check, COD eligibility, coupon validation; fulfilled by MFC's own riders.
- **QR dine-in entry (`/qr`, `/qr/[branchCode]`):** validates branch against active V1 allowlist, table ownership and active `OPEN` session; preserves context through auth redirects; rejects excluded/invalid/cross-branch links fail-closed.
- **Table reservations (`/reservations`):** separate feature (**not** a fulfilment mode) — real-time slot availability check, reservation creation, confirmation reference, inline reservation history (**My Reservations**, primary view) and eligible cancellation (`../operations/TABLE_RESERVATIONS_SPEC_V1.md`). All dropdown controls (`resv-duration`, `resv-section-filter`) use `CustomDropdown` with full keyboard and viewport-safe responsive behavior (`360px`, `390px`, `1440px`). The booking confirmation banner preserves a secondary **View in My Account** link to `/account?tab=reservations`.
- **Auth & account (`/login`, `/register`, `/verify-email`, `/reset-password`, `/account`):** backend-managed sessions, email verification required before login, saved addresses, order history (showing offer/discount & payable totals, no internal branch allocation), notifications/push prefs, active sessions.
- **Order tracking (`/orders/[orderId]`):** authorized status projection, verification code generation, verified review submission, polls only while non-terminal and stops on terminal statuses (`COMPLETED`, `REJECTED`, `CANCELLED`, `DELIVERED`, `HANDED_OVER`).
- **Legacy `/manager`:** redirects server-side to `NEXT_PUBLIC_ADMIN_URL` when configured, with a fallback link card when unset. Separate `admin/` application hosts all staff operations.

## Main ordering journey
Discover restaurant menu → sign in → add item/variant to PostgreSQL cart → choose **dine-in** (QR-code or staff-assisted ordering), **pickup**, or **delivery** → server validates mode/context/serviceability & computes authoritative quote (including offers/coupons) → authenticated idempotent submission → `SUBMITTED` (pending staff review) → tracking until terminal status.

## Design system & UI states
Canonical tokens in `web/src/app/globals.css`: MFC **orange** (`saffron` `#ea580c`, `saffron-deep` `#c2410c`), **black** (`charcoal` `#18181b`), and **cream/canvas** (`#ffffff`, `#fff9f3`), with zero `maroon` aliases or `#4A0E14` hexes. Dietary indicators use `leaf` (veg) and `error` (`#dc2626`, non-veg). Define loading, empty, error, stale, unavailable and success states on every data-backed screen.

## Client architecture & sync
Typed Zod-validated API contracts, React Query with targeted entity invalidation (`/store/version` microsecond UTC/offset cursor comparison and overlapping-poll rollback guard), and smooth deployment update detection without data loss. Client state is presentation-only — never authority for price, offers, branch eligibility, permissions, availability or order status.

## Security and accessibility
Backend enforces resource ownership, CSRF origin/token checks and rate limiting. Validate QR context server-side. Protect against XSS (including `\u003c`-escaped JSON-LD and self-contained `global-error.tsx`; `layout.tsx` also reads an optional `x-nonce` header as a Phase 5 hook, though `proxy.ts` does not emit `x-nonce` or enforce CSP yet), CSRF, open redirects (`safeRedirect.ts`), and silent production `localhost` fallbacks (`getPublicApiBase()`, `ManagerDashboard`). Primary branch metadata resolves strictly from active branches via `resolvePrimaryBranch()` (`NEXT_PUBLIC_PRIMARY_BRANCH_ID` → canonical `thagarapuvalasa` → first active branch; returns `null` when all branches are inactive or empty, and `page.tsx` renders an explicit no-active-branch notice instead of falling back to `store.branches[0]`). `authedFetch` clears local customer/CSRF state on HTTP `401` only (never generic `403`). Semantic controls (zero native `<select>` elements enforced by `customDropdown.test.mjs`), keyboard navigation, visible focus, accessible names, contrast, reduced motion and responsive desktop/mobile layouts verified via unit tests (`npm --prefix web test` → `node --experimental-strip-types --test tests/*.test.mjs`) and Playwright (`web/e2e/storefront.spec.ts`).

## Acceptance
All enabled journeys work across desktop (`1440×900`) and mobile (`390×844`, plus `360px` narrow overflow checks); stale/invalid checkout is rejected safely; duplicate submission is idempotent; cart persists in PostgreSQL across reloads; deferred routes/categories are blocked; only the order/reservation owner can view private records.
