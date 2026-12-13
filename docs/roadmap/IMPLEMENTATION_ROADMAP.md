# Implementation Roadmap

Admin UI redesign is out of scope.

## Phase 0 — Evidence and business discovery
Trace existing pages, feature modules, API clients, handlers, database schema/migrations and tests. Inventory businesses, locations, catalogues, pricing and fulfilment rules. Review real brand assets. Decide cart and payment policy.

**Exit:** evidence-based feature matrix; no invented content; launch-critical decisions assigned and answered.

## Phase 1 — Group storefront and identity
Build group home/directory, shared navigation and business-specific landing pages. Use approved logos, content and imagery.

**Exit:** each published business has verified profile/routes; no sub-brand identity is overwritten; responsive/accessibility review passes.

## Phase 2 — Catalogue and cart correctness
Trace and normalize catalogue contracts. Implement server-backed search/list/detail. Preserve business/location context in cart. Add server-side quote validation. Resolve unlisted price and unavailable-item behavior.

**Exit:** server-authoritative price/availability; incompatible lines rejected; money and quantity tests pass.

## Phase 3 — Delivery and pickup
Implement location-specific fulfilment configuration, delivery coverage/fees and pickup location/hours/slots as approved. Secure order confirmation and lookup.

**Exit:** only enabled modes are offered; orders map to real locations; no PII exposure by guessable IDs; duplicate submissions are idempotent.

## Phase 4 — Payment and order operations
Select provider and settlement model. Implement payment attempts, verified webhooks, reconciliation/refunds and separate payment/fulfilment states. Add reliable notifications.

**Exit:** provider-verified payment status, retry-safe webhooks and approved refund/cancellation flow.

## Phase 5 — Business onboarding and launch
Onboard verified group businesses. Run performance, security, accessibility and end-to-end tests. Verify SEO, privacy, monitoring, backups and rollback.

**Exit:** owner and engineering sign-off; operational owners can maintain catalogue, hours, serviceability and fulfilment; critical/high findings closed or formally mitigated.

## Priority
1. Privacy/order integrity.
2. Correct price, availability and business/location ownership.
3. Delivery/pickup correctness.
4. Group discovery and business identity.
5. Payment/notification integrations after policy decisions.
6. Promotions, loyalty, accounts and multi-business checkout as later scope.

Do not begin a major refactor until Phase 0 shows a concrete need.
