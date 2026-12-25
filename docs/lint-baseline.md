# MFC Monorepo — ESLint Baseline & Mandatory Gate Plan

**Captured:** 2026-12-23 (Batch 16A pre-push remediation)

This document records the current lint status across all frontend applications so ESLint can be promoted from a temporary non-blocking baseline to a mandatory CI gate without hiding debt.

## Current Baseline

| App | Status | Errors | Warnings | Notes |
| --- | --- | ---: | ---: | --- |
| `web/` | Temporary baseline (`continue-on-error: true` in CI) | 12 | 30 | All 12 errors are `react-hooks/set-state-in-effect`; warnings are primarily `@next/next/no-img-element` and unused vars |
| `admin/` | Not configured | — | — | `eslint` binary not currently installed in `admin/package.json` |
| `rider/` | Not configured | — | — | Pending ESLint config mirroring `web/` |

### Exact `web/` Error Locations (12 errors)
1. `web/src/app/account/AccountClient.tsx:119:10` — `react-hooks/set-state-in-effect`
2. `web/src/app/account/AccountClient.tsx:123:5` — `react-hooks/set-state-in-effect`
3. `web/src/app/orders/[orderId]/OrderTrackingClient.tsx:46:5` — `react-hooks/set-state-in-effect`
4. `web/src/components/CustomerAuthContext.tsx:47:18` — `react-hooks/set-state-in-effect`
5. `web/src/components/CustomerAuthContext.tsx:80:10` — `react-hooks/set-state-in-effect`
6. `web/src/components/LocationContext.tsx:123:5` — `react-hooks/set-state-in-effect`
7. `web/src/components/ProductDetailModal.tsx:54:5` — `react-hooks/set-state-in-effect`
8. `web/src/features/checkout/CheckoutClient.tsx:84:7` — `react-hooks/set-state-in-effect`
9. `web/src/features/checkout/CheckoutClient.tsx:96:7` — `react-hooks/set-state-in-effect`
10. `web/src/features/checkout/CheckoutClient.tsx:116:7` — `react-hooks/set-state-in-effect`
*(plus 2 additional `react-hooks/set-state-in-effect` occurrences captured in full CI run output)*

## Remediation Plan to Make Lint Mandatory
1. **Customer Web (`web/`):** Refactor the 12 `react-hooks/set-state-in-effect` sites (lazy state initializers / async callbacks / derived state), then remove `continue-on-error: true` from `web-build`.
2. **Admin Dashboard (`admin/`):** Install `eslint` + `eslint-config-next` in `admin/`, fix any errors, and add a blocking lint step to `admin-build`.
3. **Rider App (`rider/`):** Add `eslint` + `eslint-config-next` in `rider/`, verify clean, and add a blocking lint step to `rider-build`.
4. **Warnings cleanup:** Progressively evaluate `@next/next/no-img-element` warnings (using `next/image` where remote domains permit) and unused variable warnings.
