# Current Implementation Baseline

**Inspection target:** default branch main  
**Purpose:** repository evidence, not production certification.

## 1. Repository structure observed
- Next.js customer application under src/.
- Customer routes under src/app/.
- Feature modules include src/features/branches, cart, catalog and checkout.
- Standalone Node API under api/server.mjs, with database code under api/db/, data under api/data/ and tests under api/tests/.
- Separate admin app under admin/.
- Root dependencies include Next.js 16.5.1, React 19.3.1, TypeScript 5 and Zod 4.6.7.
- API uses Node.js ESM and PostgreSQL client pg. Scripts include syntax checks, Node tests, migration and startup.

## 2. Customer routes observed
bakery, branches, cart, catering, checkout, food-court, menu, namkeen, orders, search and sweets under src/app/.

Route presence does not prove UI completeness, accessibility, live data integration or production readiness.

## 3. API behavior observed in api/server.mjs
- Order preview/validation resolves requested menu items from server data, checks integer quantity (currently 1–50), checks availability and calculates known subtotals.
- POST /orders validates customer name, Indian mobile format and non-empty delivery address for delivery.
- Branch is resolved from submitted branchId.
- Server re-resolves menu items, validates availability and builds line-item snapshots.
- Order stores branch metadata, fulfilment, customer details, lines, known subtotal, unlisted-rate marker, status and event history.
- GET /orders/:id returns an order by ID.
- Protected endpoints exist for menu, branch, order status, analytics, staff and audit logs.

## 4. Persistence
API startup reports PostgreSQL when configured and JSON storage otherwise. Production order creation must not silently fall back to ephemeral/local JSON if database connectivity is missing. Inspect migrations, schema constraints, indexes and transactions before finalizing the target model.

## 5. Risks visible in inspected paths
1. No online payment flow was visible in inspected POST /orders path. Do not claim payment-confirmed checkout.
2. Public order lookup uses order ID. Verify access control, high-entropy access token or authenticated ownership, rate limits and response minimization to prevent IDOR/PII exposure.
3. Delivery address validation in the inspected handler is length-based; serviceability, zone, fee and ETA decision are not visible there.
4. Any fulfilment value other than exact delivery is treated as pickup. Require explicit enum validation; malformed input must not silently become pickup.
5. Order structure is branch-centric. Multi-business basket/group behavior is not established.
6. Unlisted rates are represented. Checkout policy when any item has no confirmed amount remains unresolved.
7. Inspected catch block returns exception message in a 500 response. Use stable safe client errors and correlation IDs; retain detail server-side.
8. Durable idempotency and transactional order creation are not established by the handler. Verify database constraints and concurrency tests.

## 6. Not yet verified
- Page UI quality, mobile behavior and accessibility.
- Full cart/checkout client-server integration.
- Exact database schema, uniqueness, isolation and transaction boundaries.
- Auth/session implementation and public route security.
- Rate limiting, CSRF/CORS, request limits and abuse controls.
- Notifications, payment gateway and refunds.
- Delivery coverage, charges, estimates and branch opening rules.
- Automated test coverage and production configuration.

## 7. Required next inspection
Trace every customer route through page component, feature module, API client, handler, persistence adapter and tests. Record exact files/test evidence and update this baseline before refactoring.
