# Customer Account and Profile Specification — V1

## Purpose
Define customer identity and profile behavior. Authentication is mandatory before order placement; guest checkout is excluded. MFC-managed authentication is authoritative. Supabase is PostgreSQL infrastructure only.

## Identity lifecycle
Register using an approved identifier and credential flow; validate and create the identity; verify contact before sensitive actions and ordering under the approved policy; issue a revocable server-managed session; support profile updates, recovery and account closure under retention rules.

## Profile and address data
A profile has a stable backend-generated customer ID, display name, verified contact identifiers, account status and timestamps. Saved addresses belong to one customer and include only required recipient, address, postal and delivery-instruction fields. Revalidate serviceability at quote and submission. Historical orders retain immutable address snapshots.

## Security
Use a current password hashing scheme if passwords are selected, secure revocable sessions, rate limits, CSRF protection where applicable, generic authentication errors and server-side ownership checks. Never expose password hashes, session secrets or verification tokens. Audit security-sensitive changes without logging credentials or full address payloads.

## API operations
Register, verify contact, login, logout, renew/revoke session, get/update profile, list/create/update/delete addresses and request account closure. All mutations require schema validation, bounded payloads and stable safe error codes.

## Acceptance criteria
Unauthenticated order submission fails; cross-customer profile/address access is denied; expired/revoked sessions fail; address edits do not rewrite historical order snapshots; verification and recovery resist replay and account enumeration.

## Open decisions
Authentication identifier, verification channel, password/passkey policy, recovery process, contact-change verification and account-closure retention require approval.