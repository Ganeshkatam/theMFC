# Product and Engineering Specifications

This directory contains the product requirements, operational policies and technical specifications for **Manikanta Food Court (MFC) Restaurant V1**.

## Canonical V1 model
- **Active branches:** **Thagarapuvalasa** and **Sangivalasa** (**Pydibhimavaram** stays excluded).
- **Fulfilment modes (exactly three):**
  - **Dine-in:** QR-code ordering and staff-assisted ordering (two entry methods of the same mode).
  - **Pickup:** Customer collects the order from the assigned branch.
  - **Delivery:** MFC's own riders deliver the order.
- **Table reservations:** A separate feature, **not** a fulfilment mode (and distinct from physical dining tables and active dine-in sessions).

## Core documents
- [Product scope V1](product/PRODUCT_SCOPE_V1.md)
- [Product requirements (PRD)](product/PRD.md)
- [Functional requirements](product/FUNCTIONAL_REQUIREMENTS.md)
- [Customer journeys](product/CUSTOMER_JOURNEYS.md)
- [Current implementation baseline](architecture/CURRENT_IMPLEMENTATION.md)
- [Commerce architecture](architecture/COMMERCE_ARCHITECTURE.md)
- [Order and fulfilment requirements](requirements/ORDERS_AND_FULFILMENT.md)
- [Security and quality requirements](requirements/SECURITY_AND_QUALITY.md)
- [Implementation roadmap](roadmap/IMPLEMENTATION_ROADMAP.md)
- [Visual composition & section transition standard](design/VISUAL_COMPOSITION_STANDARD.md)
- [Open decisions](decisions/OPEN_DECISIONS.md)

## Status convention
- **DECIDED / CONFIRMED** — explicitly approved by the project owner.
- **OBSERVED** — found in code; not proof of product authority or production readiness.
- **PROPOSED** — target behavior recommended here.
- **OPEN** — requires a business, operational, legal or technical decision.
- **DEFERRED** — excluded from V1.

## Flow diagrams
- [Flow diagram index](flows/README.md) — Mermaid diagrams for discovery, checkout/fulfilment, order lifecycle and historical flows.
- [Checkout and fulfilment flow](flows/CHECKOUT_FULFILMENT.md)

## MFC Restaurant V1 specifications

### Product
- [Customer account and profile](product/CUSTOMER_ACCOUNT_AND_PROFILE_SPEC_V1.md)
- [Pricing and catalogue rules](product/PRICING_AND_CATALOGUE_RULES_V1.md)
- [Cart and checkout](product/CART_AND_CHECKOUT_SPEC_V1.md)
- [Order tracking and notifications](product/ORDER_TRACKING_AND_CUSTOMER_NOTIFICATIONS_V1.md)
- [Cancellation and refund policy](product/CANCELLATION_AND_REFUND_POLICY_V1.md)

### Operations
- [Branch configuration and fulfilment](operations/BRANCH_CONFIGURATION_AND_FULFILMENT_V1.md)
- [Staff and rider operations](operations/STAFF_AND_RIDER_OPERATIONS_V1.md)
- [Delivery and pickup policy](operations/DELIVERY_AND_PICKUP_POLICY_V1.md)
- [Dine-in workflow (QR & staff-assisted)](operations/DINE_IN_WORKFLOW.md)
- [Dine-in billing and payment](operations/DINE_IN_BILLING_AND_PAYMENT_V1.md)
- [Table reservations specification](operations/TABLE_RESERVATIONS_SPEC_V1.md)

### Applications
- [Customer Website](applications/CUSTOMER_WEBSITE_SPEC_V1.md)
- [Admin Dashboard](applications/ADMIN_DASHBOARD_SPEC_V1.md)
- [Rider App](applications/RIDER_APP_SPEC_V1.md)
- [Shared UI and component contract](applications/SHARED_UI_AND_COMPONENT_CONTRACT_V1.md)

### Architecture
- [Integration contracts and event catalog](architecture/INTEGRATION_CONTRACTS_AND_EVENT_CATALOG_V1.md)
- [Realtime and notification architecture](architecture/REALTIME_AND_NOTIFICATION_ARCHITECTURE_V1.md)
- [File storage and media](architecture/FILE_STORAGE_AND_MEDIA_SPEC_V1.md)
- [Third-party service integration](architecture/THIRD_PARTY_SERVICE_INTEGRATION_V1.md)

### Quality and delivery
- [End-to-end acceptance scenarios](quality/END_TO_END_ACCEPTANCE_SCENARIOS_V1.md)
- [Security acceptance checklist](quality/SECURITY_ACCEPTANCE_CHECKLIST_V1.md)
- [Performance and load test plan](quality/PERFORMANCE_AND_LOAD_TEST_PLAN_V1.md)
- [Domain architecture and deliverables](roadmap/IMPLEMENTATION_PHASES_AND_DELIVERABLES_V1.md)
- [Product capabilities overview](roadmap/IMPLEMENTATION_ROADMAP.md)

### Temporary engineering status (non-canonical)
- [Engineering progress report](reports/ENGINEERING_PROGRESS_REPORT.md) — temporary status snapshot, kept separate from canonical specifications.
