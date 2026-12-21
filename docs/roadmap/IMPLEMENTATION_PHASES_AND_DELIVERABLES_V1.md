# Implementation Phases and Deliverables — V1

## Approach
Deliver the MFC restaurant product as a modular monolith backed by PostgreSQL and three client applications. Build vertical slices with tested end-to-end behavior. Resolve policy gates before implementing assumptions.

## Phase 0 — Baseline and decisions
Deliver: verified current-state inventory, feature gap matrix, launch decisions, ADRs, migration plan and risk register.
Exit: evidence-backed baseline and owners for open decisions.

## Phase 1 — Identity and branch foundation
Deliver: customer identity/session, staff role/branch authorization, branch master data, operating capabilities and audit foundation.
Exit: identity and branch isolation tests pass.

## Phase 2 — Catalogue, pricing and quote
Deliver: catalogue administration, global/branch pricing, availability, cart validation and server quote.
Exit: money precision, stale quote and branch override tests pass.

## Phase 3 — Order submission and staff review
Deliver: idempotent submission, immutable snapshots, lifecycle events, staff acceptance/rejection and outbox.
Exit: transaction, concurrency and duplicate-submission tests pass.

## Phase 4 — Kitchen and dine-in
Deliver: shared branch kitchen queue, PREPARING/READY transitions, QR/staff-assisted entry, shared table sessions and approved billing.
Exit: queue isolation, session concurrency and dine-in acceptance tests pass.

## Phase 5 — Pickup and delivery
Deliver: pickup handover, Rider App, Online/Offline state, manual assignment, delivery progression and exception workflow.
Exit: rider authorization, assignment and handover tests pass.

## Phase 6 — Tracking and operations
Deliver: authenticated order tracking, approved notifications, branch dashboard, monitoring and runbooks.
Exit: privacy, outbox recovery and operational drills pass.

## Phase 7 — Release readiness
Deliver: performance/security evidence, backup/restore drill, deployment rollback, accessibility review, support procedures and launch sign-off.
Exit: no unresolved critical/high defects without formal risk acceptance.

## Change control
Phases may be split into engineering increments, but invariants and exit criteria remain. Every production migration needs review, backup/restore plan, forward/rollback strategy and post-deployment verification.