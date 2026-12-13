# Cross-Business Cart and Fulfilment Decision Flow

**Status:** DECIDED — cross-business and cross-branch carts are allowed when all participating business locations are in the same village. Any cross-village combination is prohibited.

```mermaid
flowchart TD
    A[Customer cart] --> B[Group lines by business and location]
    B --> C{All cart lines belong to same business AND branch?}
    C -- Yes --> D[Continue checkout]
    C -- No --> E[Block checkout; identify incompatible lines]
    E --> F[Customer removes or moves items into another separate cart]
    F --> B
```

## Enforcement
- Reject mixed-business carts.
- Reject mixed-branch/location carts, even when the business is the same.
- Never silently split a cart or create multiple orders from one submit action.
- Customer must explicitly create a separate cart/checkout for the other branch/business.
- Validate the constraint in the server API, not only the UI.
