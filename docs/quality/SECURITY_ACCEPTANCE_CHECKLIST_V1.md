# Security Acceptance Checklist — V1

## Identity and sessions
- [ ] Registration, verification, login and recovery are rate-limited.
- [ ] Password hashing uses an approved current scheme and parameters.
- [ ] Session secrets are random, revocable, rotated and never logged.
- [ ] Cookie sessions use Secure, HttpOnly and appropriate SameSite settings.
- [ ] CSRF protections apply where required.
- [ ] Authentication errors resist account enumeration.

## Authorization
- [ ] Customer ownership is checked server-side on every resource.
- [ ] Staff permissions and branch scope are checked server-side.
- [ ] Rider accesses only current assignments.
- [ ] Client actor/customer/branch IDs are not treated as authorization.
- [ ] Cross-customer, cross-branch and cross-rider negative tests pass.

## API and abuse
- [ ] Strict schemas, bounds and allowlists validate inputs.
- [ ] SQL is parameterized; pagination and request sizes are bounded.
- [ ] Idempotency is actor-scoped and payload-bound.
- [ ] Error responses contain safe messages and correlation IDs only.
- [ ] CORS allowlist and credential policy are explicit.
- [ ] Distributed rate limiting is safe across multiple instances.

## Data and infrastructure
- [ ] Secrets are outside source control and client bundles.
- [ ] TLS certificate validation is enabled.
- [ ] PII is minimized, access-controlled and redacted in logs.
- [ ] Backups and restore access are protected.
- [ ] Privileged changes and overrides are audited.
- [ ] Webhooks verify signatures and replay windows.
- [ ] Uploads validate content and size; dependencies/images are scanned.
- [ ] Security headers and production configuration are reviewed.

## Release evidence
Record test report, dependency scan, configuration review, unresolved risks, owner and mitigation deadline. Critical/high findings block release unless formally accepted by an authorized risk owner.