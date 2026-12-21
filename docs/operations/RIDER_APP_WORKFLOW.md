# MFC V1 — Rider App and Delivery Operations

**Status:** Product scope confirmed; assignment and delivery policies remain open.

## Purpose

The Rider App supports deliveries fulfilled by MFC's own delivery riders. It is a separate application from the Customer Website and Admin Dashboard.

## V1 capabilities

- Secure rider sign-in.
- Rider can switch availability between **Online** and **Offline**.
- Online riders are eligible for new delivery assignments, subject to operational rules.
- Offline riders are not eligible for new assignments.
- Existing assignments remain visible when a rider goes offline; going offline must not silently cancel or abandon an active delivery.
- Rider can view assigned delivery details required to complete the task.
- Rider can update delivery progress and confirm completion.
- Rider can review completed delivery history.

## High-level delivery journey

1. Customer submits a delivery order.
2. Authorized branch staff reviews and accepts or rejects it.
3. Accepted order enters the branch kitchen queue.
4. Kitchen staff prepares the order and marks it ready.
5. Branch operations assigns the delivery to an MFC rider.
6. Rider receives and manages the assignment in the Rider App.
7. Rider collects the order and updates delivery progress.
8. Rider confirms successful handover.
9. The system records delivery completion and the order's final fulfilment state.

The detailed status model and exception handling must be consistent with the central order lifecycle. Rider actions must not bypass branch acceptance or kitchen readiness.

## Admin responsibilities

The Admin Dashboard provides authorized staff with the ability to oversee riders and delivery operations, including assignments and delivery status. Access to rider/customer information must be limited to operational need and branch authorization.

## Security and integrity

- Rider identity must be authenticated.
- Every assignment and status mutation must be authorized server-side.
- Riders may access only their own assignments and the minimum customer/location data needed for delivery.
- Assignment and delivery status changes must be auditable.
- Repeated or stale status updates must not create inconsistent transitions.
- A rider going offline must not erase an active assignment.
- Delivery completion must be recorded against the correct order and assigned rider.

## Open decisions

- Manual assignment by branch staff versus automatic assignment by the system.
- Whether a rider must explicitly accept or decline an assignment.
- Delivery zones, service hours and branch-to-rider operating boundaries.
- Customer communication and proof-of-delivery requirements.
- Handling of failed delivery, customer unavailable, address issue, return-to-branch and reassignment.

Do not implement assumptions for these items until the product policy is approved.
