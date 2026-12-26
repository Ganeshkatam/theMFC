# Realtime and Notification Architecture — V1

## Goals
Realtime improves responsiveness but is never the source of truth. PostgreSQL remains authoritative.

## Realtime
Applications may subscribe to authenticated, narrowly scoped order, branch queue and rider assignment updates. Authorize each subscription server-side. Payloads contain minimal identifiers/state changes; clients fetch canonical details via APIs.

## Recovery
On connect, reconnect, tab resume or sequence gap, refetch durable state. Messages are hints, not proof of mutation success. Discard duplicates and stale versions.

## Notifications
Write outbox records in the same transaction as business events. Workers deliver asynchronously with bounded retries, exponential backoff/jitter, provider timeouts and dead-letter visibility. Provider outage must not block order acceptance or kitchen transitions.

## Channels
- **Email (Approved V1):** Zoho ZeptoMail REST API v1.1 (`api/lib/zeptomailProvider.mjs`, default India DC `https://api.zeptomail.in/v1.1/email`) sending from 4 verified business identities (`noreply@`, `orders@`, `support@`, `accounts@mfc.grkone.in`; private owner inbox excluded). Resend (`api/lib/resendProvider.mjs`) is retained only as a legacy fallback when explicitly selected.
- **Push (Approved V1):** Firebase Cloud Messaging (FCM) HTTP v1 (`api/lib/fcmProvider.mjs`) for web and Android rider devices.
- **In-App (Approved V1):** Persisted directly in PostgreSQL `notification_deliveries`.
- **SMS / WhatsApp:** SMS is explicitly excluded from V1. WhatsApp requires separate approval.

Isolate all channel adapters from domain services and keep click tracking disabled on auth-email Mail Agents.

## Security and operations
Authenticate subscriptions; enforce resource scope; rotate credentials; validate provider webhooks; redact PII. Track connection count, reconnect rate, delivery latency, outbox age, retries, provider failures and dead letters. Replay is authorized and audited.

## Acceptance
Unauthorized subscriptions fail; reconnect restores canonical state; duplicate events do not duplicate logical notifications; provider outage preserves outbox; realtime outage does not stop ordering.