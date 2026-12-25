# Branch Configuration and Fulfilment — V1

## Branch roster
MFC V1 has **two active branches**: **Thagarapuvalasa** (`thagarapuvalasa`) and **Sangivalasa** (`sangivalasa`). **Pydibhimavaram** (`pydibhimavaram`) stays **excluded** from V1 catalogue, quotes, checkout, fulfilment, kitchen, delivery stops, rider assignment, and table reservations.

Verify exact addresses, contacts, hours and operating status for the two active branches before production activation.

## Master data
Each branch has stable ID, canonical name, address, contact channel, timezone, active/suspended state, `cod_enabled`, `delivery_radius_km` and operational metadata. Free-text values must never be authorization or eligibility controls.

## Capabilities
Configure **dine-in** (QR-code and staff-assisted ordering), **pickup** (customer collects from assigned branch), and **delivery** (MFC's own riders) explicitly, with effective dates and temporary pause/closure controls. A branch accepts only enabled modes.
- **Branch assignment for pickup and delivery** is internal server-side routing; no general customer-facing branch picker, and internal branch allocation details remain hidden from customers in V1.
- **Dine-in** QR or staff-assisted table context resolves its branch explicitly and validates it against the active V1 branch allowlist.
- **Table reservations** are managed per active V1 branch as a separate booking feature, not a fulfilment mode (`TABLE_RESERVATIONS_SPEC_V1.md`).

## Assignment invariants
Use strict allowlist filtering (`V1_PARTICIPATING_BRANCH_IDS = ['thagarapuvalasa', 'sangivalasa']`) — never an exclusion-only filter. Persist deterministic branch assignment on each order and revalidate inside allocation transactions. Revalidate mode capability, hours, serviceability and capacity at quote and submission. One customer order maps cleanly to server-allocated fulfilment groups. Never infer branch from a display string or trust a client-supplied branch ID as proof of eligibility. Fail closed when no active participating branch qualifies.

## Hours and exceptions
Store weekly schedules and dated exceptions separately under one documented timezone policy (`Asia/Kolkata` / IST). Planned closures and temporary pauses are server-enforced. Overrides require permission, reason and audit.

## Data integrity and acceptance
Use foreign keys and branch-scoped composite unique constraints (including `dining_tables(id, branch_id)` and `dine_in_sessions(id, branch_id)`). Deactivation must not delete history. Inactive or excluded branches (`pydibhimavaram`) and disabled modes cannot receive orders or reservations; QR cannot cross branches; historical orders retain original branch; staff cannot access another branch by changing request parameters.

## Open decisions
Verified branch contact/address data, capacity thresholds, assignment scoring and override authority require approval.
