# Branch Configuration and Fulfilment — V1

## Branch roster
MFC V1 has Thagarapuvalasa, Sangivalasa and Pydibhimavaram branches. Verify exact addresses, contacts, hours and operating status before activation.

## Master data
Each branch has stable ID, canonical name, address, contact channel, timezone, active/suspended state and operational metadata. Free-text values must never be authorization or eligibility controls.

## Capabilities
Configure dine-in, pickup and delivery explicitly, with effective dates and temporary pause/closure controls. A branch accepts only enabled modes. Branch selection for pickup/delivery is internal; dine-in QR context determines its branch.

## Assignment invariants
Persist deterministic branch assignment on each order. Revalidate mode capability, hours, serviceability and capacity at quote and submission. One order maps to one branch. Never infer branch from a display string or trust a client-supplied branch ID as proof of eligibility.

## Hours and exceptions
Store weekly schedules and dated exceptions separately under one documented timezone policy. Planned closures and temporary pauses are server-enforced. Overrides require permission, reason and audit.

## Data integrity and acceptance
Use foreign keys and branch-scoped unique constraints. Deactivation must not delete history. Inactive branches and disabled modes cannot receive orders; QR cannot cross branches; historical orders retain original branch; staff cannot access another branch by changing request parameters.

## Open decisions
Verified branch data, capacity thresholds, assignment scoring and override authority require approval.