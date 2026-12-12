# MFC Design System, UI & Copywriting Rules

**Purpose:** These rules govern the evolving Manikanta Food Court client website and product UI. The live site is a work in progress, not a visual reference. Prefer the shared Figma foundations/components and these rules over ad-hoc styling.

**Governing principle:** Preserve MFC's recognizable, joyful Indian-food identity while delivering a contemporary, trustworthy, accessible ordering experience. Brand expression must never reduce legibility, usability, or operational clarity.

## 1. Source of Truth & Change Control

- Use the MFC Figma Foundations & Components file as the canonical source for approved design tokens and component patterns.
- Keep implementation tokens synchronized with Figma; do not introduce near-duplicate colors, spacing, radii, or typography values.
- When a token or component is missing, propose a reusable addition rather than inventing a one-off value.
- Treat the deployed site as an evolving client product, not as a finished design reference.
- Do not replace established page structure or brand cues without a clear usability reason.

## 2. Brand Color System

| Token | Hex | Usage |
|---|---|---|
| Brand Primary | `#F4C400` | Main brand emphasis, selected states, key highlights; use dark text |
| Brand Secondary | `#D5007F` | Brand accents, limited emphasis, selected promotional moments |
| Background | `#FFFDF5` | Warm page canvas |
| Surface | `#FFFFFF` | Cards, menus, dialogs, and content surfaces |
| Text Primary | `#24212B` | Headings and essential content |
| Text Secondary | `#625B66` | Supporting copy and metadata |
| Accent | `#00AEEF` | Restrained informational/illustrative accent; not a default CTA |
| Success | `#14663B` | Success states |
| Warning | `#9E5705` | Warning and pending states |
| Error | `#B81429` | Errors and destructive states |
| Border | `#E8E2D8` | Dividers, outlines, subtle separation |

- Use yellow as a brand cue, not as a large block behind long text. Ensure text on yellow meets contrast requirements.
- Magenta is an accent, not a second competing primary CTA on the same screen.
- Cyan is secondary and informational; avoid mixing all three brand colors in every component.
- Status colors must be paired with labels/icons and never communicate meaning through color alone.
- Do not add neon, glow, arbitrary gradients, glassmorphism, or unapproved palette colors.
- Validate foreground/background contrast for actual component states, including hover, disabled, and focus.

## 3. Typography, Layout & Shape

- Use the approved Figma type styles. If not yet implemented, use a readable contemporary sans-serif for UI and reserve a distinctive display face for limited brand/hero headings; never use decorative fonts for prices, forms, or operational tables.
- Sentence case by default. Avoid all-caps paragraphs, excessive letter spacing, and overly compressed text.
- Suggested responsive hierarchy: display 48–64px desktop / 32–40px mobile; H1 36–48px / 28–36px; H2 28–36px / 24–30px; H3 22–28px; body 16px; supporting text 14px; captions never below 12px except nonessential metadata.
- Use the shared 4px spacing rhythm: 4, 8, 12, 16, 24, 32, 48, 64, 96px. Prefer defined tokens.
- Content max-width around 1280px; use fluid gutters and responsive grids rather than fixed-width layouts.
- Use consistent radius tokens: controls 8px, buttons 10–12px, cards 14–18px, large panels 20–24px. Avoid pill-shaped everything.
- Favor clear surfaces, borders, and intentional whitespace over heavy shadows or decorative containers.
- Prices and quantities should use tabular numerals where supported; display currency as ₹ with Indian number conventions.

## 4. Visual Direction & Food Imagery

- The visual tone is cheerful, appetizing, rooted, confident, and modern—not luxury-minimalist, corporate, or childish.
- Prioritize real, approved MFC product and branch photography. Never fabricate product photos, testimonials, ratings, awards, ingredients, dietary claims, or availability.
- Crop food images to emphasize the product, keep aspect ratios consistent within a collection, and avoid mixing inconsistent lighting/color treatments.
- Avoid generic stock-food imagery when it could misrepresent the actual menu item.
- Use illustration and decorative motifs sparingly; product, price, name, and ordering action remain the focus.
- Keep promotional banners subordinate to the task of browsing and ordering.

## 5. Storefront UX

- Make the primary customer journeys obvious: discover menu, choose branch/order mode, inspect item, add to cart, review cart, and place order.
- Show branch, pickup/delivery eligibility, availability, price, and quantity constraints before the user commits.
- Product cards should prioritize image, recognizable name, price, availability, concise details, and a clear action.
- Keep category navigation and filters understandable on mobile; do not rely on hover-only interactions.
- Cart state must be persistent enough for a reasonable browsing session, clearly editable, and explain unavailable or changed items.
- Never display invented prices, discounts, stock, delivery promises, or fees. Server responses are authoritative.
- Use sticky mobile actions only when they do not obscure content, keyboard focus, or system navigation.
- Distinguish promotional content from actual price and policy information.

## 6. Admin & Operational UI

- Treat admin as a focused operational workspace, visually distinct from customer marketing surfaces but consistent with MFC tokens.
- Prefer horizontal primary navigation, contextual tabs, branch selectors, search/filter controls, full-width data tables, and detail drawers. Do not impose a permanent sidebar unless the information architecture proves it necessary.
- Prioritize scannability, stable column alignment, meaningful empty states, and clear loading/error feedback.
- Separate primary, secondary, and destructive actions. Confirm irreversible actions and show the affected entity/context.
- Frontend is untrusted: backend is authoritative for authentication, authorization/RBAC, pricing, inventory, payment, order status, and delivery transitions.
- Never expose secrets, stack traces, internal identifiers unnecessarily, or raw database errors in UI.

## 7. Components & Interaction

- Build from shared, typed components and design tokens; avoid page-specific copies of buttons, inputs, badges, cards, and dialogs.
- Every interactive element needs clear default, hover, pressed, focus-visible, disabled, loading, success, and error behavior as applicable.
- Use one dominant primary action per decision area; secondary actions must not compete visually.
- Avoid ambiguous icon-only controls. Provide accessible names and tooltips where appropriate.
- Use skeletons only when layout is stable and loading is meaningful; otherwise use concise progress feedback.
- Prevent double submissions, preserve user input on recoverable errors, and make state transitions explicit.
- Animation should communicate state or hierarchy, remain subtle, and respect `prefers-reduced-motion`.

## 8. Accessibility & Responsive Behavior

- Target WCAG 2.2 AA.
- Ensure keyboard access, logical focus order, visible focus rings, semantic headings/landmarks, and screen-reader labels.
- Aim for touch targets of at least 44 × 44 CSS pixels; maintain adequate spacing between adjacent controls.
- Never encode instructions or status using color alone.
- Support zoom/reflow and narrow screens without horizontal page overflow.
- Test mobile, tablet, desktop, keyboard-only, reduced-motion, and high-contrast scenarios.
- Forms require persistent visible labels, field-level validation, and a concise summary when submission fails.

## 9. UI Copy & Brand Voice

- Voice: warm, trustworthy, appetizing, direct, locally grounded, and customer-first. Premium means quality and clarity—not pretentious language.
- Use short sentences, active voice, familiar Indian English, and sentence case.
- Avoid hype, vague superlatives, fake urgency, and claims that cannot be verified.
- Use approved terms consistently: **Sweets, Bakery, Food Court, Custom Cakes, Catering, Delivery, Pickup, Offers, Branches, Sold Out**.
- Prefer specific CTAs: **Explore Menu, Add to Cart, Customize Cake, Request Catering, Find a Branch, Track Order, Save Changes, Cancel Order**. Avoid “Click Here,” “Submit,” “Proceed,” and “Okay” when a meaningful action label is possible.
- Product names should be recognizable (e.g. Kaju Katli, Mysore Pak, Gulab Jamun, Chocolate Truffle Cake, Veg Biryani); descriptions should be concise and factual.
- Do not claim “freshly made,” “pure,” “best,” “traditional recipe,” allergen-free, vegetarian/vegan, or similar unless the client has verified the claim.

## 10. States, Errors & Order Language

- Empty cart: **Your cart is empty.** “Explore our menu and find something you’d like.” CTA: **Explore Menu**.
- No results: **No results found.** “Try another search or browse a category.”
- Errors should state what happened, what the user can do next, and whether their action/data was saved.
- Keep order status language consistent and factual:
  - “We’ve received your order.”
  - “Your order is confirmed.”
  - “We’re preparing your order.”
  - “Your order is ready for pickup.”
  - “Your order is on its way.”
  - “Your order has been delivered.”
  - “Your order has been cancelled.”
  - “We couldn’t complete your delivery.”
- Do not imply an order, payment, cancellation, or refund succeeded until the server confirms it.

## 11. Localization & Content Integrity

- Primary language: English (Indian conventions); design for Telugu localization and expandable labels.
- Use ₹, g/kg, ml/L, and familiar Indian date/time conventions consistently.
- Keep strings externalizable through translation keys; avoid text embedded in images.
- Preserve layout resilience for longer Telugu strings and translated content.
- Never invent branch addresses, operating hours, contact details, legal policies, prices, menu availability, delivery coverage, or business history.

## 12. Definition of Done

Before shipping a UI change, verify:
- It uses approved tokens/components or documents a justified new token.
- Mobile and desktop layouts are coherent and usable.
- Contrast, keyboard focus, labels, and touch targets are checked.
- Loading, empty, error, disabled, and success states are considered.
- Copy and business claims are accurate and client-approved.
- Pricing, availability, permissions, and transactional outcomes are server-authoritative.
- No unrelated page or client scope was changed.
