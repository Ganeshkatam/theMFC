# Cross-Business Cart and Fulfilment Decision Flow

**Status:** DECIDED — cross-business and cross-branch carts are allowed when all participating business locations are in the same village. Any cross-village combination is prohibited.

```mermaid
flowchart TD
    A[Customer cart] --> B[Group lines by business and location]
    B --> C{All selected locations share canonical village ID?}
    C -- Yes --> D[Validate per-business and per-branch fulfilment]
    D --> E{All participating businesses support coordinated checkout?}
    E -- Yes --> F[Create parent checkout with business/location fulfilment groups]
    E -- No --> G[Reject combined checkout and explain limitation]
    C -- No --> H[Block cross-village cart; ask customer to split checkout]
```

## Enforcement
- Allow multiple businesses and branches only when all selected fulfilment locations resolve to the same canonical village ID.
- Reject cross-village carts at API validation.
- Preserve business/branch ownership in separate fulfilment groups under a parent checkout/order reference.
- Each participating business/branch retains its own item availability, preparation, fulfilment, cancellation/refund and status responsibility.
- A combined checkout must not imply shared inventory, a single delivery route, or unified settlement unless explicitly implemented and configured.
- If coordinated checkout/payment/fulfilment is not operationally supported, fail closed with a clear message rather than silently splitting orders.
- Validate village identity and eligibility server-side; client checks are UX only.
