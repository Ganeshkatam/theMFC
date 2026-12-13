# Group Discovery and Catalogue Flow

**Status:** Proposed public storefront journey.

```mermaid
flowchart TD
    A[Customer opens Manikanta Group storefront] --> B[Group home]
    B --> C[Browse participating businesses]
    C --> D{Business active and published?}
    D -- No --> E[Show unavailable state / return to directory]
    D -- Yes --> F[Business landing page]
    F --> G[Choose catalogue or menu]
    G --> H[Browse category or search]
    H --> I[Open item]
    I --> J{Item available and price confirmed?}
    J -- No --> K[Show unavailable or quote-required state]
    K --> H
    J -- Yes --> L[Choose valid options and quantity]
    L --> M[Add to cart]
    M --> N[Continue browsing or view cart]
    N --> O[Server validates cart]
    O --> P{Valid and compatible?}
    P -- No --> Q[Show line-specific correction]
    Q --> H
    P -- Yes --> R[Checkout]
```

## Rules
- Only verified businesses/catalogue content is published.
- Cart lines retain business and location context.
- Client-supplied prices are never authoritative.
- Cross-business compatibility is handled by the policy in [cross-business cart](CROSS_BUSINESS_CART.md).
