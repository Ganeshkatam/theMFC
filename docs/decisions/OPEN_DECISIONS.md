# MFC Restaurant V1 — Product and Architecture Decisions

Unconfirmed decisions must not be treated as approved. This register supersedes conflicting group/multi-business decisions in older documentation.

| ID | Decision | Status | Why it matters / input required |
|---|---|---|---|
| D-01 | V1 business scope | **DECIDED: MFC restaurant only** | One MFC restaurant brand; marketplace/multi-business deferred. |
| D-02 | Branch roster | **DECIDED: 2 active V1 branches** | **Thagarapuvalasa** and **Sangivalasa** only. **Pydibhimavaram** remains excluded from V1. Verify addresses, contacts, hours and operating status. |
| D-03 | V1 ordering modes | **DECIDED: Dine-in + pickup + delivery** | All three are first-class V1 modes; each requires explicit branch capability and operating rules. |
| D-04 | Customer branch selection | **DECIDED: No general branch picker** | System assigns eligible branch; disclose it in confirmation/status. Dine-in context identifies its branch. |
| D-05 | Non-restaurant categories | **EXCLUDED** | MFC V1 is strictly a restaurant (9 active categories only). Non-restaurant categories and storefronts are excluded from V1. |
| D-06 | Cross-business cart/checkout | **DEFERRED** | One restaurant and one assigned branch per order. |
| D-07 | Pickup/delivery payment | **DECIDED: Cash/UPI first** | Existing decision: collection at pickup counter or delivery; online gateway deferred. Revalidate details. |
| D-08 | Dine-in payment method/timing | OPEN | Decide payment workflow; do not infer from pickup/delivery policy. |
| D-09 | Dine-in entry methods | **DECIDED: Table QR + staff-assisted ordering** | Both are supported V1 entry methods. They share one canonical dine-in order and validation path. |
| D-10 | Table/session model | **DECIDED: One shared active table session** | Multiple dine-in orders append to the same active session; authorized staff closes the session. Session reopening, reassignment and bill/payment handling remain OPEN. |
| D-11 | Merchant of record/invoice issuer | OPEN | Confirm legal entity, invoice responsibility and tax configuration. |
| D-12 | Delivery operating model | **DECIDED: MFC's own riders** | MFC riders fulfil delivery orders; third-party delivery partners are excluded from V1. |
| D-13 | Delivery fees/minimum/estimates | OPEN | Define coverage, fee calculation, minimum and truthful ETA rules. |
| D-14 | Pickup timing | OPEN | Immediate/scheduled, lead time, capacity and cut-off. |
| D-15 | Catalogue source/pricing | **DECIDED: PostgreSQL; global base + branch overrides** | Confirm existing schema supports branch overrides. |
| D-16 | Unlisted price behavior | OPEN | Block checkout, quote request or approved alternative. |
| D-17 | Customer identity | **DECIDED: Registered customer account required** | Customer must authenticate before order placement; guest checkout is excluded. Every order references the customer identity resolved by the backend. |
| D-18 | Order acceptance policy | **DECIDED: Staff acceptance required** | Every submitted order enters pending review; authorized branch staff accepts or rejects before preparation. Applies to dine-in, pickup and delivery, including staff-assisted entry. |
| D-19 | Cancellation/modification/refunds | OPEN | Eligibility, deadlines, authority, payment handling and messaging; cancellation transitions remain policy-controlled. |
| D-20 | Customer notifications | **PARTIALLY DECIDED: ZeptoMail email + FCM push + in-app; SMS excluded** | Transactional email uses Zoho ZeptoMail REST API v1.1 (4 `@mfc.grkone.in` sender identities; Resend legacy fallback only). Push uses FCM HTTP v1. SMS is excluded in V1. WhatsApp, consent policy, and full event list remain open. |
| D-21 | Offers & Promotions vs loyalty/gift cards | **DECIDED: Offers & Promotions in V1; loyalty/gift cards DEFERRED** | Database-backed percentage, fixed-amount, product/category/cart offers and coupons calculated server-side with atomic redemption (no stacking in V1). Loyalty and gift cards remain deferred. |
| D-22 | Languages/accessibility | OPEN | Confirm English/Telugu and accessibility target. |
| D-23 | Delivery address/serviceability | OPEN | Pincode, zone polygon, manual review or provider; enforce server-side. |
| D-24 | Secure public order access | OPEN | Authenticated ownership or signed expiring link; order ID alone insufficient. |
| D-25 | Branch hours/capabilities | OPEN | Verified mode-level hours, temporary closure, capacity and override process. |
| D-26 | Kitchen routing topology | **DECIDED: One shared logical queue per branch** | Every accepted order for a branch enters that branch's single shared queue. No category/station routing in V1. Physical ticket medium, sorting and handover remain OPEN. |
| D-27 | Dine-in service-point QR lifecycle | OPEN | Provisioning, revocation, replacement, physical placement and verification ownership. |
| D-28 | Staff operational roles | **DECIDED: Three role groups** | Branch Manager, Order & Handover Staff, and Kitchen Staff; branch-scoped permissions are detailed below. |
| D-29 | Kitchen queue acknowledgement | **DECIDED: Automatic queue entry** | Accepted orders appear immediately in the assigned branch queue; no acknowledgement/claim state or action. |
| D-30 | Delivery assignment | **DECIDED: Manual branch-staff assignment** | Authorized branch staff assign ready delivery orders to available MFC riders through the Admin Dashboard. Automated assignment is excluded from V1. |
| D-31 | Authentication and database platform boundary | **DECIDED: MFC-managed authentication; Supabase PostgreSQL only** | MFC backend owns authentication, sessions, authorization and business logic. Supabase is used as managed PostgreSQL infrastructure, not as the application authentication/backend platform. Authentication method and recovery/verification details remain to be specified. |
| D-32 | Table reservations | **DECIDED: Separate V1 capability (not a fulfilment mode)** | Dedicated booking feature (`table_reservations` + immutable `reservation_audit_logs`, `btree_gist` overlap exclusion). Check-in opens an `OPEN` dine-in session; subsequent ordering flows through `dine_in`. See `../operations/TABLE_RESERVATIONS_SPEC_V1.md`. |

## Launch-blocking decisions

Resolve D-08, D-11, D-13 through D-14, D-16, D-19 through D-20 and D-22 through D-25, D-27, plus remaining kitchen and delivery operating policies; or explicitly defer affected behavior behind safe configuration. Verify branch master data before enabling any mode.

## D-26 — Approved kitchen routing detail

- Each branch has exactly one logical shared kitchen queue in V1.
- Every accepted order assigned to that branch is visible in that queue, regardless of dine-in, pickup or delivery mode.
- The queue is not divided by menu category, preparation station or kitchen device.
- Branch queues are isolated; an order assigned to one branch must not appear in another branch's queue.
- Each order remains an independently actionable and auditable queue entry, even when multiple dine-in orders belong to one table session.
- This is a logical workflow decision; it does not assert that a branch has a particular physical kitchen layout, display, printer or staffing arrangement.
- Explicit priority/sorting, ticket presentation, item-level progress and mode-specific handover remain OPEN.

## Supersession

Older documentation marked group storefront, same-village cross-business carts or independent business inclusion as decided. Those decisions do not apply to MFC Restaurant V1. PRODUCT_SCOPE_V1.md is authoritative.

Older documentation also specified guest checkout first with optional accounts. That customer identity decision is superseded by D-17: customer registration/authentication is mandatory before order placement; guest checkout is excluded. D-31 establishes MFC-managed authentication with Supabase used as PostgreSQL infrastructure only.

## D-28 — Three operational staff roles

| Role | Branch-scoped permissions |
|---|---|
| **Branch Manager** | Review, accept and reject submitted orders; view branch operations; manage branch staff assignments/permissions where central admin policy permits; perform authorized branch-level overrides with an audit reason. |
| **Order & Handover Staff** | Create staff-assisted orders; review/accept/reject only when granted the order-review permission; view operational order details; confirm dine-in, pickup and delivery handovers. |
| **Kitchen Staff** | View accepted orders in the assigned branch's shared kitchen queue; transition ACCEPTED → PREPARING → READY; cannot accept/reject orders or confirm customer handover by default. |

- These are the three operational role groups for V1. Handover is combined with Order Staff; there is no separate Handover Staff role.
- Branch Manager does not automatically inherit kitchen transition permissions.
- Platform-wide identity/security administration is outside these three branch operational roles and must not silently grant cross-branch operational access.
- Every staff identity has explicit branch scope. A role assignment at one branch grants no access at another branch.
- Permissions are checked server-side for every read and mutation; hiding UI controls is insufficient.
- Role/permission changes and operational overrides are audited.

## D-29 — Automatic queue entry

- Successful transition to ACCEPTED makes the order immediately visible in the assigned branch's shared kitchen queue.
- There is no separate ACKNOWLEDGED, CLAIMED or TAKEN state in V1.
- Kitchen staff explicitly begin work through ACCEPTED → PREPARING.
- Queue visibility is not proof that preparation has started.
- Queue notification/display failure must not block acceptance or lose the durable order; staff can recover work by refreshing the branch queue.

## D-30 — Manual delivery assignment

- Delivery assignment is performed by authorized branch staff in the Admin Dashboard.
- Staff select an eligible, Online rider for a delivery order that is ready for dispatch.
- Rider availability is controlled by the rider in the Rider App; Offline riders are not eligible for new assignments.
- Assignment and reassignment are recorded with actor, rider, order, branch and timestamp.
- The Rider App exposes the rider's assigned deliveries and delivery progress.
- Automatic rider selection/dispatch is not part of V1.
- Detailed rider acceptance, reassignment and failed-delivery policies remain OPEN.
