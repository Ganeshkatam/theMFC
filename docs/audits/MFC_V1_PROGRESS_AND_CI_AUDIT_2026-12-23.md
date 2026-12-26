# MFC V1 — Progress, CI and Release-Gate Audit

**Audit date:** 2026-12-23  
**Repository:** `Ganeshkatam/theMFC`  
**Audited ref:** `main`  
**Audited commit:** `28a2d3ec910e9a78f99181461d4daf237d18c0ce`  
**Workflow:** MFC Monorepo CI, run `51325334863`  
**Decision:** NOT RELEASE READY

> This is a dated progress addendum. It does not rewrite or invalidate earlier baseline audits. Historical findings must be closed only with evidence from the relevant implementation and tests.

## 1. Executive summary

The repository has progressed substantially beyond the initial legacy baseline. The current main branch includes customer identity and order ownership, branch-scoped staff roles, canonical order lifecycle, kitchen and dine-in primitives, rider operations, transactional outbox processing, email and FCM notification adapters, restricted database runtime-role certification, customer/admin/rider applications, and monorepo CI.

The latest CI run passed API certification, web build, admin build and rider web build. The Android job failed after the Android SDK packages installed successfully. The failure is a Node.js runtime mismatch: CI installs Node 22, while the resolved `@capacitor/cli@9.2.0` declares Node.js `>=24.0.0`. `npx cap sync android` exits before Gradle compilation. This is a CI toolchain failure, not evidence of an Android source compilation failure.

**Do not interpret four passing jobs as release certification.** CI does not establish live Firebase delivery to real devices, production provider configuration, live Supabase migration completion, production authorization correctness beyond the exercised E2E cases, or operational readiness.

## 2. Latest CI evidence

Workflow run: `51325334863`

| Job | Result | Evidence |
|---|---|---|
| `api-certify` | PASS | Migrations, privilege manifest, restricted runtime role, API tests, workflows A–E and Batch 18A live authorization E2E |
| `web-build` | PASS | TypeScript check, push lifecycle tests and production build |
| `admin-build` | PASS | TypeScript check and production build |
| `rider-build` | PASS | TypeScript check, push lifecycle tests and static build |
| `rider-android-build` | FAIL | SDK provisioning succeeds; Capacitor CLI rejects Node 22 because it requires Node >=24 |

The Android job also reports five high-severity npm audit findings during Rider dependency installation. The audit details have not yet been examined, so affected packages, exploitability and remediation are **unverified**. Do not apply `npm audit fix --force` without reviewing dependency paths and compatibility.

## 3. Implemented capability evidence

The following is a repository/CI evidence summary, not a claim that every product requirement is complete.

| Capability | Current evidence | Assessment |
|---|---|---|
| Customer identity and sessions | Customer auth endpoints, customer auth UI/context, session and recovery flows | Implemented foundation; production email configuration and end-to-end operational verification remain gates |
| Staff identity and authorization | Owner, branch manager, kitchen staff and handover staff; branch-scoped authorization; invitation acceptance controls | Strong implementation; continue endpoint-level negative testing |
| Order lifecycle | Canonical submitted/accepted/rejected flow and downstream operations | Implemented foundation; verify every fulfilment transition and exception policy |
| Kitchen operations | Kitchen tickets, events and staff role enforcement | Implemented foundation; full real-branch operational acceptance remains unverified |
| Dine-in | QR/table/session schema and ordering integration | Implemented foundation; real table lifecycle and concurrency certification remain required |
| Pickup and delivery | Pickup handover, rider identity, assignment and delivery progression | Implemented foundation; operational exception handling and field validation remain |
| Customer tracking | Authenticated ownership and tracking paths | Implemented foundation; privacy and client integration require continued verification |
| Email notifications | Resend adapter and outbox delivery path *(migrated to Zoho ZeptoMail on 2026-12-27)* | Code present; all 4 ZeptoMail senders verified locally (`001d0e0`); Render env cutover & webhook configuration remain deployment gates |
| FCM push | FCM HTTP v1 provider, web/rider token lifecycle, deduplication and push delivery records | Code present; real-device delivery, credentials, permissions and token lifecycle still require device certification |
| Database privileges | Restricted `mfc_app_role`, privilege manifest and live CI checks | CI-certified on disposable PostgreSQL 17; production Supabase role cutover remains unverified |
| Web/admin/rider builds | Three CI build jobs pass | Build-certified for this commit |
| Android APK | CI does not reach Gradle build | Not certified |

Do not publish a single implementation percentage from this evidence. A percentage requires a defined feature denominator, acceptance criteria and per-feature evidence. The Batch 19 product audit should establish those criteria before scoring.

## 4. Batch 18 authorization certification

The latest CI run includes `api/tests/e2e/authz.e2e.mjs`, executed under the restricted `mfc_app_role` runtime connection with migration credentials removed from the API process.

The suite exercises live HTTP behavior for:
- Owner and branch-manager scope.
- Cross-branch analytics and branch mutation denial.
- Kitchen and handover role denial for privileged operations.
- Owner-account invitation protection.
- Existing active-user password preservation during invitation acceptance.
- Branch-manager privilege escalation prevention.
- Invitation acceptance concurrency.
- CSRF and invitation rate-limit paths.
- Response leakage checks and database-state assertions.

The CI job passed. This provides stronger evidence than source-string assertions, but it does not prove every API route is covered. Maintain an endpoint-to-role authorization matrix and add missing routes to the live HTTP suite.

## 5. Newly identified review items

### MFC-REV-025 — Android CI Node runtime mismatch

**Severity:** HIGH for CI/release gating  
**Status:** OPEN  
**Evidence:** Rider dependency installation resolves `@capacitor/cli@9.2.0`, whose declared engine requires Node >=24. CI uses Node 22. The `cap sync android` command fails with the explicit Node version error before Gradle starts.

**Required action:**
1. Align the Android CI Node version with the package engine requirement, or pin a Capacitor CLI release compatible with the project's supported Node LTS.
2. Keep the Rider build and Android job on a deliberately selected, documented Node version.
3. Re-run the complete workflow.
4. Require successful `cap sync`, `gradlew assembleDebug`, APK non-empty verification, credential scan and artifact upload.
5. Do not mark Android certified until the Gradle job and APK artifact succeed.

### MFC-REV-026 — Rider dependency audit findings

**Severity:** HIGH pending triage  
**Status:** OPEN / package impact unverified  
**Evidence:** CI npm installation reports five high-severity vulnerabilities in the Rider dependency tree.

**Required action:** Capture full `npm audit --json` output, identify direct/transitive dependency paths, check whether vulnerable packages are in production bundles or build-only tooling, review patched versions and compatibility, update lockfile intentionally, then rerun Rider and Android builds. Do not use forced major upgrades as a blanket fix.

### MFC-REV-027 — Migration 014 rollback deletes push audit history

**Severity:** HIGH data-integrity risk if rollback is executed  
**Status:** OPEN  
**Evidence:** `api/db/migrations/014_fcm_push_channel.rollback.sql` executes `DELETE FROM public.notification_deliveries WHERE channel = 'push'` before restoring the narrower channel constraint.

**Impact:** Rolling back migration 014 destroys all persisted push-delivery attempt records. This conflicts with the requirement to preserve audit and notification history.

**Required action:** Replace destructive rollback behavior with a fail-safe rollback that refuses to proceed while push-channel rows exist, unless an approved archival/export procedure has first preserved them. Do not run this rollback against production. Forward recovery is preferred where migration 014 has already been applied.

### MFC-REV-028 — Customer push preference semantics need explicit contract

**Severity:** MEDIUM  
**Status:** OPEN / product-policy confirmation required  
**Evidence:** `dispatchCustomerPushForEvent` returns early when `prefs.inAppEnabled` is false. The current preference repository exposes email, SMS and in-app fields, but no independent push preference.

**Impact:** Customer push delivery is coupled to the in-app notification preference. This may be intentional, but the product contract is not explicit and the UI may imply separate channel behavior.

**Required action:** Decide whether in-app and push are one consent/preference category or separate channels. If separate, add a push preference through an additive migration, update API validation and UI controls, and test opt-in/opt-out behavior. Do not silently reinterpret existing preferences.

## 6. Remaining release gates

| Gate | Current state | Required evidence |
|---|---|---|
| Android CI | BLOCKED | Successful Gradle build and uploaded APK |
| Rider dependency vulnerabilities | OPEN | Reviewed audit report and compatible remediation |
| Batch 18 endpoint authorization coverage | PARTIAL | Route inventory mapped to roles, live positive/negative HTTP tests |
| Firebase real-device certification | NOT RUN | Web and Android device tests using controlled test accounts and production-like Firebase configuration |
| Resend production delivery | ENVIRONMENT GATE | Verified sending domain, secrets, webhook and delivery/retry evidence |
| Supabase restricted-role cutover | UNVERIFIED | Migration and runtime role verification against the intended Supabase project |
| Branch operational acceptance | NOT RUN | Staff/customer/kitchen/rider end-to-end scenarios for all active branches |
| Backup/restore and recovery | NOT CERTIFIED | Documented restore rehearsal and recovery evidence |
| Performance and load | NOT CERTIFIED | Workload definition, measurements and bottleneck report |
| Accessibility and support runbooks | NOT CERTIFIED | Review evidence and approved operational ownership |

## 7. Recommended execution order

1. **Batch 16B — Android CI toolchain:** Align Node and Capacitor versions, rerun CI, verify APK artifact.
2. **Batch 19 — V1 feature completeness audit:** Trace each approved feature across client, API, service, database and tests. Produce evidence-backed completion percentages only after defining acceptance criteria.
3. **Batch 20 — Dependency and migration safety:** Triage Rider npm vulnerabilities and repair migration 014 rollback without deleting notification history.
4. **Batch 21 — Authorization coverage:** Complete endpoint-to-role matrix and live HTTP negative tests for uncovered routes.
5. **Batch 17A — Real-device push certification:** Validate Firebase configuration, web push, Android registration, foreground/background delivery, logout, token rotation and unregistered-token cleanup.
6. **Production environment certification:** Verify Supabase runtime-role cutover, Resend configuration, deployment secrets, backups and recovery. Do not deploy or migrate production as part of the audit-only batches.

## 8. Release decision

**Current decision: NOT RELEASE READY.**

The API and three web build jobs pass on the audited commit, and the live Batch 18A authorization suite passes under the restricted database role. Android CI is still blocked by a toolchain mismatch. Dependency vulnerabilities, rollback data loss, real-device push behavior and production environment cutover remain unresolved or unverified.

No production deployment or production database migration is authorized by this audit.
