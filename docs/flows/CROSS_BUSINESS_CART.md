# Cross-Business Cart and Fulfilment Decision Flow

**Status:** OPEN business decision. Recommended initial launch: one business and one fulfilment location per checkout.

```mermaid
flowchart TD
    A[Customer cart] --> B[Group lines by business and location]
    B --> C{One business and one location?}
    C -- Yes --> D[Continue single-business checkout]
    C -- No --> E{Multi-business checkout approved?}
    E -- No --> F[Explain constraint and let customer split/remove lines]
    F --> G[Create separate carts/checkouts]
    E -- Yes --> H[Partition into fulfilment groups]
    H --> I[Validate mode, serviceability, fees and availability per group]
    I --> J{All groups valid?}
    J -- No --> K[Show group-specific errors; revise cart]
    J -- Yes --> L{Unified payment and settlement approved?}
    L -- No --> M[Separate payment/order operations per group]
    L -- Yes --> N[Approved parent checkout/payment orchestration]
    M --> O[Link group references to customer-visible checkout]
    N --> O
    O --> P[Independent fulfilment status per group]
```

## Do not assume
- One delivery vehicle or pickup point can serve different businesses.
- Fees, taxes, refunds or cancellation policies are identical across businesses.
- A single payment can be split/settled correctly without provider and merchant approval.
