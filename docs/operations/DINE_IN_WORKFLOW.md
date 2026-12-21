# MFC Restaurant V1 — Dine-in Ordering Workflow

**Status:** QR-code ordering and staff-assisted ordering are DECIDED. Table/session, service, kitchen and payment policies remain OPEN unless explicitly stated below.

## 1. Approved customer entry methods

MFC supports two ways to start a dine-in order:

1. **Table QR code:** Customer scans the QR code displayed at an MFC table/service point. The QR resolves to a server-validated dine-in context.
2. **Staff-assisted ordering:** Customer asks an authorized staff member to initiate or place the order using the staff interface. Staff must select/confirm the actual branch and service point; the customer must not be able to impersonate staff or submit privileged actions.

Both methods create the same canonical dine-in order type and use the same server-side validation, pricing, order lifecycle and audit rules. QR is not a separate fulfilment mode.

## 2. QR-code journey

1. Each enabled service point has a unique, opaque QR identifier mapped server-side to exactly one branch and service point.
2. Customer scans the QR and opens the MFC ordering experience.
3. Server resolves the identifier and verifies that the service point and branch are active, dine-in is enabled, and the context has not been revoked.
4. UI displays the resolved branch and table/service-point label so the customer can detect an obvious mismatch.
5. Customer browses the menu, builds a cart and selects dine-in.
6. Checkout binds the quote and order to the validated server-side context. Client-supplied branch/table identifiers are never authoritative.
7. Server revalidates context, menu, price, availability and branch eligibility at order placement.
8. On successful transactional creation, confirmation displays the order reference, branch and table/service-point label.

Invalid, disabled, revoked or branch-mismatched QR contexts must fail closed with a clear recovery path to ask staff for assistance. Do not silently convert a failed QR flow into pickup or delivery.

## 3. Staff-assisted journey

1. Authorized staff member opens the staff ordering workflow and is authenticated.
2. Staff selects the active branch from the branches they are authorized to serve.
3. Staff selects or confirms the dine-in service point/table.
4. Staff enters or confirms the customer's order and required contact details according to approved policy.
5. Server validates staff authorization, branch scope, service-point state, menu, options, prices and availability.
6. Staff reviews the server-generated quote and confirms submission.
7. Server creates the order transactionally and records the initiating staff identity and source channel.
8. Staff receives the order reference and can follow the authorized operational workflow.

Staff-assisted ordering must not bypass the order service, pricing rules, idempotency, audit trail or state machine. Staff permissions must be least-privilege and branch-scoped.

## 4. Shared invariants

- Both entry methods produce one MFC dine-in order assigned to exactly one branch.
- Service-point context is validated by the server and persisted with the order.
- QR tokens/identifiers must be unguessable or otherwise protected against enumeration; do not encode customer data or trusted branch/table claims in a modifiable URL parameter.
- QR resolution alone does not authorize access to existing orders or customer information.
- Staff actions require authenticated authorization and must be attributable in the audit history.
- A stale cart or changed menu/price is revalidated before order creation.
- Order creation, line snapshots, initial status event, branch assignment and idempotency outcome commit atomically.
- Repeated submission with the same idempotency key and payload returns the original outcome; conflicting reuse is rejected.
- If the service point is inactive or the branch cannot accept dine-in orders, reject placement.
- Never expose staff-only notes, customer PII or internal routing data through public QR endpoints.

## 5. Operational states and failure handling

The service point must at minimum support an operational enabled/disabled state. QR revocation must take effect server-side. Branch dine-in capability and service-point state are both required for eligibility.

Expected customer-safe failures include invalid QR, service point unavailable, branch not accepting dine-in, item unavailable, quote expired and temporary service failure. The UI must preserve the cart where safe and explain whether retry is possible.

## 6. Decisions still required

- D-10: whether a table session exists, how it starts/ends, and whether multiple orders can be appended.
- Whether staff can create an order without a customer device and which customer details are mandatory.
- Whether a customer may move between QR and staff-assisted flow while preserving a cart.
- Whether orders are delivered to the table, collected at a counter, or handled by another approved service process.
- Kitchen routing, kitchen acknowledgement, preparation states and staff responsibilities.
- Dine-in payment method, payment timing, bill splitting and receipt/invoice workflow.
- Table capacity, table merging and reassignment rules.
- QR provisioning, physical placement, replacement and periodic verification ownership.

Do not infer these policies from the two approved entry methods.

## 7. Acceptance criteria

1. A valid QR resolves to exactly one active branch/service point.
2. Invalid, revoked, inactive and cross-branch contexts cannot place an order.
3. Customer cannot override QR-resolved branch or service point through request payload manipulation.
4. Staff without permission, or staff outside the selected branch scope, cannot create the order.
5. QR and staff-assisted orders share the same authoritative quote and order-creation path.
6. Concurrent duplicate submissions do not create duplicate orders.
7. Order record preserves service point, entry channel and staff attribution when applicable.
8. Public QR resolution returns no existing order data or customer PII.
9. Automated tests cover valid, invalid, revoked, disabled, unauthorized, stale-quote and duplicate-submission boundaries.
