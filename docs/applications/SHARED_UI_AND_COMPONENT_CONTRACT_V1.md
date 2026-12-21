# Shared UI and Component Contract — V1

## Purpose
Shared engineering rules for Customer Website, Admin Dashboard and Rider App without forcing identical page composition.

## Shared foundations
Approved brand tokens; typed API client; canonical error model; accessible form primitives; currency/date/status formatting; app-specific session adapters; privacy-safe observability hooks.

## Composition
Customer Website prioritizes discovery and checkout. Admin Dashboard prioritizes operational density and safe actions. Rider App prioritizes assignment clarity and field reliability. Reuse primitives where useful; layouts remain task-specific.

## Component contracts
Components receive typed data and explicit callbacks. Data fetching belongs at defined data boundaries. Hidden controls do not provide authorization. Money is formatted from server values. Unknown backend statuses render safely without inventing a transition.

## State and errors
Represent loading, empty, error, stale and disabled states. Mutations expose pending and confirmed outcomes. Errors use stable codes, safe messages and optional field details; never render raw server exceptions.

## Accessibility and performance
Semantic HTML, keyboard support, visible focus, contrast, reduced motion and screen-reader announcements are mandatory. Avoid layout shift, unnecessary JS and unbounded lists; paginate/virtualize based on measurement.

## Testing
Test shared primitives independently and across all three apps, including keyboard semantics, responsive breakpoints, malformed API data, unknown statuses and error recovery.