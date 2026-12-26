# Third-Party Service Integration — V1

## Principle
External providers are replaceable adapters. Domain logic must not depend on provider SDK types or raw provider status strings.

## Approved V1 adapters
- **Transactional email:** Zoho ZeptoMail REST API v1.1 (`api/lib/zeptomailProvider.mjs`, default India DC `https://api.zeptomail.in/v1.1/email`) with 4 distinct business sender identities (`api/lib/emailIdentities.mjs`). Token auth uses `Authorization: Zoho-enczapikey <token>` (normalizing duplicate prefixes), strict `AbortSignal` timeouts, and structured error extraction without logging secrets. Resend (`api/lib/resendProvider.mjs`) remains in the repo only as a legacy fallback.
- **Push notifications:** Firebase Cloud Messaging (FCM) HTTP v1 (`api/lib/fcmProvider.mjs`).
- **Object storage:** Supabase Storage (`api/lib/mediaStorage.mjs`).
- **Cache & distributed rate limiting:** Upstash Redis over TLS (`api/lib/redisClient.mjs`, optional with PostgreSQL fallback).
- **Explicitly excluded in V1:** SMS notifications.

## Other candidate categories
WhatsApp notifications, maps/geocoding enhancements, monitoring/error tracking, and—after a later release gate—online payments remain unapproved here.

## Adapter contract
Define typed request/response models, timeout, retryability, idempotency behavior, error classification, health signal and secret requirements. Translate provider failures to stable internal errors.

## Reliability
Use bounded timeouts, retries with backoff/jitter and circuit breaking where justified. Do not blindly retry non-idempotent operations. Persist durable intent before asynchronous delivery.

## Webhooks
Verify signatures, timestamps and replay windows; deduplicate provider event IDs; process idempotently. Acknowledge only after durable acceptance.

## Secrets and vendor selection
Keep secrets in deployment secret manager, separate environments and rotate. Never commit secrets or include them in client bundles/logs. Evaluate India coverage, deliverability, privacy/data residency, pricing, SLA, webhook reliability, exportability and exit cost. Record decisions in ADRs.

## Acceptance and open decisions
Provider outage cannot corrupt core order state; adapter contract tests pass; retries bounded; replay rejected; secrets protected. Provider, budget, legal review, channels, geocoding and payment gateway remain OPEN.