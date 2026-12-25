# Delivery and Pickup Policy — V1

## Scope
Active V1 branches: **Thagarapuvalasa** and **Sangivalasa** (**Pydibhimavaram** excluded).
- **Delivery:** MFC's own riders deliver the order. Third-party delivery marketplaces and automated dispatch are excluded.
- **Pickup:** Customer collects the order from the assigned branch, confirmed by authorized branch staff.
- **Dine-in** (`DINE_IN_WORKFLOW.md`) and **Table reservations** (`TABLE_RESERVATIONS_SPEC_V1.md`) are documented separately. Table reservations are not a fulfilment mode.

## Delivery serviceability
Server is authoritative. Validate address against an approved serviceability model (active V1 branch allowlist, radius/zone, COD eligibility) at quote and again at submission. Client geolocation or postal code alone is not proof. Persist evaluated rule/allocation state for audit while keeping internal branch allocation details hidden from customers in V1.

## Fees and minimums
Delivery fee, minimum order, distance basis, tax treatment and exceptions remain subject to verified business configuration. Do not hardcode or advertise unapproved promises.

## Delivery flow (MFC's own riders)
Submit (`SUBMITTED`) → staff review → `ACCEPTED` → `PREPARING` → `READY` → manual assignment to an eligible **Online** rider through the Admin Dashboard → ordered collection & `PICKED_UP` → handover verification code → `DELIVERED`. Assignment, pickup, COD collection and completion are separately audited and serialized under parent-order-first locking so cancellation cannot race with active delivery mutations.

## Pickup flow
Submit (`SUBMITTED`) → staff review → `ACCEPTED` → `PREPARING` → `READY` → customer arrives at the assigned branch → handover verification code & authorized staff confirmation → handed over / `COMPLETED`. Pickup location instructions, opening window and scheduling policy require verified business approval.

## Capacity and exceptions
Capacity is server-owned branch/mode configuration. Reject or offer an alternative when full; never silently move branch/time. Failed delivery records structured reason, actor, timestamp and next action. Reattempt, return, contact and cancellation follow approved policy.

## Acceptance criteria
Unserviceable addresses and excluded branches fail server-side; only `READY` delivery orders can be assigned; Offline or cross-branch riders are ineligible; reassignment revokes previous rider access; pickup handover cannot be duplicated; completion and COD collection are idempotent and blocked on cancelled/rejected orders.

## Open decisions
Final delivery zones, fees, minimums, ETA rules, pickup schedule windows, rider capacity and failed-delivery exception handling.
