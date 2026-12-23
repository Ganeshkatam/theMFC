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

## Current implementation status — 2026-12-23

The phase definitions above remain the approved product roadmap. The following execution status is an evidence-based snapshot, not a replacement for the phase exit criteria.

| Area | Current status |
|---|---|
| Identity and branch foundation | Implemented foundation; Batch 18A live authorization suite passed under restricted `mfc_app_role` in CI |
| Catalogue, pricing and quote | Implemented foundation; continue full branch/variant/pricing acceptance testing |
| Order submission and staff review | Implemented foundation; continue end-to-end concurrency and lifecycle verification |
| Kitchen and dine-in | Implemented foundation; real operational and table-session acceptance still required |
| Pickup and delivery | Implemented foundation; rider operational exception and device testing remain |
| Tracking and notifications | Implemented foundation; production email configuration and real-device FCM certification remain |
| Release readiness | NOT COMPLETE; Android CI, dependency audit, migration rollback safety, production role cutover, backup/restore and operational certification remain |

### Current engineering increments

1. **Batch 16B — Android CI:** Resolve Node >=24 requirement of the resolved Capacitor CLI, then verify Gradle APK build and artifact upload.
2. **Batch 19 — V1 completeness audit:** Establish the complete feature inventory and evidence-based implementation scoring.
3. **Batch 20 — Dependency and migration safety:** Triage Rider dependency vulnerabilities and remove destructive push-history deletion from migration 014 rollback.
4. **Batch 21 — Authorization coverage:** Complete route-to-role matrix and live HTTP tests for uncovered endpoints.
5. **Batch 17A — Real-device push certification:** Validate Firebase web and Android delivery, permission lifecycle, token rotation and logout behavior.
6. **Production certification:** Verify provider configuration, Supabase runtime role, backups, restore and operational runbooks.

Latest audited commit: `28a2d3ec910e9a78f99181461d4daf237d18c0ce`. Latest workflow run `51325334863`: API, web, admin and Rider web jobs passed; Rider Android job failed before Gradle because CI used Node 22 while `@capacitor/cli@9.2.0` requires Node >=24.

For detailed evidence, findings and release gates, see [MFC V1 Progress and CI Audit — 2026-12-23](../audits/MFC_V1_PROGRESS_AND_CI_AUDIT_2026-12-23.md).

**Release status: NOT RELEASE READY.** No production deployment or production database migration is authorized by this status update.
