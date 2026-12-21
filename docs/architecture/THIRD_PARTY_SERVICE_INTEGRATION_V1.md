# Third-Party Service Integration — V1

## Principle
External providers are replaceable adapters. Domain logic must not depend on provider SDK types or raw provider status strings.

## Candidate categories
SMS/email/WhatsApp notifications, maps/geocoding, object storage, monitoring and—after a later release gate—online payments. No provider is approved here.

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