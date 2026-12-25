# MFC V1 — Target Database Architecture

**Status:** Proposed architecture baseline; not an executable migration  
**Product:** Single MFC restaurant brand, two active V1 branches (`thagarapuvalasa` and `sangivalasa`; `pydibhimavaram` excluded)  
**Scope:** Customer identity, catalogue/pricing/offers, authenticated cart, branch operations, table reservations, orders, dine-in, kitchen, MFC-owned riders, payments and notifications  
**Database:** PostgreSQL  
**Source of truth:** PostgreSQL; external providers are delivery channels/integrations, not authoritative order stores.

## 1. Design principles

1. Keep one PostgreSQL database and one shared backend for Customer Website, Admin Dashboard and Rider App.
2. Separate customer, staff and rider identities. They have different trust boundaries and permissions.
3. Every order belongs to exactly one branch and one authenticated customer.
4. Branch assignment is stored on the order and is not changed silently after submission.
5. Model operational facts explicitly. Do not infer capabilities from free-text branch descriptions.
6. Treat order status as a controlled state machine and preserve every transition in an append-only event history.
7. Store price snapshots on order lines so catalogue changes never rewrite historical orders.
8. Use transactions, unique constraints and row locks for concurrency-sensitive operations.
9. Use a transactional outbox for notifications and other asynchronous side effects.
10. Do not expose database credentials or privileged database access to browser applications.

## 2. Proposed domain groups

### A. Identity and access

| Table | Purpose | Important fields |
|---|---|---|
| `customers` | Customer profile and account state | id, display_name, email, phone, status, created_at, updated_at |
| `customer_auth_identities` | Login identifiers and credential/provider mapping | id, customer_id, provider, provider_subject, verified_at |
| `customer_sessions` | Revocable customer sessions | id, customer_id, token_hash, expires_at, revoked_at |
| `staff_users` | MFC staff identity | id, name, email, password_hash, active |
| `staff_role_assignments` | Role and branch scope | id, staff_user_id, branch_id, role, active |
| `riders` | Rider identity and operational state | id, name, phone, active |
| `rider_branch_assignments` | Branches where rider may work | rider_id, branch_id, active |
| `rider_sessions` | Rider authentication sessions | id, rider_id, token_hash, expires_at, revoked_at |

Identity rules:
- A customer is not a staff user.
- A rider is not implicitly an admin staff user.
- Staff role assignments are branch-scoped. Platform owner access is modelled separately from branch operational permissions.
- Passwords and raw session tokens are never stored in plaintext.
- Authentication provider choice and verification/recovery channels must be finalized before migration implementation.

### B. Branch and catalogue

| Table | Purpose | Important fields |
|---|---|---|
| `branches` | Three MFC operating branches | id, slug, name, address, active, created_at |
| `branch_hours` | Weekly operating hours and exceptions | branch_id, weekday, opens_at, closes_at, effective_from, effective_to |
| `branch_fulfilment_settings` | Explicit branch capabilities and operational availability | branch_id, mode, enabled, paused, pause_reason |
| `categories` | Menu categories | id, name, sort_order, active |
| `menu_items` | Global menu product definition | id, category_id, name, description, active |
| `menu_item_variants` | Product options/portion variants | id, menu_item_id, name, active |
| `branch_menu_availability` | Branch-specific sellability | branch_id, menu_item_id, available, unavailable_reason |
| `menu_prices` | Global base price and optional branch override | id, menu_item_id, variant_id, branch_id nullable, amount_minor, currency, effective_from, effective_to |

Pricing rule:
- A branch-specific price overrides the global base price for the same item/variant and effective time.
- If no branch override exists, use the global base price.
- Price resolution must be deterministic and server-side.
- Currency is stored explicitly. INR is the initial product currency.
- Store money as integer minor units (paise) or a rigorously constrained numeric type; do not use floating point.
- The selected price and label are snapshotted into the order line at submission/acceptance according to the approved pricing policy.
- Overlapping effective price periods for the same scope must be prevented by constraints or transactional validation.

### C. Orders and fulfilment

| Table | Purpose | Important fields |
|---|---|---|
| `orders` | Canonical order aggregate | id, customer_id, branch_id, fulfilment_mode, status, idempotency_key, totals, created_at |
| `order_items` | Immutable purchased line snapshots | order_id, product_id, variant_id, item_name, variant_name, quantity, unit_price_minor, line_total_minor |
| `order_status_events` | Append-only lifecycle history | id, order_id, from_status, to_status, actor_type, actor_id, reason, created_at |
| `order_addresses` | Delivery address snapshot | order_id, address fields, geo coordinates, verification source |
| `order_idempotency_keys` | Customer-scoped submission deduplication | customer_id, operation, key, request_fingerprint, order_id, expires_at |

Order rules:
- `customer_id` and `branch_id` are non-null.
- Exactly one branch fulfils an order.
- Fulfilment mode is one of `DINE_IN`, `PICKUP`, `DELIVERY`.
- Delivery address is required only for delivery.
- Table/session context is required only for dine-in.
- The branch is resolved and eligibility-checked by the backend before the order is persisted.
- Customer-provided price, total, branch eligibility and order status are never trusted.
- Order line snapshots preserve item/variant names, quantity, unit, price and applicable tax/discount breakdown once those policies are approved.

### D. Dine-in

| Table | Purpose | Important fields |
|---|---|---|
| `dining_tables` | Branch service points | id, branch_id, table_code, active |
| `table_qr_credentials` | Revocable QR capability | id, table_id, token_hash, active, expires_at, revoked_at |
| `table_sessions` | Active customer session for a table | id, table_id, status, opened_at, closed_at, opened_by |
| `table_session_orders` | Orders appended to a shared table session | table_session_id, order_id, linked_at |

Dine-in rules:
- One active session per table, enforced with a partial unique index on active sessions.
- QR credentials are opaque, revocable and stored as hashes.
- QR access may initiate an order but must not grant access to other orders or customer PII.
- Staff-assisted and QR orders use the same order creation and pricing service.
- Multiple orders can be appended to one active table session.
- Closing a table session is a separate authorized staff action; it does not rewrite individual order history.
- The exact payment/settlement behaviour remains a product decision and is not assumed here.

### E. Kitchen and handover

| Table | Purpose | Important fields |
|---|---|---|
| `kitchen_tickets` | Branch kitchen work item for an accepted order | id, order_id, branch_id, state, created_at |
| `kitchen_ticket_events` | Kitchen state history | id, ticket_id, from_state, to_state, actor_id, created_at |
| `order_handover_events` | Pickup/dine-in/delivery handover evidence | id, order_id, handover_type, actor_id, confirmed_at, notes |

Rules:
- Every accepted order enters the branch kitchen queue automatically.
- One logical queue per branch; no kitchen claim/acknowledgement workflow in V1.
- Kitchen staff can perform only permitted kitchen transitions.
- Handover confirmation is distinct from kitchen readiness.
- Delivery orders require an eligible rider assignment before delivery progress can be recorded.

### F. Rider operations

| Table | Purpose | Important fields |
|---|---|---|
| `rider_availability` | Current and historical online/offline state | rider_id, branch_id, state, changed_at |
| `delivery_assignments` | Manual assignment of a ready delivery order | id, order_id, rider_id, assigned_by, status, assigned_at |
| `delivery_assignment_events` | Assignment/acceptance/reassignment history | id, assignment_id, event_type, actor_id, reason, created_at |
| `delivery_status_events` | Delivery progress and exception history | id, order_id, rider_id, status, note, created_at |

Rules:
- Authorized branch staff manually assign a ready delivery order.
- Assignment must verify order branch, delivery mode, readiness and rider branch eligibility.
- New assignments can only go to online, active riders.
- A rider switching offline does not silently cancel existing assignments.
- Rider acceptance/decline and reassignment policy must be finalized before implementation.
- Assignment writes must be transactional to prevent concurrent double assignment.

### G. Payments and notifications

| Table | Purpose | Important fields |
|---|---|---|
| `payments` | Payment/collection record | id, order_id, method, amount_minor, status, provider_reference, created_at |
| `payment_events` | Append-only payment state history | id, payment_id, event_type, payload_reference, created_at |
| `refunds` | Refund request and settlement record | id, payment_id, amount_minor, status, reason, created_at |
| `notification_outbox` | Transactional notification intent | id, aggregate_type, aggregate_id, event_type, payload, status, created_at |
| `notification_attempts` | Provider delivery attempts | id, outbox_id, channel, provider, status, attempt_number, provider_reference, attempted_at |

Rules:
- Payment state is not inferred from order status.
- Provider callbacks are authenticated, idempotent and persisted.
- Do not mark payment successful based only on a client redirect.
- Outbox records are written in the same transaction as the business event.
- Delivery is asynchronous, retryable and deduplicated.
- Notification channel selection remains subject to product approval.

## 3. Core relationship map

```mermaid
erDiagram
  CUSTOMERS ||--o{ ORDERS : places
  BRANCHES ||--o{ ORDERS : fulfils
  ORDERS ||--|{ ORDER_ITEMS : contains
  ORDERS ||--o{ ORDER_STATUS_EVENTS : records
  BRANCHES ||--o{ STAFF_ROLE_ASSIGNMENTS : scopes
  STAFF_USERS ||--o{ STAFF_ROLE_ASSIGNMENTS : receives
  BRANCHES ||--o{ DINING_TABLES : contains
  DINING_TABLES ||--o{ TABLE_SESSIONS : has
  TABLE_SESSIONS ||--o{ TABLE_SESSION_ORDERS : groups
  ORDERS ||--o| TABLE_SESSION_ORDERS : joins
  ORDERS ||--o| KITCHEN_TICKETS : creates
  ORDERS ||--o{ DELIVERY_ASSIGNMENTS : dispatches
  RIDERS ||--o{ DELIVERY_ASSIGNMENTS : receives
  ORDERS ||--o{ PAYMENTS : has
  ORDERS ||--o{ NOTIFICATION_OUTBOX : emits
```

## 4. Canonical order lifecycle proposal

`SUBMITTED → ACCEPTED → PREPARING → READY`

Terminal/exception outcomes:
- `REJECTED`: branch staff rejects a submitted order.
- `CANCELLED`: cancellation accepted under the approved cancellation policy.
- `COMPLETED`: fulfilment handover completed.

Delivery-specific progress should be represented separately from kitchen preparation:
- `UNASSIGNED`
- `ASSIGNED`
- `ACCEPTED_BY_RIDER` (only if rider acceptance is approved)
- `PICKED_UP`
- `DELIVERED`
- `FAILED` / `REASSIGNMENT_REQUIRED` (after exception policy approval)

Do not conflate order lifecycle, kitchen ticket lifecycle, table session lifecycle and delivery assignment lifecycle into one status column.

All transitions must:
- Validate current state and actor permission server-side.
- Lock the aggregate row or use an equivalent concurrency-safe compare-and-set.
- Write the state change and event record in one transaction.
- Reject invalid or stale transitions with a conflict response.
- Record actor, timestamp and reason for administrative overrides.

## 5. Authorization model

| Actor | Scope | Main permissions |
|---|---|---|
| Customer | Own customer record and own orders | Profile, checkout, own order history |
| Branch Manager | Assigned branch | Review/accept/reject orders, branch operations, permitted staff management/overrides |
| Order & Handover Staff | Assigned branch | Staff-assisted ordering and permitted handover operations |
| Kitchen Staff | Assigned branch | View accepted queue, mark preparing/ready |
| Rider | Assigned branch and own assignments | Availability, own assigned delivery work and permitted delivery progress |
| Platform Owner | Platform | Cross-branch administration and explicitly granted oversight |

Authorization is enforced in API services and database query predicates. A role name in a request, client state or route parameter is never authoritative. Cross-branch access fails closed.

## 6. Constraints and indexes to include in detailed schema design

- Unique normalized customer login identifier, where applicable.
- Unique staff email.
- Unique rider login identifier, where applicable.
- Foreign keys for every customer, branch, order, item and assignment relationship.
- CHECK constraints for valid states, modes, money amounts and coordinates.
- Partial unique index for one active table session per table.
- Unique order idempotency key scoped to customer and operation.
- Unique active delivery assignment per order, according to assignment lifecycle.
- Index orders by customer and created time.
- Index orders by branch, status and created time.
- Index kitchen tickets by branch, state and created time.
- Index rider assignments by rider, state and assigned time.
- Index outbox records by status and next-attempt time.
- Effective-date constraints for menu pricing.
- No cascade deletion of historical orders, payment records or audit events.

## 7. Migration strategy

### Stage 0 — Inventory and backup
- Capture current schema, constraints, indexes, row counts and dependencies.
- Take and verify a recoverable database backup.
- Identify all code paths and integrations reading/writing existing tables.
- Confirm the deployed schema matches the repository schema.
- Record existing production data quality and orphan checks.

### Stage 1 — Additive schema
- Add new identity and operational tables.
- Add nullable `orders.customer_id` initially.
- Add explicit fulfilment mode and related columns in a backwards-compatible manner.
- Add branch capabilities and branch price tables.
- Keep legacy columns and endpoints working temporarily.
- Do not delete or rename existing columns in this stage.

### Stage 2 — Backfill and validate
- Do not silently convert guest order records into authenticated customer accounts.
- Historical orders without verified customer identity remain unclaimed.
- Only link historical orders to a customer through an approved verification/claim flow.
- Validate all branch IDs, item snapshots, status mappings and price data.
- Produce reconciliation reports before enforcing new constraints.

### Stage 3 — Application cutover
- Deploy customer auth and new order APIs behind a controlled release gate.
- Require authenticated customer identity for new orders.
- Write canonical status events and use the new order lifecycle.
- Move all applications to the same backend contracts.
- Monitor old/new writes and reject incompatible clients.

### Stage 4 — Enforce and retire
- Make `orders.customer_id` NOT NULL after all new-order paths are migrated and legacy rows are explicitly handled.
- Enforce new status and fulfilment constraints after data reconciliation.
- Remove legacy guest paths only after traffic and dependency checks.
- Drop obsolete columns/tables only in a separate reviewed migration after backup and rollback planning.

Every migration must be versioned, repeatable where practical, transactional where PostgreSQL permits, and tested against a sanitized production-like snapshot. Destructive migrations require a separate explicit approval.

## 8. Decisions still required before executable DDL

The following must not be guessed in SQL:
1. Customer login identifier and verification/recovery channels.
2. Whether customer email, phone or both are mandatory.
3. Rider authentication and rider acceptance/decline workflow.
4. Dine-in payment/settlement policy.
5. Cancellation, rejection and refund rules.
6. Tax, discount, delivery fee and invoice calculation model.
7. Delivery exception and reassignment policy.
8. Notification channel and provider policy.
9. Whether customer addresses are reusable saved records in V1 or only order snapshots.
10. Retention and deletion policy for customer PII, sessions and audit records.

## 9. Acceptance criteria for the database design

The detailed schema is ready for implementation only when:
- Every order has one authenticated customer and one branch.
- Dine-in, pickup and delivery are represented without overloading unrelated fields.
- Branch mode eligibility is explicit and enforced.
- Global and branch-specific prices resolve deterministically.
- Historical order line snapshots remain immutable.
- Order, kitchen, table-session and delivery lifecycles are distinct.
- Concurrent table session creation and rider assignment are safe.
- Staff permissions are branch-scoped and server-enforced.
- Customer order access is ownership-protected.
- Payment and notification records are idempotent and auditable.
- Migrations preserve existing records and have a verified recovery plan.

## 10. Implementation decision

**Proposed direction:** Keep the current PostgreSQL database and shared API, but introduce the new domain model through additive, versioned migrations. Do not create a parallel database or replace the existing data store.

**Current status:** Architecture proposal only. No SQL migration, schema change, application code or production data has been modified.
