# MFC Restaurant V1 — Domain Architecture & Deliverables

This canonical document defines MFC Restaurant V1 deliverables by **system domain**, not historical build sequence. Temporary implementation status lives separately in [ENGINEERING_PROGRESS_REPORT.md](../reports/ENGINEERING_PROGRESS_REPORT.md).

## Architectural approach
Deliver MFC Restaurant V1 as a modular monolith backed by managed PostgreSQL and three client applications (Customer Website, Admin Dashboard and Rider App). Active V1 branches are **Thagarapuvalasa** (`thagarapuvalasa`) and **Sangivalasa** (`sangivalasa`); **Pydibhimavaram** (`pydibhimavaram`) remains excluded.

---

## 1. Customer Experience
- Single MFC restaurant-only storefront (`web/`) using canonical orange (`saffron`), black (`charcoal`) and cream/canvas tokens (zero legacy `maroon` or `#4A0E14` references).
- Database-driven homepage categories (`categories.is_spotlight`, `sort_order`, `image_url`), active offers banner, popular dishes and database-driven chef combos (`menu_items.is_chef_combo`, `combo_sort_order`). No homepage branch picker and no obsolete Signature Specialties section.
- Responsive desktop (`1440×900`) and mobile (`390×844`) layouts, keyboard accessibility, visible focus and smooth deployment update detection.

## 2. Catalogue
- Nine active restaurant categories only (`biryani`, `curries`, `roti-naans`, `kababs`, `starters`, `fried-chicken`, `noodles`, `fried-rice`, `burgers`); sweets, namkeen, bakery, cakes, pastries, mocktails, milkshakes, beverages and catering are excluded from V1.
- Global base price with optional branch item/variant overrides (`branch_menu_item_overrides`, `branch_variant_overrides`).
- Database-backed **Offers & Promotions** (percentage, fixed-amount, product/category/cart scope, coupons, validity windows, usage limits, single non-stacking evaluation, atomic redemption; schema Migration `022`).
- Targeted entity-aware cache invalidation and microsecond UTC/offset cursor synchronization (`/store/version`, `/menu/items`).

## 3. Cart
- Authenticated-only PostgreSQL cart (`carts`, `cart_items`, Migration `024`) with optimistic concurrency (`409 CART_VERSION_CONFLICT`).
- Line identity keyed by product ID, variant ID and pack multiplier; distinct **unique product count** vs **total unit quantity** display semantics.
- Zero guest cart and zero `localStorage` fallback.

## 4. Checkout
- Mandatory customer authentication (`401 CUSTOMER_AUTH_REQUIRED`) across every new order path.
- Explicit fulfilment mode enum (`dine_in`, `pickup`, `delivery`), server-authoritative quote revalidation, coupon validation and customer-scoped idempotency (`409 IDEMPOTENCY_KEY_CONFLICT`).
- Immutable order line snapshots preserving accepted price, variant/pack multiplier and offer/discount values.

## 5. Fulfilment
- **Dine-in (`dine_in`):** supported through two entry methods — **QR-code ordering** and **staff-assisted ordering** — sharing one validation, pricing, session and order lifecycle pipeline.
- **Pickup (`pickup`):** customer collects the order from the internally assigned active V1 branch (branch allocation details hidden from customers in V1).
- **Delivery (`delivery`):** fulfilled exclusively by **MFC's own riders** (no third-party marketplaces or automated dispatch).

## 6. Reservations
- Separate V1 capability (**not** a fulfilment mode) distinct from physical dining tables and active dine-in sessions (`table_reservations`, immutable `reservation_audit_logs`, Migration `025`).
- Database-enforced overlap prevention via PostgreSQL `btree_gist` exclusion constraint (`23P01` → `409 TABLE_ALREADY_RESERVED`), composite `(table_id, branch_id)` FK and atomic `OPEN` dine-in session creation on check-in.
- Full specification: [TABLE_RESERVATIONS_SPEC_V1.md](../operations/TABLE_RESERVATIONS_SPEC_V1.md).

## 7. Orders
- Parent order lifecycle: `SUBMITTED` → `ACCEPTED` | `REJECTED` (terminal), separate from fulfilment execution and payment status (`unpaid`, `pending`, `paid`, `refunded`, `failed`).
- Parent-order-first locking prevents cancellation races across branch rejection, rider assignment, stop collection, pickup handover, COD collection and kitchen transitions.
- Authorized tracking stops polling at terminal statuses (`COMPLETED`, `REJECTED`, `CANCELLED`, `DELIVERED`, `HANDED_OVER`).

## 8. Kitchen
- One independent logical shared kitchen queue per active V1 branch (`thagarapuvalasa`, `sangivalasa`).
- Accepted orders enter the assigned branch queue automatically with no acknowledgement/claim step.
- Transitions `ACCEPTED` → `PREPARING` → `READY` restricted to authorized branch kitchen staff.

## 9. Delivery
- MFC's own rider fleet with separate rider authentication, Online/Offline availability and dedicated Rider App (`rider/`).
- Authorized branch staff manually assign `READY` delivery orders to eligible Online branch riders via the Admin Dashboard.
- Verification-code handover, idempotent completion, COD safeguards and cross-rider isolation on reassignment.

## 10. Administration
- Separate staff-only Admin Dashboard (`admin/`) with three branch-scoped operational role groups: Branch Manager, Order & Handover Staff, and Kitchen Staff (plus owner global management).
- Covers orders, kitchen KDS, pickup handover, deliveries/riders, dining tables & sessions, table reservations queue, branch pricing overrides, global catalogue & merchandising, offers, staff invitations and immutable audit logs.
- Legacy `/manager` route on `web/` redirects server-side to `NEXT_PUBLIC_ADMIN_URL` when configured.

## 11. Security
- MFC backend owns customer, staff and rider authentication, sessions and authorization; Supabase serves solely as managed PostgreSQL infrastructure.
- Least-privilege `mfc_app_role` (`NOBYPASSRLS`) with strict RLS policies, explicit `REVOKE ALL` on append-only audit tables, CSRF origin/token checks, open-redirect sanitization, rate limits and strict TLS verification.
- Zero service-role secrets, internal branch allocation metadata or cross-customer records exposed to browser clients.

## Change control
Every production schema migration requires peer review, backup/restore rehearsal, forward and rollback scripts (preserving schema-history identifiers such as Migrations `024`, `025` and `026`), live privilege verification and post-deployment smoke checks.
