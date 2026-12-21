# MFC V1 — Database Schema and Migration Specification

**Status:** Proposed technical specification; review required before SQL implementation.  
**Target:** PostgreSQL, one shared database for Customer Website, Admin Dashboard and Rider App.  
**Scope:** MFC Restaurant V1 only.  
**Change boundary:** Documentation only. This document does not authorize schema execution, production data changes or destructive migration.

## 1. Design rules

1. PostgreSQL is the system of record. The API owns authentication, authorization and business rules.
2. Customer, staff and rider identities are separate domains. A person may hold more than one identity type; do not merge records based only on matching email or phone.
3. Every new order belongs to one customer and one branch. One order is never split across branches.
4. Order fulfilment mode is explicit: `DINE_IN`, `PICKUP` or `DELIVERY`.
5. Global menu prices are the default. A branch override is optional and takes precedence only when active and effective.
6. Order line names, selected options, unit prices, tax/fee amounts and totals are immutable snapshots after order submission, except through an explicitly audited correction workflow.
7. Every state change is transactional and produces an append-only event.
8. Branch authorization is enforced in API services and queries. RLS is defense-in-depth, not a replacement for application authorization.
9. Store timestamps as `TIMESTAMPTZ` in UTC. Store monetary amounts as integer minor units; INR values use paise.
10. No hard deletion of referenced branches, catalogue items, customers or operational identities. Use lifecycle states and retention policies.
11. Do not store card credentials or UPI secrets. Online gateway integration is outside the current release gate.
12. Every migration is versioned, forward-only in production, observable and tested against a sanitized database snapshot.

## 2. Proposed schema domains

Names below are proposed canonical names. Existing names may be retained where a compatibility view or controlled rename is safer.

### 2.1 Identity and access

| Table | Key fields | Constraints / purpose |
|---|---|---|
| `customers` | `id UUID PK`, `display_name`, `status`, `created_at`, `updated_at` | Customer account profile. Status: ACTIVE, LOCKED, CLOSED. |
| `customer_auth_identities` | `id UUID PK`, `customer_id FK`, `identifier_type`, `normalized_identifier`, `verified_at`, `created_at` | Unique `(identifier_type, normalized_identifier)`. Supports chosen email/phone login identifier without assuming the policy. |
| `customer_credentials` | `customer_id PK/FK`, `password_hash`, `password_changed_at`, `credential_version` | Backend-managed password credential. Use an approved password hash; never store plaintext. |
| `customer_sessions` | `id UUID PK`, `customer_id FK`, `token_hash UNIQUE`, `created_at`, `expires_at`, `revoked_at`, `last_seen_at` | Store only a cryptographic hash of high-entropy session tokens. Index active sessions by customer and expiry. |
| `staff_users` | `id UUID PK`, `name`, `email_normalized UNIQUE`, `password_hash`, `active`, timestamps | Staff identity, distinct from customer identity. |
| `staff_role_assignments` | `id UUID PK`, `staff_user_id FK`, `branch_id FK`, `role_code`, `active`, `created_by`, timestamps | Branch-scoped role. Unique active assignment per staff/branch/role. |
| `staff_permission_grants` | `id UUID PK`, `staff_user_id FK`, `branch_id FK`, `permission_code`, `granted_by`, `revoked_at` | Explicit additional permissions, e.g. Order & Handover Staff order review. No implicit cross-branch access. |
| `riders` | `id UUID PK`, `display_name`, `phone_normalized`, `active`, timestamps | Rider operational identity, separate from staff/customer accounts. |
| `rider_branch_assignments` | `id UUID PK`, `rider_id FK`, `branch_id FK`, `active`, `created_at` | Rider can receive assignments only for explicitly assigned branches. |
| `rider_sessions` | `id UUID PK`, `rider_id FK`, `token_hash UNIQUE`, expiry/revocation fields | Rider authentication session. |

**Identity rules**
- Customer identity is resolved from the authenticated server session. Never trust a submitted `customer_id`.
- Customer email/phone verification and recovery channels remain policy inputs; schema must support verification state without assuming the chosen channel.
- Staff roles are Branch Manager, Order & Handover Staff and Kitchen Staff. Branch Manager does not automatically gain kitchen transition permission.
- Rider availability is operational state, not a role or a staff permission.
- Platform-wide security administration is separate from branch operational roles.

### 2.2 Branch and catalogue

| Table | Key fields | Constraints / purpose |
|---|---|---|
| `branches` | Existing `id`, `slug`, `name`, contact/address fields; add `status`, timestamps | Preserve existing IDs where possible. Status: ACTIVE, PAUSED, CLOSED. |
| `branch_fulfilment_settings` | `branch_id FK`, `fulfilment_type`, `enabled`, `effective_from`, `effective_to`, capacity/config fields | PK or unique key on branch + mode + effective period. Explicit capability; never infer from `floors` text. |
| `branch_hours` | `id UUID PK`, `branch_id FK`, `fulfilment_type nullable`, weekday, open/close times, effective dates | Supports branch and mode-level schedules. Validate overnight/closed-day semantics in service and constraints. |
| `categories` | Existing category identity and display fields; add `active`, timestamps | Keep category presentation metadata separate from fulfilment eligibility. |
| `menu_items` | Existing item identity/name/category/dietary/unit/image; add lifecycle fields | Retain `rate` as the legacy global price only during migration; replace its authority with price records. |
| `menu_item_variants` | Existing variant identity/label; replace multiplier-based pricing as authoritative | Variant is a selectable option, not a branch-specific price. Preserve legacy multiplier/override values for reconciliation. |
| `menu_prices` | `id UUID PK`, `menu_item_id FK`, nullable `variant_id FK`, `scope`, `branch_id nullable FK`, `amount_minor`, `currency`, effective dates, `active` | Global row has null branch; branch row has branch. Unique/exclusion rule prevents overlapping active price windows for same item/variant/scope. Currency initially INR. |
| `branch_menu_availability` | `branch_id FK`, `menu_item_id FK`, `available`, `reason`, effective dates, timestamps | Unique active state per branch/item/time window. Availability is branch-specific; global item active state remains a publication gate. |

**Price resolution order**
1. Resolve the selected item and variant.
2. Find an active branch-specific price effective at quote time.
3. If none exists, use the active global base price.
4. If neither exists, checkout must fail with a stable unavailable-price error. Do not infer or calculate a price from a multiplier.
5. Persist resolved amount, currency, source price ID and display label in the order line snapshot.

Use a PostgreSQL exclusion constraint or equivalent serialized write strategy to prevent overlapping effective price ranges for the same scope/item/variant. Exact DDL depends on the selected range representation and extension availability.

### 2.3 Orders and fulfilment

| Table | Key fields | Constraints / purpose |
|---|---|---|
| `orders` | `id UUID PK`, `public_reference UNIQUE`, `customer_id FK`, `branch_id FK`, `fulfilment_type`, `status`, amount columns, timestamps | New orders require customer and branch. Status and fulfilment are constrained enums/checks. |
| `order_items` | `id UUID PK`, `order_id FK`, nullable catalogue references, item/variant snapshot, quantity, unit amount, line amount | Preserve item text and price snapshots even if catalogue changes. Positive quantity; non-negative amounts. |
| `order_addresses` | `id UUID PK`, `order_id UNIQUE FK`, recipient/address snapshot fields | Delivery-only address snapshot. Avoid copying address into unrelated modes. |
| `order_status_events` | `id UUID PK`, `order_id FK`, from/to state, actor type/id, branch, reason, timestamp, metadata | Append-only event history. Index by order + created time. |
| `order_idempotency_keys` | `id UUID PK`, `customer_id FK`, `operation`, `key`, `payload_hash`, `order_id nullable FK`, response metadata, expiry | Unique `(customer_id, operation, key)`. Same payload replays only to the same customer; changed payload conflicts. |
| `order_branch_events` | `id UUID PK`, `order_id FK`, from/to branch, actor, reason, timestamp | V1 branch assignment is internal and should normally be fixed at creation. Any exceptional reassignment is audited and policy-gated. |
| `order_handover_events` | `id UUID PK`, `order_id FK`, `handover_type`, actor, timestamp, evidence/reference | Records pickup/dine-in handover and delivery completion separately from kitchen readiness. |

Order amount columns should include at least `subtotal_minor`, `discount_minor`, `tax_minor`, `delivery_fee_minor`, `grand_total_minor`, `currency`. Until tax/fee/discount policies are approved, optional components remain zero or disabled by configuration; do not invent calculations.

**Order lifecycle proposal**
- `SUBMITTED` → `ACCEPTED` or `REJECTED`.
- `ACCEPTED` → `PREPARING` → `READY`.
- Mode-specific completion is recorded through handover/delivery state and then `COMPLETED`.
- `CANCELLED` is allowed only under the approved cancellation policy.
- Rejected, cancelled and completed states are terminal unless a separately audited correction workflow is approved.
- Every submitted order requires staff acceptance before kitchen preparation. Accepted orders enter the branch's shared logical kitchen queue automatically.

Keep delivery progression separate from kitchen progression. A delivery order may be READY while its delivery assignment is awaiting dispatch; do not overload the order status with rider state.

### 2.4 Dine-in

| Table | Key fields | Constraints / purpose |
|---|---|---|
| `dining_tables` | `id UUID PK`, `branch_id FK`, `table_code`, `active`, `created_at` | Unique `(branch_id, table_code)`. |
| `table_qr_credentials` | `id UUID PK`, `table_id FK`, `token_hash UNIQUE`, `created_at`, `revoked_at`, `expires_at nullable` | QR contains an opaque high-entropy credential. Store only its hash; allow revocation and replacement. |
| `table_sessions` | `id UUID PK`, `table_id FK`, `status`, `opened_by`, `opened_at`, `closed_by`, `closed_at` | Enforce one active session per table with a partial unique index on table_id where status = ACTIVE. |
| `table_session_orders` | `table_session_id FK`, `order_id UNIQUE FK`, `attached_at`, `attached_by` | Each dine-in order attaches to one active table session. |

QR resolution establishes table/branch context only. It does not authorize reading prior orders or session history. QR and staff-assisted ordering must use the same quote and order creation service. Lock the table row or use a serializable/unique-conflict retry strategy when creating the first active session concurrently.

One active shared session remains open until authorized staff closes it. Multiple dine-in orders append to that session. Payment settlement and reopening policy remain unresolved and must not be encoded as assumptions.

### 2.5 Kitchen and delivery operations

| Table | Key fields | Constraints / purpose |
|---|---|---|
| `kitchen_tickets` | `id UUID PK`, `order_id UNIQUE FK`, `branch_id FK`, `status`, `created_at`, `ready_at` | One logical queue ticket per accepted order; branch is derived from and constrained to order branch. |
| `kitchen_ticket_events` | `id UUID PK`, `ticket_id FK`, from/to status, actor, timestamp | Append-only transition audit. |
| `rider_availability` | `rider_id FK`, `branch_id FK`, `status`, `updated_at` | Status ONLINE/OFFLINE; unique current availability per rider/branch. Offline riders cannot receive new assignments. |
| `delivery_assignments` | `id UUID PK`, `order_id FK`, `rider_id FK`, `branch_id FK`, `assigned_by FK`, `status`, timestamps | Only READY delivery orders; rider must be active, branch-assigned and online at assignment time. Define one active assignment per order with a partial unique index. |
| `delivery_assignment_events` | `id UUID PK`, `assignment_id FK`, actor, event type, reason, timestamp | Append-only assignment/reassignment audit. |
| `delivery_status_events` | `id UUID PK`, `assignment_id FK`, from/to status, actor, timestamp, metadata | Delivery progress separate from kitchen/order acceptance. |

Manual assignment is performed by authorized branch staff. Assignment must lock or atomically validate the order and rider availability to prevent two staff members assigning the same order or assigning an offline rider. Going Offline blocks new assignments but does not silently cancel existing assignments. Rider accept/decline and failed-delivery policies remain open; do not add unapproved state transitions.

### 2.6 Payments, notifications and audit

| Table | Key fields | Constraints / purpose |
|---|---|---|
| `payments` | `id UUID PK`, `order_id FK`, `method`, `status`, amount/currency, collected_by, timestamps | V1 cash/UPI collection records only after policy is confirmed. No gateway credentials. |
| `payment_events` | `id UUID PK`, `payment_id FK`, event type, actor, amount, timestamp, metadata | Append-only collection/reconciliation history. |
| `refunds` | `id UUID PK`, `payment_id FK`, amount, status, reason, approved_by, timestamps | Implement only after cancellation/refund policy is approved. |
| `notification_outbox` | `id UUID PK`, aggregate type/id, event type, dedupe key UNIQUE, payload, status, available_at, attempts, timestamps | Insert in the same transaction as the business event. |
| `notification_attempts` | `id UUID PK`, `outbox_id FK`, provider/channel, status, provider reference, safe error code, attempted_at | Retry and failure evidence. Never store provider secrets in rows. |
| `audit_logs` | Existing audit concept; actor type/id, branch, action, target, reason, structured metadata, timestamp | Append-only; avoid storing passwords, raw tokens, payment secrets or unnecessary PII. |

The outbox worker must claim records using a bounded lease/locking strategy, apply exponential backoff with jitter, enforce deduplication and expose dead-letter failures. Business transactions must not depend on a notification provider being available.

## 3. Key database invariants

- One order → exactly one customer and one branch for all new V1 orders.
- One order → exactly one fulfilment mode.
- Dine-in orders → valid branch table and active table session.
- Pickup/delivery orders → no table session.
- Delivery orders → delivery address snapshot before submission.
- One active table session per table.
- One kitchen ticket per accepted order.
- Kitchen ticket branch equals order branch.
- One active delivery assignment per order.
- New delivery assignment requires READY order, active rider, branch assignment and ONLINE availability.
- Order and event writes commit atomically.
- Idempotency key is scoped to customer and operation.
- Price and order-line snapshots do not change when catalogue prices change.
- Cross-branch access is denied unless a separately approved platform-level permission is present.
- Foreign-key deletion behavior is RESTRICT for business history; use inactive/closed status.
- Unique constraints and partial indexes enforce concurrency-sensitive invariants; application checks alone are insufficient.

## 4. Existing-to-target mapping

The mapping is based on the repository's current `api/db/schema.sql`, `api/db/migrate.mjs`, `api/db/repository.mjs` and seed file. Confirm actual production row counts and constraints before migration.

| Existing object | Target treatment | Migration notes |
|---|---|---|
| `brand_settings` | Retain | Keep brand JSON for presentation/config only. Do not move operational truth into unvalidated JSON. |
| `branches` | Extend | Preserve existing text IDs and public fields. Add explicit status/capability/hours relations. Existing `floors` stays descriptive, not authorization/routing truth. |
| `categories` | Retain and extend | Preserve IDs, add active/lifecycle fields if needed. |
| `menu_items` | Retain and normalize | Preserve item IDs and descriptive fields. Copy non-null `rate` into global `menu_prices`; retain original value until reconciliation passes. |
| `menu_item_variants` | Retain and normalize | Preserve variant IDs/labels. Review multiplier and `override_rate`; do not automatically treat multiplier as a verified price. |
| `users` | Migrate to `staff_users` | Existing rows are staff identities, not customers. Preserve identity IDs or maintain a mapping table. Do not infer customer accounts from these rows. |
| `sessions` | Migrate to staff sessions | Preserve token hashes and expiry/revocation state. Do not copy raw tokens (none should be stored). |
| `orders` | Extend then transition | Preserve IDs/references, branch and customer snapshots. Add new customer relation through staged migration. Separate order state from delivery progress. |
| `order_items` | Extend/transform | Preserve name, quantity, unit and rate snapshots. Reconcile null rates and line subtotals without fabricating historical totals. |
| `order_status_events` | Transform/copy | Preserve original status/message/timestamp as legacy events; do not rewrite historical event meaning. Add actor fields only when evidence exists. |
| `audit_logs` | Extend | Preserve current audit rows. Add structured actor type/branch/reason fields where determinable; unknown values remain unknown. |
| No current equivalent | Create | Customer identity, branch capabilities/prices, dine-in tables/sessions, kitchen tickets, riders/assignments, payment records and notification outbox. |

## 5. Legacy order-state migration

Do not run a blind enum rename. Preserve the original status in a legacy column or immutable migration record and map only states whose meaning is sufficiently supported.

| Legacy status | Proposed target interpretation | Handling |
|---|---|---|
| `ORDER_PLACED` | `SUBMITTED` | Pending staff review, subject to timestamp/current-state validation. |
| `CONFIRMED` | `ACCEPTED` | Treat as accepted only if existing code/business meaning confirms staff confirmation. |
| `PREPARING` | `PREPARING` | Preserve current preparation state. |
| `READY_FOR_PICKUP` | `READY` | Kitchen readiness; fulfilment handover remains separate. |
| `OUT_FOR_DELIVERY` | Order `READY` + delivery `IN_TRANSIT` | Create delivery state only if a valid rider/dispatch record can be established. Otherwise quarantine for manual reconciliation; do not invent a rider. |
| `DELIVERED` | `COMPLETED` | Preserve delivery completion evidence and timestamp. |
| `CANCELLED` | `CANCELLED` | Preserve status; reason may remain unknown. |

Legacy data does not contain a dedicated REJECTED state. Do not infer rejected orders from cancellation without reliable evidence.

## 6. Customer ownership backfill strategy

The existing order schema stores customer name and phone snapshots but has no customer foreign key. Phone/name equality is not proof of account ownership.

1. Add nullable `orders.customer_id` and a legacy ownership classification field.
2. New order creation requires an authenticated customer and writes a non-null customer_id immediately.
3. Existing historical orders remain unclaimed unless a verified account-linking process is approved and completed.
4. Do not create accounts silently from historical order phone numbers or assign orders to the first account with a matching phone.
5. Provide an audited support/claim process only after identity verification and privacy policy approval.
6. Once historical records are either safely linked or explicitly classified as legacy-unclaimed, enforce non-null customer_id for all new writes through constraints/service invariants. A database-wide NOT NULL may be deferred while legacy rows remain unclaimed; alternatively move unclaimed legacy orders into a separate archive table before enforcing it on the active orders table.

This is an intentional migration exception, not permission for new guest orders.

## 7. Migration plan

### Phase A — Inventory and safety gate
- Take a provider-verified backup and test restoration into an isolated environment.
- Record row counts, null distributions, duplicate keys, foreign-key violations, status distributions and existing indexes.
- Inspect production schema drift against `api/db/schema.sql`; the runtime migration currently applies schema SQL and additional ALTER statements rather than a numbered migration ledger.
- Export a sanitized snapshot for migration rehearsal.
- Stop if branch IDs, order references, item IDs or historical amounts cannot be reconciled.

**Exit:** baseline inventory, backup restore evidence and approved migration window.

### Phase B — Introduce a versioned migration system
- Add a schema migration ledger with immutable migration ID, checksum, applied timestamp and execution metadata.
- Replace runtime execution of the entire schema file as the production migration mechanism with ordered, reviewed migrations.
- Use a single migration runner/lock so multiple API instances cannot run the same migration concurrently.
- Keep application startup separate from schema mutation; production API startup should verify schema compatibility, not opportunistically run DDL.
- Keep seed/bootstrap behavior separate from production migrations. Seed only explicitly designated empty environments.

**Exit:** migration runner tested for repeat execution, concurrent startup and interrupted migration recovery.

### Phase C — Additive schema
- Create customer identity, branch capability, price, dine-in, kitchen, rider, assignment and outbox tables.
- Add nullable/compatible columns and indexes concurrently where PostgreSQL supports it and table size warrants it.
- Add constraints as NOT VALID where appropriate, validate after backfill.
- Keep old reads/writes operational while the new schema is introduced.
- Do not drop or rename legacy columns in this phase.

**Exit:** new structures exist; legacy application behavior remains intact; constraints validated where possible.

### Phase D — Backfill and reconcile
- Copy current staff identities/sessions with stable mapping.
- Copy verified global item prices into `menu_prices`; compare counts and amounts.
- Create branch availability/capability records only from verified business data. Unknown branch/mode capability remains disabled.
- Backfill order snapshots and preserve legacy status/event records.
- Classify historical customer orders as linked only with verified identity evidence; otherwise mark legacy-unclaimed.
- Reconcile legacy delivery states without inventing rider assignments.
- Produce row-count, checksum and exception reports.

**Exit:** zero unexplained data loss; all exceptions classified and reviewed.

### Phase E — Dual-read / controlled cutover
- Deploy code that can read the new model while legacy data remains available.
- Use a controlled write path; avoid independent dual writes unless both writes are in one transaction and failure behavior is proven.
- Run shadow comparisons for branch pricing, order totals and status projections.
- Enable new ordering mode by mode and branch by branch only after configuration verification.
- Keep a kill switch to disable new checkout/operations without deleting data.

**Exit:** parity evidence, authorization tests and operational sign-off.

### Phase F — Enforce and retire
- Enforce new-order NOT NULL customer ownership, valid fulfilment context and all database invariants.
- Switch all application paths to the target tables/state model.
- Retain legacy fields/tables through the agreed rollback window.
- Remove obsolete columns and compatibility code only in a later separately reviewed migration.
- Never drop historical records merely to simplify migration.

**Exit:** no production code depends on retired fields; recovery/rollback procedure is proven.

## 8. Rollback and recovery

- Prefer forward-fix after new writes begin; destructive down migrations are unsafe once new records exist.
- Before cutover, rollback may disable new code and leave additive schema unused.
- After cutover, rollback must preserve new orders and events. Use a compatible application rollback or forward migration, not table drops.
- Keep immutable migration checksums and deployment-to-schema compatibility declarations.
- Define restore point, RPO/RTO and responsible operator before production rollout.
- A failed migration must stop deployment and surface a structured error; it must not continue with a partially compatible application.

## 9. Required verification

### Data integrity
- Existing branch/category/item/order/order-item/event row counts reconcile.
- No duplicate public references or idempotency scopes.
- All new foreign keys validate.
- Price records have no overlapping active effective periods.
- Historical totals are unchanged.
- No historical order is assigned to a customer based only on phone/name matching.

### Concurrency
- Concurrent first dine-in orders create exactly one active table session.
- Concurrent idempotent submissions create one order.
- Concurrent accept/reject requests produce one valid transition.
- Concurrent rider assignments cannot assign one order twice.
- Rider going Offline races safely with assignment.
- Concurrent price updates cannot create overlapping active price periods.

### Authorization
- Customer A cannot read or mutate Customer B's order.
- Staff cannot access another branch without explicit scope.
- Kitchen staff cannot accept/reject or confirm handover by default.
- QR credential cannot read prior orders.
- Offline/unassigned riders cannot receive new delivery assignments.

### Reliability and security
- Order + lines + initial event + outbox commit atomically.
- Notification worker retries without duplicate business effects.
- Session tokens are stored hashed and revoked predictably.
- Database TLS verifies server identity in production.
- Production migrations are serialized and checksum-verified.
- Error responses do not expose SQL, stack traces or internal exception messages.

## 10. Decisions that block final DDL

These are product inputs, not schema guesses:

1. Customer login identifier and verification/recovery channels.
2. Dine-in payment and settlement workflow.
3. Cancellation, rejection reason and refund authority/policy.
4. Tax/invoice treatment and legal invoice issuer.
5. Delivery zones, serviceability, fee and minimum-order policy.
6. Rider accept/decline and failed-delivery/reassignment rules.
7. Notification channels, consent and providers.
8. Customer saved-address requirements and retention policy.
9. Whether staff-assisted order entry creates an identified customer account first or is performed on behalf of an already registered customer. Current scope requires customer authentication for every new order; do not add staff-created guest orders without changing that decision.

## 11. Implementation order after review

1. Migration ledger and production migration runner.
2. Identity tables and secure customer/staff/rider sessions.
3. Branch capability and menu pricing model.
4. Order ownership, idempotency and state/event model.
5. Dine-in table QR and session concurrency.
6. Kitchen queue and handover.
7. Rider availability and manual assignment.
8. Payment collection records and notification outbox.
9. Data cutover, compatibility retirement and full verification.

**Non-goal:** This document is not executable SQL. The next engineering artifact should be a reviewed, numbered migration design with exact DDL, lock/transaction behavior, preconditions, postconditions and tests. Do not generate or apply it until the open policy inputs and production data inventory are confirmed.
