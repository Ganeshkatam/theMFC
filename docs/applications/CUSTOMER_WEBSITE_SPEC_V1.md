# Customer Website Specification — V1

## Role
Customer-facing interface for MFC menu discovery, account management, cart, checkout and authenticated order tracking.

## Screens
Home/restaurant information; menu/category and item detail; cart; checkout; registration/login/verification/recovery; profile and saved addresses; order confirmation/history/tracking; dine-in QR entry; help and approved policy pages.

## Main journey
Discover menu → select item/options → cart → choose dine-in/pickup/delivery → resolve branch → enter mode-specific details → server quote → authenticated submission → pending staff review → tracking.

## UI states
Define loading, empty, error, stale, unavailable and success states for data-backed screens. Distinguish submitted/pending review from accepted. Do not imply preparation has started before kitchen transition.

## Client architecture
Typed API contracts and centralized error handling. Client state is presentation-only, never authority for price, branch, permissions, availability or order status. Avoid browser localStorage for credentials; use approved secure session mechanism.

## Security and accessibility
Backend enforces resource ownership. Validate QR context server-side. Rate-limit auth, quote and order endpoints. Protect against XSS, CSRF and open redirects. Use semantic controls, keyboard navigation, visible focus, accessible names, contrast, reduced motion and responsive layouts.

## Acceptance
All enabled journeys work on mobile and desktop; stale/invalid checkout is rejected safely; duplicate submission is idempotent; only the order owner can view order details.