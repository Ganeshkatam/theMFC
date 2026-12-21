# Delivery and Pickup Policy — V1

## Scope
MFC-owned riders fulfil delivery. Third-party delivery and automated dispatch are excluded. Pickup is completed by authorized branch staff.

## Delivery serviceability
Server is authoritative. Validate address against an approved serviceability model at quote and submission. Client geolocation or postal code alone is not proof. Persist evaluated zone/rule version for audit.

## Fees and minimums
Delivery fee, minimum order, distance basis, tax treatment and exceptions are unresolved. Do not hardcode or advertise unapproved promises.

## Delivery flow
Submit → staff review → ACCEPTED → PREPARING → READY → manual assignment to eligible Online branch rider → delivery progression → handover confirmation → DELIVERED. Assignment and completion are separately audited.

## Pickup flow
Submit → staff review → ACCEPTED → PREPARING → READY → pickup verification → handover. Pickup location, opening window, collection code and scheduling policy require approval.

## Capacity and exceptions
Capacity is server-owned branch/mode configuration. Reject or offer an alternative when full; never silently move branch/time. Failed delivery records structured reason, actor, timestamp and next action. Reattempt, return, contact and cancellation follow approved policy.

## Acceptance criteria
Unserviceable addresses fail server-side; only READY delivery orders can be assigned; Offline/cross-branch riders are ineligible; pickup handover cannot be inconsistently duplicated; completion is idempotent.

## Open decisions
Zones, fees, minimums, ETA, schedule windows, rider capacity, pickup verification and failed-delivery policy.