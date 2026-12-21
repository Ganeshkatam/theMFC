# Pricing and Catalogue Rules — V1

## Authority
PostgreSQL is the source of truth for catalogue, availability and prices. Client totals and prices are never authoritative.

## Catalogue
A sellable item has stable ID, name, description, category, media references, active status and optional variants/modifiers. Visibility and sellability are separate; historical items remain resolvable after deactivation.

## Pricing
Global base price with optional branch override. Effective price is the active branch override when present, otherwise the global base price. Currency is INR. Store money in integer paise or one documented exact decimal convention; never binary floating point. Persist immutable item, option, unit-price, quantity, tax/fee and line-total snapshots on each order.

## Availability and options
Evaluate availability for assigned branch, fulfilment mode, schedule and item status. Enforce modifier IDs, active state, price deltas and min/max selection rules server-side. Reject unknown, inactive or cross-item option IDs.

## Quote
Return branch context, item snapshots, effective prices, taxes/fees, fulfilment charges, total, currency, expiry and version/fingerprint. Revalidate at submission; stale quotes require refresh, not silent repricing.

## Administration
Price and availability changes are scoped, permission-checked and audited with actor/time. Validate bulk changes fully before mutation.

## Acceptance tests
Cover paise precision, override precedence, inactive override, invalid options, negative/large quantities, stale quote, item-deactivation race, concurrent price change and historical snapshot stability.

## Open decisions
Tax display/configuration, stock tracking, unlisted-price behavior, publishing workflow and unavailable-item presentation require approval.