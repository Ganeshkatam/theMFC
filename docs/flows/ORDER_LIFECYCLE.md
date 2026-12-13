# Order and Payment Lifecycle

**Status:** Proposed state model. Map legacy states deliberately; do not silently rename existing status values.

```mermaid
stateDiagram-v2
    [*] --> DRAFT
    DRAFT --> PENDING_PAYMENT: payment required
    DRAFT --> PLACED: approved pay-later policy
    PENDING_PAYMENT --> PLACED: verified payment success
    PENDING_PAYMENT --> PAYMENT_FAILED: payment failed/expired
    PAYMENT_FAILED --> PENDING_PAYMENT: permitted retry
    PAYMENT_FAILED --> CANCELLED: abandon/expire
    PLACED --> ACCEPTED: business accepts
    PLACED --> REJECTED: business declines
    ACCEPTED --> PREPARING
    PREPARING --> READY_FOR_PICKUP: pickup
    PREPARING --> OUT_FOR_DELIVERY: delivery
    READY_FOR_PICKUP --> COMPLETED: collected
    OUT_FOR_DELIVERY --> COMPLETED: delivered
    PLACED --> CANCELLED: policy permits
    ACCEPTED --> CANCELLED: policy permits
    REJECTED --> REFUND_PENDING: payment captured
    CANCELLED --> REFUND_PENDING: payment captured
    REFUND_PENDING --> REFUNDED: provider-confirmed refund
    COMPLETED --> [*]
    REJECTED --> [*]
    CANCELLED --> [*]
    REFUNDED --> [*]
```

## Separation of concerns
Order/fulfilment state and payment state are distinct dimensions. The diagram illustrates a conceptual lifecycle; actual cancellation/refund eligibility, business acceptance and pay-later methods must be approved and codified.
