# Checkout and Fulfilment Flow

**Status:** Proposed target flow; serviceability and slot rules require business configuration.

```mermaid
flowchart TD
    A[Validated cart] --> B[Select business/location]
    B --> C{Fulfilment mode enabled?}
    C -- No --> D[Explain unavailable modes]
    D --> B
    C -- Yes --> E{Delivery or pickup?}
    E -- Delivery --> F[Collect delivery address]
    F --> G[Server checks coverage]
    G --> H{Serviceable?}
    H -- No --> I[Reject address and offer correction]
    I --> F
    H -- Yes --> J[Calculate server-side fees, tax and total]
    E -- Pickup --> K[Show verified pickup location and hours]
    K --> L{Scheduled pickup supported?}
    L -- Yes --> M[Choose server-available slot]
    L -- No --> N[Apply approved immediate pickup policy]
    M --> O[Calculate server-side total]
    N --> O
    J --> P[Show final review]
    O --> P
    P --> Q{Price and availability still valid?}
    Q -- No --> R[Refresh quote and ask customer to review]
    R --> P
    Q -- Yes --> S{Payment policy}
    S -- Online payment --> T[Create pending payment/order intent]
    S -- Pay later or at pickup/delivery --> U[Create order under approved policy]
    T --> V[Provider-confirmed payment result]
    V --> W{Payment succeeded?}
    W -- No --> X[Show failure/retry; reconcile safely]
    W -- Yes --> Y[Confirm order and issue reference]
    U --> Y
    Y --> Z[Customer-safe confirmation and status]
```

## Required safeguards
- Validate mode with an explicit enum; invalid input must not default to pickup.
- Recalculate totals on server and persist quote/order snapshots.
- Idempotency protects order/payment mutations against retries.
- Payment success is established by verified provider response/webhook, not a browser redirect.
- Do not expose a final payable delivery total before serviceability and fees are determined.
