# Order Tracking and Customer Notifications — V1

## Customer tracking
Only an authenticated owner can access an order; order ID alone is never authorization. Display branch, mode, reference, item summary, durable status, timestamps and next customer action. Hide staff personal data, internal notes, security metadata and unrelated customer data.

## Status model
Submitted means pending staff review. Acceptance/rejection is distinct from kitchen preparation. Kitchen states are ACCEPTED → PREPARING → READY. Pickup and delivery handover are separate mode-specific transitions. Dine-in orders remain individually traceable within the shared table session.

## Notification architecture
Write outbox records in the same transaction as business events. Workers deliver asynchronously and record attempts/provider IDs/outcomes. Delivery is at-least-once; deduplicate logical notifications. Provider failure must not roll back an order.

## Candidate events
Submitted, accepted, rejected, preparing, ready, rider assigned, out for delivery, delivered, pickup handover, dine-in bill/payment update and cancellation. Enable only approved events/channels.

## Privacy and reliability
Messages contain minimal information and link to authenticated pages. Never include secrets or unnecessary full address data. Use bounded retries, backoff/jitter, dead-letter visibility and audited replay. Reconnect clients by fetching canonical API state.

## Acceptance criteria
Cross-customer access denied; outbox atomic; duplicate workers do not duplicate logical messages; provider outage does not lose events; displayed status never outruns durable state.

## Open decisions
Channels, consent, language, provider, timing, ETA and customer-visible rider details remain OPEN.