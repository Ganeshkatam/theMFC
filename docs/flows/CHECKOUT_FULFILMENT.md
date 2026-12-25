# Checkout and Fulfilment Flow

**Status:** Aligned to MFC V1 canonical fulfilment model (active branches: **Thagarapuvalasa** and **Sangivalasa**; **Pydibhimavaram** excluded). Serviceability, fees and pickup slot rules remain subject to business configuration.

> **Note:** **Table reservations** are a separate feature (`/reservations`), **not** a fulfilment mode in checkout. See `../operations/TABLE_RESERVATIONS_SPEC_V1.md`.

```mermaid
flowchart TD
    A["Authenticated PostgreSQL cart"] --> B{"Fulfilment mode (explicit enum)"}
    B -- "dine_in" --> C["Resolve QR or staff-assisted table & active session"]
    C --> D{"Active V1 branch, table & session valid?"}
    D -- "No" --> E["Fail closed (409/404); ask staff for assistance"]
    D -- "Yes" --> M["Server-authoritative quote (prices, offers, tax)"]

    B -- "pickup" --> F["Server assigns eligible active V1 branch internally"]
    F --> G{"Pickup enabled & branch open?"}
    G -- "No" --> H["Reject with clear reason"]
    G -- "Yes" --> I["Show verified collection instructions / slot policy"]
    I --> M

    B -- "delivery" --> J["Collect/select delivery address"]
    J --> K["Server checks serviceability, COD eligibility & active V1 branch"]
    K --> L{"Serviceable?"}
    L -- "No" --> J
    L -- "Yes" --> M

    M --> N{"Price, offers & availability still valid?"}
    N -- "No" --> O["Refresh quote and ask customer to review"]
    O --> M
    N -- "Yes" --> P["Submit order with idempotency key (auth required)"]
    P --> Q["Order created as SUBMITTED (pending staff review) & cart cleared"]
    Q --> R["Customer-safe confirmation & live tracking (stops at terminal state)"]
```

## Validation paths by fulfilment mode
1. **Dine-in (`dine_in`):**
   - Entry methods: **QR-code ordering** (`/qr`, `/qr/[branchCode]`) or **staff-assisted ordering** (authenticated staff interface). Both execute the identical quote, validation and order pipeline.
   - Server verifies branch is in the V1 allowlist (`thagarapuvalasa`, `sangivalasa`), table belongs to that branch, table is active/available, and dine-in session is `OPEN`.
   - Reject excluded, inactive, cross-branch or closed-session contexts fail-closed (`409` / `404`). Never silently convert failed dine-in into pickup or delivery.
2. **Pickup (`pickup`):**
   - Server internally assigns an eligible active V1 branch (no customer-facing branch picker; internal branch allocation details remain hidden from customers in V1).
   - Verifies pickup capability and verified collection hours/slot policy; supports handover verification code once `READY`.
3. **Delivery (`delivery`):**
   - Fulfilled exclusively by **MFC's own riders** (manual branch assignment once `READY`; no third-party delivery or automated dispatch).
   - Server validates delivery address serviceability, COD eligibility, delivery fee, minimum order and active V1 branch eligibility before final quote and again at placement.

## Required safeguards
- Customer authentication is mandatory for cart mutations and order placement (`401 CUSTOMER_AUTH_REQUIRED`); guest checkout and `localStorage` cart fallback are excluded.
- Validate mode with an explicit enum (`dine_in`, `pickup`, `delivery`); invalid input must not default to pickup.
- Recalculate item totals, offers/coupons, taxes and fees exclusively on the server and persist immutable order snapshots.
- Enforce idempotency scoped to the authenticated customer (`409 IDEMPOTENCY_KEY_CONFLICT` on cross-account or payload mismatch).
- Separate order placement (`SUBMITTED`) from acceptance (`ACCEPTED` / `REJECTED`), kitchen progress and payment settlement.
- Tracking stops polling once an order reaches a terminal status (`COMPLETED`, `REJECTED`, `CANCELLED`, `DELIVERED`, `HANDED_OVER`).
