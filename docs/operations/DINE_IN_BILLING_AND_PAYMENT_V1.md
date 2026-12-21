# Dine-in Billing and Payment — V1

## Confirmed model
Dine-in supports table QR and staff-assisted ordering. One logical active session exists per table. Multiple accepted orders append until authorized staff closes the session. Each submitted order requires staff acceptance and each accepted order enters the branch kitchen queue independently.

## Session lifecycle
Create the session when the first dine-in order is accepted, not at checkout submission. Append later accepted orders to the same active session. Only authorized staff may close it. Session and table/branch relationships are durable and auditable.

## Bill model
Aggregate eligible order lines and approved adjustments while retaining source order, item, quantity and price snapshots. Never remove traceability to the originating order.

## Payment
Dine-in payment timing and method are OPEN. Do not assume cash, UPI, pay-at-counter, pay-at-table, split bill or online payment. Payment state remains independent of kitchen state.

## Concurrency and closure
Use transaction locks or optimistic versions to prevent duplicate active sessions, lost appended orders, double closure and inconsistent totals. Enforce one active session per table/branch. Define unpaid balance, pending orders, active preparation and post-closure correction behavior before enabling closure.

## Acceptance criteria
Concurrent first orders create one session; subsequent accepted orders append; close is authorized/idempotent; bill reconciles to immutable snapshots; payment and fulfilment states remain separate.

## Open decisions
Methods/timing, split bills, tax/invoice, gratuity, adjustment authority and close-with-unpaid-balance policy.