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
- Reject mixed-business carts.
- Reject mixed-branch/location carts, even when the business is the same.
- Never silently split a cart or create multiple orders from one submit action.
- Customer must explicitly create a separate cart/checkout for the other branch/business.
- Validate the constraint in the server API, not only the UI.
