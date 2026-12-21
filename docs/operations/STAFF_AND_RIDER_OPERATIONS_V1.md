# Staff and Rider Operations — V1

## Staff roles
| Role | Authority |
|---|---|
| Branch Manager | Review/accept/reject orders; branch operations; permitted staff management and audited overrides. |
| Order & Handover Staff | Staff-assisted orders; review only with explicit permission; customer/table/pickup/delivery handover. |
| Kitchen Staff | View accepted branch queue; transition ACCEPTED → PREPARING → READY. No acceptance or customer handover by default. |

Every staff identity has explicit branch scope. Backend checks permissions on every operation. Branch Manager does not automatically receive kitchen transition rights.

## Staff lifecycle
Provision → assign branch/role → activate → authenticate → operate → suspend/revoke. Changes to role/scope are audited with actor, target, reason and timestamp. Authorization claims must be refreshed or invalidated safely.

## Rider lifecycle
Riders are MFC staff identities scoped to a branch. Rider can switch Online/Offline. Offline riders cannot receive new assignments; existing assignments remain visible and are not silently cancelled.

## Assignment and delivery
Authorized branch staff manually assign READY delivery orders to eligible Online riders. Verify branch match, active rider, availability and approved workload capacity. Record assignment/reassignment with actor and timestamp. Rider app shows current assignments and permitted progress actions.

## Privacy and recovery
Riders see only currently assigned delivery data necessary for fulfilment. Network loss must not erase assignments. Repeated completion returns the original result. Reassignment revokes previous rider access after commit.

## Open decisions
Rider acceptance timeout, max active assignments, proof of delivery, failed-delivery reasons, cash/UPI reconciliation, shift scheduling and escalation remain OPEN.