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

### Dropdown contract (`CustomDropdown` — Customer Web)
- Native `<select>` elements are disallowed across `web/src/**/*.tsx` (enforced by `web/tests/customDropdown.test.mjs`).
- `ReservationsClient.tsx` (`resv-duration`, `resv-section-filter`) uses `CustomDropdown` with `variant="pill"`:
  - Compact controls inside tight sidebars/toolbars should override sizing via `buttonClassName` while preserving legible border contrast, `min-h-[36px]`–`min-h-[38px]` triggers, and `min-h-[40px]` listbox options.
  - Use `align="left"` when a control may wrap to the left edge at `360px` / `390px` (prevents left-edge viewport clipping), and `align="right"` only when the control stays anchored to a right edge across breakpoints.
  - Parent cards containing `CustomDropdown` must not apply `overflow-hidden`.
- Required keyboard contract: `Enter` / `Space` open, `ArrowDown` / `ArrowUp` navigate (`aria-activedescendant`), `Home` / `End` jump to boundaries, `Enter` commits, `Escape` closes, and focus returns to the `role="combobox"` trigger.
- **Known limitation:** `web/src/components/ui/CustomDropdown.tsx:161` has a pre-existing `react-hooks/exhaustive-deps` warning tracked for Phase 4 lint remediation.

## Testing
Test shared primitives independently and across all three apps, including keyboard semantics, responsive breakpoints (`360px`, `390px`, `1440px`), malformed API data, unknown statuses and error recovery. In `web/`, run `npm --prefix web test` (`node --experimental-strip-types --test tests/*.test.mjs`) and `npm --prefix web run test:e2e`.