# Admin Dashboard Specification — V1

## Role and access
Operational interface for authorized MFC staff. MFC-managed authentication; explicit branch scope and server-enforced permissions. Platform-wide security administration is separate from branch operational roles.

## Modules
Staff authentication/session; branch overview; order review inbox; order detail/audit timeline; shared kitchen queue; catalogue/availability/price management within permissions; dine-in table/session view; pickup handover; manual delivery assignment/reassignment; staff/role assignment where authorized; exception and audit views.

## Role behavior
Branch Manager reviews/accepts/rejects and performs permitted branch operations. Order & Handover Staff creates assisted orders and performs explicitly granted review/handover actions. Kitchen Staff operates accepted queue and transitions ACCEPTED → PREPARING → READY. Never infer permissions from UI role labels.

## Interaction requirements
Show branch, status and timestamps clearly. Use confirmation for irreversible actions. Network recovery reloads durable server state. Avoid optimistic privileged transitions unless rollback behavior is explicit.

## Audit and security
Show actor/time where operationally relevant. Require reasons for overrides/reassignment. Audit history is immutable through normal UI. Authorize every endpoint/resource server-side; client branch ID is not proof of access. Prevent cross-branch leakage, CSRF, XSS and sensitive-data exposure.

## Acceptance
Role matrix and cross-branch tests pass; duplicate actions are idempotent or conflict safely; queue reflects durable state; overrides are audited.