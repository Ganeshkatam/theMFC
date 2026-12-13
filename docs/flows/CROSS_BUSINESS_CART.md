# Cross-Business Cart and Fulfilment Decision Flow

**Status:** DECIDED — multi-business and multi-branch ordering are prohibited. Each cart/checkout is bound to exactly one business and one branch/location.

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
