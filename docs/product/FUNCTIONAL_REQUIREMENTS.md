# MFC Restaurant V1 — Functional Requirements

**Status:** Baseline derived from approved V1 scope. Detailed operating rules remain subject to open decisions.

| ID | Requirement | Priority | Acceptance condition | Status |
|---|---|---:|---|---|
| MFC-FR-001 | One MFC restaurant storefront | P0 | No group directory or unrelated storefront in V1 navigation | DECIDED |
| MFC-FR-002 | Two active V1 branches | P0 | Only `thagarapuvalasa` and `sangivalasa` are active in V1; `pydibhimavaram` stays excluded everywhere | DECIDED |
| MFC-FR-003 | Browse active menu | P0 | Only published, valid menu content is shown | REQUIRED |
| MFC-FR-004 | Authoritative price and availability | P0 | Server/database values are shown and revalidated | REQUIRED |
| MFC-FR-005 | Configured item options | P0 | Only valid configured options can be selected and snapshotted | REQUIRED |
| MFC-FR-006 | Authenticated PostgreSQL cart | P0 | Server-persisted cart with optimistic concurrency; no guest cart or `localStorage` fallback; stale prices refreshed | DECIDED |
| MFC-FR-007 | Dine-in ordering (QR & staff-assisted) | P0 | QR-code ordering and staff-assisted ordering both create the canonical `dine_in` mode bound to an active V1 branch and table/session | DECIDED; workflow specified |
| MFC-FR-008 | Pickup ordering | P0 | Customer collects the order from the internally assigned active V1 branch | DECIDED; operating rules OPEN |
| MFC-FR-009 | Delivery ordering (MFC's own riders) | P0 | Server-side serviceability validation; fulfilled by MFC's own riders (no third-party dispatch) | DECIDED; operating rules OPEN |
| MFC-FR-010 | Internal branch assignment | P0 | Server selects only an eligible active V1 branch and records assignment; internal allocation details remain hidden from customers in V1 | DECIDED |
| MFC-FR-011 | Customer-safe confirmation & status | P0 | Confirmation/status shows durable order reference and mode-appropriate status without exposing internal branch allocation details | DECIDED |
| MFC-FR-012 | Mode-specific inputs | P0 | Dine-in, pickup and delivery have distinct validation | REQUIRED |
| MFC-FR-013 | Complete order quote | P0 | Server calculates all amounts; unresolved components block final quote | REQUIRED |
| MFC-FR-014 | Durable order creation | P0 | Order, immutable lines and initial event commit atomically | REQUIRED |
| MFC-FR-015 | Idempotent submission | P0 | Same key/payload replays same outcome; conflicting payload rejected | REQUIRED |
| MFC-FR-016 | Order state machine | P0 | Illegal transitions rejected and recorded | REQUIRED |
| MFC-FR-017 | Secure order tracking | P0 | Reference alone does not expose PII or staff-only data | REQUIRED |
| MFC-FR-018 | Customer authentication required for ordering | P0 | Customer must register/authenticate before order placement; guest checkout is unavailable | DECIDED |
| MFC-FR-019 | Loading/empty/error states | P0 | Flows handle validation, unavailable, timeout and retry | REQUIRED |
| MFC-FR-020 | Restaurant-only V1 catalogue | P0 | Independent non-restaurant commerce not active in V1 | DEFERRED |
| MFC-FR-021 | Accessible responsive ordering | P0 | Keyboard, focus, contrast, labels and mobile tests pass | REQUIRED |
| MFC-FR-022 | Critical action audit history | P0 | Status and assignment changes attributable and timestamped | REQUIRED |
| MFC-FR-023 | Future business-type extension | P2 | Restaurant assumptions not hardwired into unrelated future domains | PROPOSED |
| MFC-FR-024 | Resolve dine-in QR context | P0 | Opaque QR identifier resolves only to an active branch/service point | REQUIRED |
| MFC-FR-025 | Staff-assisted dine-in creation | P0 | Authenticated staff can create only within authorized branch scope | REQUIRED |
| MFC-FR-026 | Shared dine-in order pipeline | P0 | QR and staff orders use identical quote, validation and order service | REQUIRED |
| MFC-FR-027 | Record dine-in entry channel | P1 | Persist QR/staff channel and staff actor when applicable | REQUIRED |
| MFC-FR-028 | Shared table session | P0 | All orders for a table attach to one active session; authorized staff closes it | DECIDED; workflow specified |
| MFC-FR-029 | Staff order acceptance | P0 | Every submitted order is accepted or rejected by authorized branch staff before preparation | DECIDED; workflow specified |
| MFC-FR-030 | Kitchen preparation workflow | P0 | Accepted orders move through authorized PREPARING and READY transitions with branch-scoped visibility and audit | REQUIRED; workflow specified |
| MFC-FR-031 | Single shared kitchen queue per branch | P0 | Every accepted order appears as an independent queue entry in exactly its assigned branch queue; no category/station routing is applied | DECIDED; workflow specified |
| MFC-FR-032 | Backend-managed customer identity and authentication | P0 | MFC backend authenticates customers and resolves customer identity; Supabase is used as PostgreSQL infrastructure only | DECIDED |
| MFC-FR-033 | Customer order history | P0 | Authenticated customers can list and view only orders belonging to their customer identity | REQUIRED |
| MFC-FR-034 | Automatic queue entry on acceptance | P0 | Accepted orders enter the assigned branch queue immediately; no acknowledgement/claim state exists | DECIDED |
| MFC-FR-035 | Operational role groups | P0 | Branch Manager, Order & Handover Staff, and Kitchen Staff enforce branch-scoped server-side permissions | DECIDED |
| MFC-FR-036 | Table reservations (separate feature) | P0 | Customer booking, availability, staff approval, rescheduling, check-in, cancellation and completion; not a fulfilment mode; overlap prevented by PostgreSQL `btree_gist` exclusion constraint with immutable audit history | DECIDED |

## Mode-specific requirements

**Dine-in:** canonical `dine_in` fulfilment mode with two entry methods — **QR-code ordering** and **staff-assisted ordering**. Both require a valid service-point context mapped to an active V1 MFC branch (`thagarapuvalasa` or `sangivalasa`). Reject excluded, invalid, inactive, revoked or branch-mismatched identifiers. Staff actions require authenticated, branch-scoped authorization. Persist context, active session and entry channel with the order. All orders for a table append to its single active session until authorized staff closes it. QR resolution must not expose existing orders or PII. Enforce one active session per table under concurrency.

**Pickup:** customer collects the order from the server-assigned active V1 branch. Collect required contact details; confirm ready-for-collection instructions under approved policy; offer only server-confirmed slots if scheduling is enabled; do not promise unsupported ready times.

**Delivery:** fulfilled exclusively by **MFC's own riders** (no third-party marketplace or automated dispatch). Require validated location data; validate coverage and active V1 branch eligibility server-side; calculate fee/minimum/estimate from approved configuration; reject when serviceability cannot be determined.

**Table reservations (not a fulfilment mode):** separate booking feature allowing authenticated customers to request, view and cancel future table reservations. Enforced via PostgreSQL transactions and `btree_gist` exclusion constraints (`409 TABLE_ALREADY_RESERVED`). Staff approval, rescheduling, check-in (atomically creating an `OPEN` dine-in session), completion and no-show transitions are audited immutably. See `../operations/TABLE_RESERVATIONS_SPEC_V1.md`.

## Kitchen queue requirements

- Maintain one logical queue per branch, not one global cross-branch queue.
- Include accepted dine-in, pickup and delivery orders assigned to that branch.
- Exclude SUBMITTED, REJECTED and CANCELLED orders from actionable preparation work.
- Preserve order-level identity, line snapshots, state and event history.
- Do not route by category, item, station or kitchen device in V1.
- Enforce branch/role authorization on queue reads and all state mutations.
- Queue display/print medium, acknowledgement/claim behavior, sorting/priority and item-level progress remain OPEN.

## Cross-cutting invariants

1. Never trust client prices, totals, branch IDs, customer IDs or availability.
2. Every V1 order has exactly one assigned MFC branch and one fulfilment mode.
3. Snapshot accepted item name, options, unit price and quantity.
4. Use integer minor units or rigorously consistent decimal money, never binary floating point.
5. Critical mutations are transactional and idempotent where retries are possible.
6. Public APIs return only task-required data.
7. Production persistence is PostgreSQL-backed; no silent JSON fallback.
8. Branch capabilities are explicit configuration, not inferred from free text.
9. Unresolved policy fails closed rather than inventing customer promises.
10. Public QR resolution is not authorization to retrieve orders.
11. Customer identity is resolved from a validated backend-managed session; never trust a client-supplied customer ID.
12. Every order references exactly one customer identity; guest orders are not supported in V1.
13. Customer order-history queries enforce ownership server-side.
14. Staff authorization is checked server-side on every staff mutation.
15. Customer submission creates SUBMITTED state; only authorized staff can accept/reject.
16. No order enters preparation before staff acceptance.
17. State transitions are atomic, concurrency-safe and append-only auditable events.
18. Kitchen work is unavailable before staff acceptance.
19. Only authorized branch staff can move accepted orders to PREPARING and READY.
20. An accepted order is visible only in the single queue belonging to its assigned branch.
21. Table reservations never mutate order fulfilment modes directly; check-in opens an active dine-in session so subsequent orders use `dine_in` fulfilment.

## Non-functional requirements

Security: server authorization, input validation, rate limits, secure order access, secret isolation and RLS where applicable. Reliability: transactional order creation, bounded retries, timeouts and graceful failure. Performance: pagination, query-path indexes and avoidance of N+1 access. Observability: structured logs/metrics with correlation IDs and redaction. Accessibility: semantic controls, keyboard navigation, visible focus and accessible errors. Maintainability: domain rules in domain/service modules, not duplicated across UI components.

## Operational role model and automatic queue entry

- **Branch Manager:** review/accept/reject submitted orders; view branch operations; manage branch staff assignments/permissions where authorized; perform audited branch-level overrides.
- **Order & Handover Staff:** create staff-assisted orders; accept/reject only with explicit review permission; view operational order details; confirm dine-in, pickup and delivery handovers.
- **Kitchen Staff:** view accepted orders in the assigned branch queue; transition ACCEPTED → PREPARING → READY. No order acceptance/rejection or handover permission by default.
- These are the three operational role groups. Handover is combined with Order Staff.
- Role grants are branch-scoped and checked server-side for every operation. Platform-wide identity/security administration is outside these three roles.
- Successful acceptance immediately makes the order visible in the assigned branch queue. No acknowledgement/claim state exists.
- Requirements `MFC-FR-034` and `MFC-FR-035` in the table above track automatic queue entry and the three operational role groups.
