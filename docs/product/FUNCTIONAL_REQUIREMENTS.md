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
| MFC-FR-007 | Dine-in ordering | P0 | Valid branch and approved table/service-point context | DECIDED; workflow OPEN |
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
| MFC-FR-018 | Guest checkout | P0 | Order without account, with abuse controls | DECIDED |
| MFC-FR-019 | Loading/empty/error states | P0 | Flows handle validation, unavailable, timeout and retry | REQUIRED |
| MFC-FR-020 | Restaurant-only V1 catalogue | P0 | Independent non-restaurant commerce not active in V1 | DEFERRED |
| MFC-FR-021 | Accessible responsive ordering | P0 | Keyboard, focus, contrast, labels and mobile tests pass | REQUIRED |
| MFC-FR-022 | Critical action audit history | P0 | Status and assignment changes attributable and timestamped | REQUIRED |
| MFC-FR-023 | Future business-type extension | P2 | Restaurant assumptions not hardwired into unrelated future domains | PROPOSED |

## Mode-specific requirements
**Dine-in:** require a valid context mapped to an active MFC branch; reject invalid/inactive/branch-mismatched identifiers; persist context with order. Do not assume QR-only, table-number entry, waiter-assisted ordering, split bills or at-table payment until approved.

**Pickup:** collect required contact details; confirm assigned branch and instructions; offer only server-confirmed slots if scheduling is enabled; do not promise unsupported ready times.

**Delivery:** require validated location data; validate coverage and branch eligibility server-side; calculate fee/minimum/estimate from approved configuration; reject when serviceability cannot be determined.

## Cross-cutting invariants
1. Never trust client prices, totals, branch IDs or availability.
2. Every V1 order has exactly one assigned MFC branch and one fulfilment mode.
3. Snapshot accepted item name, options, unit price and quantity.
4. Use integer minor units or rigorously consistent decimal money, never binary floating point.
5. Critical mutations are transactional and idempotent where retries are possible.
6. Public APIs return only task-required data.
7. Production persistence is PostgreSQL-backed; no silent JSON fallback.
8. Branch capabilities are explicit configuration, not inferred from free text.
9. Unresolved policy fails closed rather than inventing customer promises.

## Non-functional requirements
Security: server authorization, input validation, rate limits, secure order access, secret isolation and RLS where applicable. Reliability: transactional order creation, bounded retries, timeouts and graceful failure. Performance: pagination, query-path indexes and avoidance of N+1 access. Observability: structured logs/metrics with correlation IDs and redaction. Accessibility: semantic controls, keyboard navigation, visible focus and accessible errors. Maintainability: domain rules in domain/service modules, not duplicated across UI components.
