# MFC Restaurant V1 — Functional Requirements

**Status:** Baseline derived from approved V1 scope. Detailed operating rules remain subject to open decisions.

| ID | Requirement | Priority | Acceptance condition | Status |
|---|---|---:|---|---|
| MFC-FR-001 | One MFC restaurant storefront | P0 | No group directory or unrelated storefront in V1 navigation | DECIDED |
| MFC-FR-002 | Three independently configured branches | P0 | Thagarapuvalasa, Sangivalasa and Pydibhimavaram are configurable | DECIDED |
| MFC-FR-003 | Browse active menu | P0 | Only published, valid menu content is shown | REQUIRED |
| MFC-FR-004 | Authoritative price and availability | P0 | Server/database values are shown and revalidated | REQUIRED |
| MFC-FR-005 | Configured item options | P0 | Only valid configured options can be selected and snapshotted | REQUIRED |
| MFC-FR-006 | Cart management | P0 | Add/update/remove validated; stale prices refreshed | REQUIRED |
| MFC-FR-007 | Dine-in ordering | P0 | Valid branch/service-point context via QR or authorized staff workflow | DECIDED; workflow specified |
| MFC-FR-008 | Pickup ordering | P0 | Order assigned to eligible branch | DECIDED; operating rules OPEN |
| MFC-FR-009 | Delivery ordering | P0 | Server-side serviceability validation | DECIDED; operating rules OPEN |
| MFC-FR-010 | Internal branch assignment | P0 | Server selects only a mode-eligible branch and records assignment | REQUIRED |
| MFC-FR-011 | Show assigned branch | P0 | Confirmation/status shows assigned branch and verified location | REQUIRED |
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

## Mode-specific requirements

**Dine-in:** support table QR and staff-assisted entry. Both require a valid service-point context mapped to an active MFC branch. Reject invalid, inactive, revoked or branch-mismatched identifiers. Staff actions require authenticated, branch-scoped authorization. Persist context, active session and entry channel with order. All orders for a table append to its single active session until authorized staff closes it. QR resolution must not expose existing orders or PII. Enforce one active session per table under concurrency.

**Pickup:** collect required contact details; confirm assigned branch and instructions; offer only server-confirmed slots if scheduling is enabled; do not promise unsupported ready times.

**Delivery:** require validated location data; validate coverage and branch eligibility server-side; calculate fee/minimum/estimate from approved configuration; reject when serviceability cannot be determined.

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
11. Staff authorization is checked server-side on every staff mutation.
12. Customer submission creates SUBMITTED state; only authorized staff can accept/reject.
13. No order enters preparation before staff acceptance.
14. State transitions are atomic, concurrency-safe and append-only auditable events.
15. Kitchen work is unavailable before staff acceptance.
16. Only authorized branch staff can move accepted orders to PREPARING and READY.
17. An accepted order is visible only in the single queue belonging to its assigned branch.

## Non-functional requirements

Security: server authorization, input validation, rate limits, secure order access, secret isolation and RLS where applicable. Reliability: transactional order creation, bounded retries, timeouts and graceful failure. Performance: pagination, query-path indexes and avoidance of N+1 access. Observability: structured logs/metrics with correlation IDs and redaction. Accessibility: semantic controls, keyboard navigation, visible focus and accessible errors. Maintainability: domain rules in domain/service modules, not duplicated across UI components.

## Operational role model and automatic queue entry

- **Branch Manager:** review/accept/reject submitted orders; view branch operations; manage branch staff assignments/permissions where authorized; perform audited branch-level overrides.
- **Order & Handover Staff:** create staff-assisted orders; accept/reject only with explicit review permission; view operational order details; confirm dine-in, pickup and delivery handovers.
- **Kitchen Staff:** view accepted orders in the assigned branch queue; transition ACCEPTED → PREPARING → READY. No order acceptance/rejection or handover permission by default.
- These are the three operational role groups. Handover is combined with Order Staff.
- Role grants are branch-scoped and checked server-side for every operation. Platform-wide identity/security administration is outside these three roles.
- Successful acceptance immediately makes the order visible in the assigned branch queue. No acknowledgement/claim state exists.
- Add requirement MFC-FR-032: automatic queue entry on acceptance, no acknowledgement/claim state.
- Add requirement MFC-FR-033: three operational role groups with explicit branch-scoped server-side permissions.
