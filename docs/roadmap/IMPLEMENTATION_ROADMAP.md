# MFC Restaurant V1 — Product Capabilities Overview

This document summarizes the canonical V1 capability structure by domain for **Manikanta Food Court (MFC) Restaurant V1** across its two active branches (**Thagarapuvalasa** and **Sangivalasa**; **Pydibhimavaram** excluded). For temporary implementation progress, see [ENGINEERING_PROGRESS_REPORT.md](../reports/ENGINEERING_PROGRESS_REPORT.md).

## 1. Customer experience
Single restaurant-only customer website (`web/`) with canonical orange, black and cream styling, database-driven homepage categories and chef combos, offers display, verified customer reviews, account management, order tracking and table reservations. No group directory, no obsolete Signature Specialties section, no catering storefront and no deferred sweets/bakery/beverages categories.

## 2. Catalogue, pricing and offers
PostgreSQL-backed restaurant catalogue of 9 active categories with global base prices, branch-level item/variant overrides, targeted entity-aware cache invalidation and database-backed **Offers & Promotions** (percentage, fixed-amount, product/category/cart, coupons, limits, atomic redemption).

## 3. Authenticated cart and checkout
Authenticated-only PostgreSQL cart (optimistic concurrency, pack-multiplier line identity, distinct unique-product and total-unit counts; no `localStorage` fallback). Server-authoritative quotes, coupon validation, customer-scoped idempotency and mandatory login before order placement.

## 4. Fulfilment modes
- **Dine-in (`dine_in`):** QR-code ordering and staff-assisted ordering (two entry methods of the same fulfilment mode).
- **Pickup (`pickup`):** customer collects the order from the internally assigned active V1 branch.
- **Delivery (`delivery`):** MFC's own riders deliver the order (manual branch assignment once `READY`; no third-party dispatch).

## 5. Table reservations (separate capability)
Dedicated booking capability (**not** a fulfilment mode) with live availability, PostgreSQL `btree_gist` overlap prevention, staff approval/rescheduling/check-in (opening an `OPEN` dine-in session), customer cancellation guard and immutable audit logs.

## 6. Orders, kitchen and delivery operations
Parent-order lifecycle (`SUBMITTED` → `ACCEPTED` | `REJECTED`), single shared kitchen queue per active V1 branch (`ACCEPTED` → `PREPARING` → `READY`), pickup verification handover and own-rider delivery transitions with parent-order-first concurrency locking.

## 7. Administration and security
Separate Admin Dashboard (`admin/`) enforcing branch-scoped permissions across Branch Manager, Order & Handover Staff and Kitchen Staff roles (plus owner global management). Backend-owned authentication, least-privilege `mfc_app_role` RLS, CSRF checks, strict TLS and immutable audit tables.

## Out of scope / deferred
- Multi-business marketplace, group directory and cross-business checkout.
- Independent sweets, bakery, namkeen, cakes, pastries, mocktails, milkshakes, beverages and catering storefronts/workflows.
- Pydibhimavaram branch activation.
- Loyalty, gift cards and subscriptions.
- Online payment gateway (pending a later approved release gate).
- Third-party delivery partner integration and automated rider dispatch.
