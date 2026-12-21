# MFC V1 — Rider App and Delivery Operations

**Status:** Product scope confirmed; delivery assignment method decided.

## Purpose

The Rider App supports deliveries fulfilled by MFC's own delivery riders. It is a separate application from the Customer Website and Admin Dashboard.

## V1 capabilities

- Secure rider sign-in.
- Rider can switch availability between **Online** and **Offline**.
- Online riders are eligible for new delivery assignments.
- Offline riders are not eligible for new assignments.
- Existing assignments remain visible when a rider goes offline; going offline does not silently cancel or abandon an active delivery.
- Rider can view assigned delivery details required to complete the task.
- Rider can update delivery progress and confirm completion.
- Rider can review completed delivery history.

## Delivery assignment — manual

Authorized branch staff manually assign ready delivery orders to available MFC riders through the Admin Dashboard.

1. A delivery order is submitted and accepted by authorized branch staff.
2. Kitchen prepares the order and marks it ready.
3. Branch staff view eligible Online riders and assign the order to a rider.
4. The assigned delivery appears in that rider's app.
5. Rider manages the delivery and updates progress.
6. Rider confirms successful handover.
7. The system records delivery completion against the order and rider.

Automatic rider selection and dispatch are excluded from V1.

## Admin responsibilities

The Admin Dashboard allows authorized branch staff to view rider availability, inspect operational assignment information, assign ready orders to eligible Online riders and manage permitted reassignment. Assignment actions must be branch-scoped and auditable.

## Security and integrity

- Rider identity must be authenticated.
- Every assignment and status mutation must be authorized server-side.
- Riders may access only their own assignments and the minimum customer/location data needed for delivery.
- Assignment and delivery status changes must be auditable.
- Repeated or stale status updates must not create inconsistent transitions.
- A rider going offline must not erase an active assignment.
- Delivery completion must be recorded against the correct order and assigned rider.
- Offline riders cannot receive new assignments.
- Only authorized staff can create or change delivery assignments.

## Still open

- Whether a rider must explicitly accept or decline an assignment.
- Delivery zones, service hours and branch-to-rider operating boundaries.
- Customer communication and proof-of-delivery requirements.
- Handling of failed delivery, customer unavailable, address issue, return-to-branch and reassignment.

Do not implement assumptions for these items until the product policy is approved.
