# File Storage and Media Specification — V1

## Scope
Menu imagery, restaurant/branch media and future operational attachments. Provider is not selected by this document.

## Boundaries
PostgreSQL stores metadata and ownership references, not large binaries. Binary media uses an approved object-storage service. Public menu assets may be publicly delivered; private operational files require short-lived authorized access.

## Metadata
Store stable media ID, object key, media type, byte size, checksum, dimensions, visibility, owner/entity reference, uploader and timestamps. Do not trust client filename or MIME type.

## Upload pipeline
Authorize uploader/target → enforce size/type limits → generate server-controlled key → inspect actual content signature → scan where appropriate → store → persist metadata → publish after validation. Signed uploads require narrow scope, expiry and content constraints.

## Delivery and lifecycle
Use immutable versioned URLs for public assets where feasible. Private assets use short-lived signed access. Define replacement, archival, deletion and retention. Historical order snapshots and legal evidence must not break when catalogue media changes.

## Security
Protect against malicious content, oversized uploads, polyglot files, unauthorized overwrite, public leakage and SSRF via remote URL ingestion. Do not fetch arbitrary user URLs from privileged backend networks.

## Acceptance and open decisions
Unauthorized uploads fail; MIME spoofing rejected; keys cannot overwrite another entity; private links expire. Provider, allowed formats, transformation pipeline, malware scanning, retention and backup remain OPEN.