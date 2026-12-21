# Integration Contracts and Event Catalog — V1

## Principles
Shared backend is business-state authority. Three applications consume versioned APIs. PostgreSQL transactions protect invariants. External event delivery uses a transactional outbox.

## API conventions
Use resource-oriented routes, authenticated ownership/branch authorization, schema validation, bounded pagination, stable error codes and correlation IDs. Retryable mutations require idempotency keys and expected versions. Do not expose database structure as public contract.

## Error envelope
Return stable code, safe message, request/correlation ID and optional field errors. Never return stack traces, SQL errors, provider secrets or raw exception text.

## Event envelope
Include event ID/type/schema version, aggregate type/ID, branch ID where relevant, occurred-at timestamp, actor type/ID, correlation ID and minimal payload. No credentials or unnecessary PII.

## Candidate event catalog
Customer registered/verified; order submitted/accepted/rejected; preparation started/ready; dine-in session opened/closed; rider availability changed; delivery assigned/reassigned/out-for-delivery/delivered; pickup handed over; cancellation requested/approved/rejected; payment status changed. Enable only approved business events.

## Delivery and versioning
Outbox rows commit with business state. Delivery is at-least-once; consumers deduplicate by event ID and make effects idempotent. Ordering is guaranteed only within explicitly versioned aggregate boundaries. Additive changes are compatible; breaking changes require coordinated versioning.

## Security and acceptance
Authorize before data return; never trust client actor/branch scope. Verify webhook signatures, timestamps and replay windows. Contract tests validate schemas, compatibility, duplicate handling and branch/customer isolation.