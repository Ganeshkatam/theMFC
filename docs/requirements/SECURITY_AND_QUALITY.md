# Security, Privacy and Quality Requirements

## 1. API trust boundaries
- Treat browser-supplied IDs, prices, totals, discounts, roles, location IDs, fulfilment values and status values as untrusted.
- Validate bodies with strict schemas; reject contradictory/unknown security-sensitive fields.
- Authorize every protected action and business/location-scoped resource server-side.
- Use parameterized SQL and least-privilege database credentials.
- Apply request-size limits, safe parsing, rate limits and abuse controls.
- Set explicit CORS and secure headers; do not reflect arbitrary origins.
- Protect cookie-authenticated mutations against CSRF where applicable.
- Never return stack traces, SQL details, secrets or raw exception messages.

## 2. Privacy
- Order reference alone must not disclose PII.
- Use authenticated ownership or high-entropy scoped expiring access token, with rate limiting.
- Minimize response and log data.
- Keep phone numbers, addresses and payment tokens out of URLs, analytics and client logs.
- Define retention/deletion/support procedures before launch.

## 3. Payment security (when enabled)
- Use hosted/tokenized payment; never store raw card number or CVV.
- Verify webhook signatures per provider documentation against raw body.
- Persist provider event IDs uniquely and process webhooks idempotently.
- Never mark paid from browser redirect/callback alone.
- Reconcile state against authenticated provider events/API.
- Define refund/dispute handling.
- Keep provider secrets server-side and rotate/restrict access.

## 4. Integrity and concurrency
- Use DB transactions for order, line snapshots and initial event.
- Enforce unique public references and idempotency in database.
- Prevent duplicate orders/charges on retry or timeout.
- Reserve limited stock/slots atomically.
- Enforce legal state transitions.
- Test concurrency, stale quotes and partial failures.

## 5. Customer experience
- Mobile-first responsive UI; accessible labels, landmarks, keyboard controls and visible focus.
- Errors explain problem and correction.
- Explicit loading, empty, success, unavailable and recoverable failure states.
- No misleading price, availability, fulfilment, timing or payment claims.
- Optimize images and API payloads; cache only where freshness rules permit.

## 6. Operations
- Structured logs with request/correlation IDs and redaction.
- Audit security-sensitive and order lifecycle events.
- Monitor order failures, persistence failures, payment reconciliation and notification errors.
- Define backup, restore, migrations and rollback.

## 7. Verification gates
- Unit: schema boundaries, money arithmetic, state transitions and fulfilment rules.
- Integration: transaction, persistence failure, idempotency and ownership.
- Contract: Next.js/API compatibility.
- E2E: delivery, pickup, unavailable item, invalid address, duplicate submit and order lookup.
- Security: IDOR, abuse, malformed payloads, CSRF/CORS, SQL injection and webhook forgery.
- Manual: accessibility and responsive review.
