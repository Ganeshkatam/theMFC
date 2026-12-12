# MFC Design System, UI & Copywriting Rules

**Governing Principle:** MFC must look like a trusted heritage food brand brought into the contemporary digital world. Write like a trusted local food brand, communicate like a modern digital product, and never sacrifice clarity for marketing language.

---

## 1. Color System (Contemporary Heritage Palette)

| Token | Color | Hex | Usage |
|---|---|---|---|
| Brand Primary | Deep Burgundy | `#651C32` | Brand emphasis, headers, primary CTAs |
| Brand Secondary | Antique Gold | `#B58A45` | Accent, icons, highlights (not primary text on cream) |
| Background | Warm Ivory | `#FBF7F0` | Page background |
| Surface | White Cream | `#FFFDF9` | Cards, elevated content surfaces |
| Text Primary | Charcoal | `#272321` | Primary text (high contrast) |
| Text Secondary | Warm Grey | `#716A65` | Descriptions, metadata |
| Accent Green | Deep Leaf | `#315D45` | Veg indicators, natural accents |
| Success | Accessible Green | `#28734A` | Availability & positive states |
| Warning | Amber | `#946200` | Warnings, pending states |
| Error | Muted Red | `#B42332` | Errors and destructive actions |
| Border | Warm Neutral | `#E7DED2` | Dividers and functional group borders |

- Avoid more than one strong accent per component; never communicate status by color alone.
- Forbidden: synthetic neons, electric cyan, glowing purples, AI multi-color gradients, glassmorphic blurs.

---

## 2. Typography, Spacing & Shape

- **Fonts**: `Playfair Display` (Display / Headings) + `Inter` (Body, UI controls, numeric & price displays with `tabular-nums`).
- **Type Scale**: Display `52–64px` (`36–44px` mobile), H1 `40–48px` (`32–36px`), H2 `32–36px` (`26–30px`), H3 `24–28px` (`22–24px`), H4 `20px` (`18–20px`), Body Large `18px`, Body `16px`, Body Small `14px`, Caption `12–13px`. Sentence case by default.
- **4px Spacing Scale**: `4 / 8 / 12 / 16 / 24 / 32 / 48 / 64 / 96px`. Max content width `1280px` on a 12-column grid.
- **Corner Radii**: Small controls `8px`, Buttons `10–12px`, Product cards `14–18px`, Large panels `20–24px`, Modal dialogs `16–20px`.
- **Elevation**: Subtle shadows; prefer border and surface contrast over heavy elevation.
- **Accessibility & Motion**: Target WCAG 2.2 AA, minimum `44 × 44px` touch targets, visible keyboard focus, functional animation only, respect `prefers-reduced-motion`.

---

## 3. Storefront & Admin UI Rules

- **Customer Storefront**: Clear MFC identity, category discovery, branch selection, cart, authentic product photography (or honest placeholder—never fake stock food photos), and zero fabricated prices or claims.
- **Admin Dashboard**: Visually distinct operational workspace using **horizontal primary navigation**, contextual tabs, search, branch selector, full-width tables, and detail drawers (no mandatory permanent sidebar). Differentiate primary vs. destructive actions with explicit confirmation for irreversible actions.
- **Security-Related UI**: Frontends are untrusted clients; never expose secrets, stack traces, or internal DB errors. Backend API is authoritative for auth, RBAC, pricing, inventory, payment, order status, and delivery transitions.

---

## 4. UI Copywriting & Brand Terminology

- **Voice**: Warm, trustworthy, appetizing, simple, premium (not pretentious), rooted, customer-first. Everyday English, active voice, short sentences, sentence case.
- **Preferred Terms** *(use consistently)*: `Sweets`, `Bakery`, `Food Court`, `Custom Cakes`, `Catering`, `Delivery`, `Pickup`, `Offers`, `Branches`, `Sold Out`.
- **Action CTAs** *(avoid Click Here, Submit, Proceed, Go, Okay)*: `Explore Menu`, `Add to Cart`, `Continue to Checkout`, `Place Order`, `Customize Cake`, `Request Catering`, `Find a Branch`, `Track Order`, `Sign In`, `Save Changes`, `Cancel Order`.
- **Product Naming**: Recognizable names (`Kaju Katli`, `Mysore Pak`, `Gulab Jamun`, `Chocolate Truffle Cake`, `Veg Biryani`), no marketing-padded titles, 1–2 sentence descriptions.
- **Order Statuses**: `We've received your order.` / `Your order is confirmed.` / `We're preparing your order.` / `Your order is ready for pickup.` / `Your order is on its way.` / `Your order has been delivered.` / `Your order has been cancelled.` / `We couldn't complete your delivery.`
- **Error, Form & Empty States**: Visible labels always; explain what happened + next step; Empty cart: **Your cart is empty** — `Explore our menu and find something you love.` (`Explore Menu`); No results: **No results found** — `Try another search term or browse our categories.`
- **Localization**: Primary English (Indian spelling/conventions), Telugu-ready (translation keys, expandable labels, `₹`, `g`/`kg`, `ml`/`L`).
