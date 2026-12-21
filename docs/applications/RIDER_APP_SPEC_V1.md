# Rider App Specification — V1

## Role
MFC-owned delivery riders manage availability and fulfil assigned deliveries. No third-party courier or automated dispatch.

## Screens
Sign-in/session; Online/Offline control; assigned delivery list; delivery detail with minimum necessary data; status progression; handover confirmation; exception reporting/support; connectivity/synchronization state.

## Availability and assignment
Rider can switch Online/Offline. Offline riders cannot receive new assignments; existing assignments remain visible. Authorized branch staff manually assign READY delivery orders to eligible Online riders. App does not self-assign. Reassignment revokes previous rider access after commit.

## Delivery progression
Expose only approved transitions. Mutations use idempotency keys and expected assignment/order version. Completion requires approved handover evidence; exact evidence method remains OPEN.

## Offline behavior
Show last synchronized state and timestamp. Queue retryable actions only with safe local data handling. Never treat unconfirmed local action as server completion. Reconcile on reconnect.

## Privacy and security
Rider sees only current assigned delivery data necessary for fulfilment. Enforce assignment ownership on every read/write. Protect address/contact data, redact logs and revoke access after reassignment or suspension.

## Acceptance
Offline rider receives no new assignment; existing assignments remain visible; cross-rider access is denied; duplicate completion is safe; network failure cannot falsely mark delivery complete.