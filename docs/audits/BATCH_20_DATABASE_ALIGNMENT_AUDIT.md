# MFC V1 — Batch 20: Database Decision-Alignment Audit

**Date:** 2026-12-23  
**Repository:** `Ganeshkatam/theMFC` (`main`)  
**Audited Commit:** `6f60cdb` (Batch 19B complete)  
**Mode:** Read-only audit (**no schema edits, no new migrations, no DB resets, no push/deploy**)  
**Database Baseline:** `api/db/schema.sql` + migrations `004`–`015` (`40` tables, `45` RLS policies on PG 17.12 / PG 18.6; **note:** migration `015` has not yet been applied to production Supabase)

---

## 1. Current Schema Inventory (All 40 Tables)

### A. Brand, Branches & Global/Branch Catalogue (7 tables)

| Table | PK | Key FKs & Constraints | RLS / `mfc_app_role` | Notes |
| --- | --- | --- | --- | --- |
| `brand_settings` | `id` (`'default'`) | — | RLS ON / CRUD | JSONB `data`, `updated_at` |
| `branches` | `id` | `slug UNIQUE`, hour range `CHECK`s (0–23, 0–59) | RLS ON / CRUD | **Missing:** `active`, `created_at`, DB-backed COD/radius config |
| `categories` | `id` | `floor IN ('ground','first')` | RLS ON / CRUD | Ordered by `sort_order` |
| `menu_items` | `id` | `category_id -> categories RESTRICT`, `rate >= 0 OR NULL`, `rate_source` CHECK, `image_url` non-empty | RLS ON / CRUD | Has `description` (mig `009`) + legacy `note` |
| `menu_item_variants` | `id` (`BIGSERIAL`) | `menu_item_id -> menu_items CASCADE`, `UNIQUE(menu_item_id, label)`, `multiplier (0,20]` | RLS ON / CRUD | Seeded `250g/500g/1kg` for `per kg` categories |
| `branch_menu_item_overrides` | `id` (`BIGSERIAL`) | `branch_id -> branches CASCADE`, `menu_item_id -> menu_items CASCADE`, `UNIQUE(branch_id, menu_item_id)` | RLS ON / CRUD | `override_rate`, `available` (nullable inherit), `visible` |
| `branch_variant_overrides` | `id` (`BIGSERIAL`) | `branch_id -> branches CASCADE`, `variant_id -> menu_item_variants CASCADE`, `UNIQUE(branch_id, variant_id)` | RLS ON / CRUD | `override_rate`, `available` (nullable inherit) |

### B. Identity & Authorization Domains (10 tables — 3 strictly separated identities)

| Table | Domain | PK | Key FKs & Constraints | RLS / `mfc_app_role` | Notes |
| --- | --- | --- | --- | --- | --- |
| `users` | Staff | `id` | `email UNIQUE`, `role IN ('owner','manager')`, `branch_id -> branches SET NULL` | RLS ON / CRUD | Legacy role overlaps with `staff_branch_memberships` |
| `sessions` | Staff | `id` | `user_id -> users CASCADE`, `token_hash UNIQUE` | RLS ON / CRUD | Missing index on `expires_at` |
| `staff_branch_memberships` | Staff | `id` | `user_id -> users CASCADE`, `branch_id -> branches RESTRICT`, `UNIQUE(user_id, branch_id)`, 3 canonical roles, 4 statuses | RLS ON / CRUD | `extra_permissions JSONB` present & active in `permissions.mjs` |
| `staff_invitations` | Staff | `id` | `user_id -> users CASCADE`, `branch_id -> branches RESTRICT`, `token_hash UNIQUE` | RLS ON / CRUD | Missing `CHECK(expires_at > created_at)` & pending-invite uniqueness |
| `customers` | Customer | `id` | `email UNIQUE`, `email_verified`, `active` | RLS ON / CRUD | Email + password only (no phone/OTP column in V1) |
| `customer_sessions` | Customer | `id` | `customer_id -> customers CASCADE`, `token_hash UNIQUE`, `csrf_token_hash` | RLS ON / CRUD | Missing index on `expires_at` |
| `customer_addresses` | Customer | `id` | `customer_id -> customers CASCADE`, `tag` CHECK, 6-digit `pin` regex | RLS ON / CRUD | Missing partial unique index for 1 default address per customer |
| `customer_tokens` | Customer | `id` | `customer_id -> customers CASCADE`, `purpose IN ('email_verify','password_reset')`, `token_hash UNIQUE` | RLS ON / CRUD | Single-use via `used_at` |
| `riders` | Rider | `id` | `email UNIQUE`, `phone UNIQUE`, `status IN ('active','suspended','revoked')`, `available` | RLS ON / CRUD | Isolated from staff & customers |
| `rider_sessions` | Rider | `id` | `rider_id -> riders CASCADE`, `token_hash UNIQUE` | RLS ON / CRUD | Missing index on `expires_at` |
| `rider_branch_memberships` | Rider | `id` | `rider_id -> riders CASCADE`, `branch_id -> branches RESTRICT`, `UNIQUE(rider_id, branch_id)` | RLS ON / CRUD | Good |

*(Count note: 11 tables in Identity & Auth section — `users`, `sessions`, `staff_branch_memberships`, `staff_invitations`, `customers`, `customer_sessions`, `customer_addresses`, `customer_tokens`, `riders`, `rider_sessions`, `rider_branch_memberships`.)*

### C. Orders, Kitchen, Dine-In, Pickup & Delivery (10 tables)

| Table | PK | Key FKs & Constraints | RLS / `mfc_app_role` | Notes |
| --- | --- | --- | --- | --- |
| `orders` | `id` | `branch_id -> branches RESTRICT`, `customer_id -> customers SET NULL`, `dine_in_session_id -> dine_in_sessions SET NULL`, `reviewed_by -> users SET NULL`, `fulfillment IN ('pickup','delivery','dine_in')`, `status IN ('SUBMITTED','ACCEPTED','REJECTED')`, `idempotency_key UNIQUE` | RLS ON / CRUD | **Missing:** `payment_method`, `payment_status`, composite FK `(dine_in_session_id, branch_id)`, fulfillment/session/address CHECKs; **redundant:** partial + full unique index on `idempotency_key` |
| `order_items` | `id` (`BIGSERIAL`) | `order_id -> orders CASCADE`, `product_id -> menu_items RESTRICT`, `quantity > 0` | RLS ON / CRUD | **Missing:** `variant_id`, `pack_multiplier`, `price_source` snapshot columns |
| `order_status_events` | `id` (`BIGSERIAL`) | `order_id -> orders CASCADE`, `status IN ('SUBMITTED','ACCEPTED','REJECTED')` | RLS ON / CRUD | Retains `legacy_status` |
| `dining_tables` | `id` | `branch_id -> branches RESTRICT`, `UNIQUE(branch_id, table_code)`, `UNIQUE(id, branch_id)` (mig `015`), `capacity 1..50` | RLS ON / CRUD | Good |
| `dine_in_sessions` | `id` | Composite FK `(table_id, branch_id) -> dining_tables(id, branch_id)` (mig `015`), partial unique `OPEN` per `table_id`, `status IN ('OPEN','CLOSED')` | RLS ON / CRUD | Good (pending mig `015` on prod Supabase) |
| `kitchen_tickets` | `id` | `order_id UNIQUE -> orders RESTRICT`, `branch_id -> branches RESTRICT`, `status IN ('QUEUED','IN_PREPARATION','READY')` | RLS ON / CRUD | **Missing:** composite FK `(order_id, branch_id)` |
| `kitchen_ticket_items` | `id` (`BIGSERIAL`) | `ticket_id -> kitchen_tickets CASCADE`, `order_item_id -> order_items SET NULL`, `quantity > 0` | RLS ON / CRUD | Good |
| `deliveries` | `id` | `order_id UNIQUE -> orders RESTRICT`, `branch_id -> branches RESTRICT`, `current_rider_id -> riders SET NULL`, 5-state CHECK | RLS ON / CRUD | **Missing:** composite FK `(order_id, branch_id)`, partial index `(current_rider_id, status, delivered_at DESC)` |
| `delivery_assignments` | `id` | `delivery_id`, `order_id`, `branch_id`, `rider_id` separate FKs; partial unique `ACTIVE` per `delivery_id` | RLS ON / CRUD | **Missing:** composite FK `(delivery_id, order_id, branch_id)` |
| `pickup_handovers` | `id` | `order_id UNIQUE -> orders RESTRICT`, `branch_id -> branches RESTRICT`, immutable-after-`COMPLETED` trigger | RLS ON / CRUD | **Missing:** composite FK `(order_id, branch_id)` |

### D. Notifications, Outbox & Device Tokens (6 tables)

| Table | PK | Key FKs & Constraints | RLS / `mfc_app_role` | Notes |
| --- | --- | --- | --- | --- |
| `outbox_events` | `id` | `branch_id -> branches RESTRICT`, `customer_id -> customers SET NULL`, `idempotency_key UNIQUE`, 10 `event_type`s, 5 statuses, `max_attempts 1..20` | RLS ON / CRUD | Good |
| `customer_notification_preferences` | `customer_id` | `customer_id -> customers CASCADE` | RLS ON / CRUD | Has unused `sms_enabled`; **missing:** `push_enabled` |
| `notification_templates` | `(template_key, channel)` | `channel IN ('email','sms','in_app')` | RLS ON / CRUD | **Missing:** `'push'` channel (drift vs mig `014`) |
| `notification_deliveries` | `id` | `outbox_event_id -> outbox_events RESTRICT`, `dedup_key UNIQUE`, `channel IN ('email','sms','in_app','push')` (mig `014`) | RLS ON / CRUD | Good |
| `rider_device_tokens` | `id` | `rider_id -> riders CASCADE`, `token UNIQUE`, `platform IN ('android','ios','web')` | RLS ON / CRUD | Good |
| `customer_device_tokens` | `id` | `customer_id -> customers CASCADE`, `token UNIQUE`, `platform IN ('web','android','ios')` | RLS ON / CRUD | Good |

### E. Audit Tables (6 tables: 5 immutable V1 + 1 legacy)

| Table | Append-Only Trigger | `mfc_app_role` Grants | Notes |
| --- | :---: | :---: | --- |
| `authorization_audit_logs` | Yes | `SELECT, INSERT` | Canonical V1 |
| `catalogue_price_audit_logs` | Yes | `SELECT, INSERT` | Canonical V1 |
| `order_lifecycle_audit_logs` | Yes | `SELECT, INSERT` | Canonical V1 |
| `kitchen_ticket_events` | Yes | `SELECT, INSERT` | Canonical V1 |
| `delivery_events` | Yes | `SELECT, INSERT` | Canonical V1; **missing** composite FK `(delivery_id, order_id, branch_id)` |
| `audit_logs` (legacy) | **No** | `SELECT, INSERT, UPDATE, DELETE` | **Gap:** mutable by `mfc_app_role` |

**Total Table Check:** `7 + 11 + 10 + 6 + 6 = 40` tables (matches `privilege-manifest.json` exactly).

---

## 2. Approved V1 Business Decision Matrix

| Domain | Approved V1 Decision | Schema Status |
| --- | --- | --- |
| Customer Auth | Email + password only (no SMS/OTP); email verification & password reset required; HttpOnly cookie + CSRF; multi-device sessions | **Aligned** |
| Staff Identity | Existing `users` table preserved; 3 canonical operational roles (`branch_manager`, `order_handover_staff`, `kitchen_staff`) in `staff_branch_memberships`; owner kept global | **Aligned (dual-role column documented)** |
| Rider Identity | Strictly separated from staff & customers (`riders`, `rider_sessions`, `rider_branch_memberships`) | **Aligned** |
| Branch Catalogue & Pricing | Single global catalogue; branch item & variant overrides (`branch variant > global variant > branch item > global item`); immutable price audit | **Aligned** (`order_items` missing variant/price_source snapshot) |
| Order Lifecycle | Canonical `SUBMITTED` → `ACCEPTED` \| `REJECTED`; preserve historical order IDs & price snapshots; idempotency keys | **Aligned** (redundant idempotency index + missing payment fields) |
| Payments (V1) | Cash on Delivery (COD) validated for delivery radius; no online payment gateway yet | **Gap (`DB-GAP-001`)**: COD validated in API, **never persisted** |
| Kitchen & Dine-In | Separate `QUEUED` → `IN_PREPARATION` → `READY`; unique ticket per accepted order; 1 `OPEN` session per table; branch-consistent table/session | **Aligned** (mig `015` pending prod; missing composite FKs on `kitchen_tickets` & `orders`) |
| Pickup & Delivery | Separate 5-state delivery machine; hashed 6-digit single-use codes; immutable event history; manual rider assignment | **Aligned** (missing composite FKs on `deliveries`/`assignments`/`handovers`/`events`) |
| Notifications | Zoho ZeptoMail REST API v1.1 (4 distinct email identities, owner inbox excluded; migrated from Resend on 2026-12-27), FCM push (web + Android), in-app; **SMS explicitly excluded from V1** | **Gap (`DB-GAP-005`)**: missing `push_enabled` pref & `'push'` template channel; `sms_enabled` deprecated |
| Security & Runtime Role | Least-privilege `mfc_app_role` (`NOBYPASSRLS`, no DDL); `anon`/`authenticated` revoked; trusted-backend RLS (`USING (TRUE)`) | **Aligned** (`audit_logs` legacy table still mutable) |
| Migrations | Additive, versioned, idempotent migrations; no destructive resets | **Gap (`DB-GAP-013`)**: no `schema_migrations` ledger table |

---

## 3. Schema-to-Decision Gap Register

| ID | Severity | Domain | Finding & Exact Gap | Recommended Additive Fix |
| --- | :---: | --- | --- | --- |
| **DB-GAP-001** | **High** | Orders / Payments | `orders` has no `payment_method` or `payment_status` column (`POST /orders` checks `paymentMethod === "cod"` and discards it). | Add `payment_method TEXT` (`cod`, `pay_at_counter`, `online_pending`, nullable/default `'pay_at_counter'` for pickup/dine_in or `'cod'` for delivery) & `payment_status TEXT` (`unpaid`, `paid`, `refunded`, default `'unpaid'`). |
| **DB-GAP-002** | **High** | Cross-Branch Integrity | `kitchen_tickets`, `deliveries`, `delivery_assignments`, `pickup_handovers`, `delivery_events`, and `orders.dine_in_session_id` use separate FKs instead of composite `(id, branch_id)` FKs. | Add `UNIQUE(id, branch_id)` on `orders`, `dine_in_sessions`, and `UNIQUE(id, order_id, branch_id)` on `deliveries`; add matching composite FKs via migration `016`. |
| **DB-GAP-003** | **High** | Pricing Auditability | `order_items` lacks `variant_id`, `pack_multiplier`, and `price_source` snapshot columns. | Add nullable `variant_id BIGINT REFERENCES menu_item_variants(id) ON DELETE SET NULL`, `pack_multiplier DOUBLE PRECISION`, and `price_source TEXT`. |
| **DB-GAP-004** | **Medium** | Order Invariants | No DB `CHECK` ensuring `dine_in <=> dine_in_session_id IS NOT NULL`, `delivery => non-empty delivery_address`, or `REJECTED => non-empty rejection_reason`. | Add `NOT VALID` CHECK constraints (preserving any historical legacy rows) and enforce on all new writes. |
| **DB-GAP-005** | **Medium** | Notifications | `customer_notification_preferences` lacks `push_enabled` (push shares `in_app_enabled`) and retains unused `sms_enabled`. `notification_templates.channel` lacks `'push'`. | Add `push_enabled BOOLEAN NOT NULL DEFAULT TRUE`; widen `notification_templates.channel` CHECK to include `'push'`. Retain `sms_enabled` (no destructive drop) marked deprecated. |
| **DB-GAP-006** | **Medium** | Branches | `branches` lacks `active`, `created_at`, `cod_enabled`, `delivery_radius_km`. | Add `active BOOLEAN NOT NULL DEFAULT TRUE`, `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`, `cod_enabled BOOLEAN NOT NULL DEFAULT TRUE`, `delivery_radius_km DOUBLE PRECISION` (nullable = use global rule). |
| **DB-GAP-007** | **Medium** | Staff Identity | Dual representation: `users.role` (`owner`/`manager`) + `users.branch_id` alongside `staff_branch_memberships`. | Keep both for backward compatibility; document `users.role='owner'` as platform super-admin and `staff_branch_memberships` as authoritative for branch ops. Do NOT merge or drop in V1. |
| **DB-GAP-008** | **Medium** | Legacy Audit Security | Legacy `audit_logs` has no append-only trigger and grants `UPDATE, DELETE` to `mfc_app_role` (unlike the 5 V1 audit tables). | Decision needed: either harden `audit_logs` to `SELECT, INSERT` + immutability trigger (if nothing updates/deletes it) or document its operational status explicitly. Update `privilege-manifest.json` if promoted to audit-only. |
| **DB-GAP-009** | **Medium** | Indexes & Uniqueness | Missing `customer_addresses` single-default partial unique index; missing `expires_at` indexes on `sessions`, `customer_sessions`, `rider_sessions`; missing `orders(created_at DESC)`, `orders(status, created_at DESC)`, and `deliveries(current_rider_id, status, delivered_at DESC)`. | Add targeted non-blocking/idempotent indexes in migration `017`. |
| **DB-GAP-010** | **Medium** | Invites & Deliveries | `staff_invitations` lacks `CHECK(expires_at > created_at)` and partial unique pending invite per `(user_id, branch_id)`. `deliveries` lacks `NOT VALID` CHECK for `DELIVERED => delivered_at IS NOT NULL AND verified_at IS NOT NULL`. | Add constraints in migration `016` (after pre-checking existing rows on prod). |
| **DB-GAP-011** | **Low** | Redundant Index | `orders.idempotency_key` has both full `UNIQUE` (`orders_idempotency_key_key`) and partial `idx_orders_idempotency_key`. | Leave or drop redundant partial index in maintenance migration (low risk, tiny write overhead). |
| **DB-GAP-012** | **Low** | RLS Model | All 40 tables use `USING (TRUE)` for `mfc_app_role` (trusted-backend isolation, DEF-021). | Keep explicit; document clearly that API authz enforces tenant isolation. |
| **DB-GAP-013** | **Medium** | Migration Governance | No `schema_migrations` ledger table; `migrate.mjs` re-applies `schema.sql` + all files every run. | Create `schema_migrations(version TEXT PRIMARY KEY, checksum TEXT NOT NULL, applied_at TIMESTAMPTZ NOT NULL)` (owner/migration role only; no `mfc_app_role` write access — update `privilege-manifest.json`!). |

---

## 4. Proposed Core ER Diagram (Target V1 Schema)

```mermaid
erDiagram
    branches ||--o{ staff_branch_memberships : "scopes"
    users ||--o{ staff_branch_memberships : "holds"
    users ||--o{ sessions : "has"
    branches ||--o{ staff_invitations : "invites_to"

    branches ||--o{ branch_menu_item_overrides : "overrides"
    menu_items ||--o{ branch_menu_item_overrides : "overridden_by"
    menu_items ||--o{ menu_item_variants : "has"
    branches ||--o{ branch_variant_overrides : "overrides"
    menu_item_variants ||--o{ branch_variant_overrides : "overridden_by"

    customers ||--o{ customer_sessions : "has"
    customers ||--o{ customer_addresses : "saves"
    customers ||--o{ customer_tokens : "verifies"
    customers ||--o| customer_notification_preferences : "configures"
    customers ||--o{ customer_device_tokens : "registers"

    branches ||--o{ dining_tables : "contains"
    dining_tables ||--o{ dine_in_sessions : "hosts (id+branch FK)"
    customers ||--o{ orders : "places"
    branches ||--o{ orders : "fulfills"
    dine_in_sessions ||--o{ orders : "links (id+branch FK)"
    orders ||--|{ order_items : "snapshots"
    menu_items ||--o{ order_items : "referenced_by"

    orders ||--o| kitchen_tickets : "queues (order+branch FK)"
    kitchen_tickets ||--|{ kitchen_ticket_items : "snapshots"
    orders ||--o| pickup_handovers : "hands_over (order+branch FK)"
    orders ||--o| deliveries : "delivers (order+branch FK)"

    riders ||--o{ rider_sessions : "has"
    riders ||--o{ rider_branch_memberships : "assigned_to"
    riders ||--o{ rider_device_tokens : "registers"
    deliveries ||--o{ delivery_assignments : "tracks (del+ord+br FK)"
    deliveries ||--o{ delivery_events : "audits (del+ord+br FK)"

    orders ||--o{ outbox_events : "emits"
    outbox_events ||--o{ notification_deliveries : "dispatches"
```

---

## 5. Proposed Migration Sequence (Additive Only — NOT Implemented Yet)

| Migration | Scope | Depends On | Destructive? |
| --- | --- | --- | :---: |
| **`015_dine_in_branch_table_integrity.sql`** *(already written, pending prod)* | `UNIQUE(id, branch_id)` on `dining_tables` + composite FK on `dine_in_sessions` | `005` | No |
| **`016_order_payment_and_composite_fks.sql`** | `DB-GAP-001` (`payment_method`, `payment_status`), `DB-GAP-002` (composite branch FKs across orders/kitchen/deliveries/assignments/handovers/events), `DB-GAP-003` (`order_items` variant/price_source snapshots), `DB-GAP-004` & `DB-GAP-010` (`NOT VALID` CHECKs + pending invite unique index) | `015` | No |
| **`017_notifications_branches_and_indexes.sql`** | `DB-GAP-005` (`push_enabled` pref + `'push'` template channel), `DB-GAP-006` (`branches.active`, `created_at`, `cod_enabled`, `delivery_radius_km`), `DB-GAP-009` (performance & default-address partial unique indexes) | `014` | No |
| **`018_audit_logs_hardening_and_migration_ledger.sql`** *(pending approval on `DB-GAP-008`)* | `DB-GAP-008` (optional append-only hardening on legacy `audit_logs`), `DB-GAP-013` (`schema_migrations` ledger table owned by migration role) | `010` | No |

---

## 6. Backward-Compatibility & Data-Preservation Plan

1. **Zero destructive operations:** No `DROP TABLE`, `DROP COLUMN`, `TRUNCATE`, or enum replacement. Deprecated fields (`legacy_status`, `sms_enabled`, `users.branch_id`, `menu_items.note`) are preserved.
2. **Existing row safety:**
   - All new columns are nullable or have safe defaults (`payment_status = 'unpaid'`, `push_enabled = TRUE`, `branches.active = TRUE`, `branches.cod_enabled = TRUE`).
   - New CHECK constraints on mutable/historical tables (`orders`, `deliveries`) use **`NOT VALID`** so pre-existing records never block migration; verify cleanly and `VALIDATE CONSTRAINT` after auditing prod data.
   - Composite FK additions require a pre-flight read-only check query on production Supabase verifying zero cross-branch orphan rows exist before running `016`.
3. **API & Frontend transition safety:**
   - `payment_method` / `payment_status` default cleanly so existing checkout payloads keep working unchanged until Batch 21 adds the explicit COD selector.
   - `push_enabled` defaults to `TRUE` so existing customers keep receiving Web Push alerts without interruption.
   - `order_items.variant_id` / `pack_multiplier` / `price_source` are nullable so historical orders remain untouched.
4. **Rollback strategy:** Every migration `016`–`018` will ship with a paired `.rollback.sql` dropping only newly added constraints/indexes/columns, tested on disposable PostgreSQL before production approval.
5. **Manifest discipline:** `api/db/privilege-manifest.json` and `api/scripts/verify-privileges.mjs` must be updated atomically if `schema_migrations` is added or `audit_logs` moves into `auditAppendOnlyTables`.

---

## 7. Open Decisions Required Before Implementing Batch 20

1. **`DB-GAP-001` Payment defaults:** Confirm V1 `payment_method` values (`'cod'`, `'pay_at_counter'`, `'online_pending'`) and default (`'cod'` for delivery, `'pay_at_counter'` for pickup/dine_in).
2. **`DB-GAP-005` Push preference behavior:** Should `push_enabled` be independent from `in_app_enabled` in API & UI (`PATCH /customer/notification-preferences`)? *(Recommended: yes.)*
3. **`DB-GAP-008` Legacy `audit_logs`:** Confirm hardening `audit_logs` to append-only (`SELECT, INSERT` + trigger) for `mfc_app_role`. *(First verify no code updates/deletes `audit_logs`.)*
4. **`DB-GAP-013` Migration ledger:** Confirm adding `schema_migrations` (no `mfc_app_role` write access) so `migrate.mjs` tracks applied versions and SHA-256 checksums instead of re-executing every file blindly.
