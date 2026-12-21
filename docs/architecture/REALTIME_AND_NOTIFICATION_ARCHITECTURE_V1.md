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
SMS/email/WhatsApp/push are not assumed enabled. Channel, consent, templates and provider require approval. Isolate channel adapters from domain services.

## Security and operations
Authenticate subscriptions; enforce resource scope; rotate credentials; validate provider webhooks; redact PII. Track connection count, reconnect rate, delivery latency, outbox age, retries, provider failures and dead letters. Replay is authorized and audited.

## Acceptance
Unauthorized subscriptions fail; reconnect restores canonical state; duplicate events do not duplicate logical notifications; provider outage preserves outbox; realtime outage does not stop ordering.