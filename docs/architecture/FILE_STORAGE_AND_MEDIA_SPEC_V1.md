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
Unauthorized uploads fail; MIME spoofing rejected; keys cannot overwrite another entity; private links expire. Malware scanning, retention and backup remain OPEN.

## Implemented Admin Upload Normalization (Internal Behavior)
All management image uploads sent through `POST /admin/upload-image` are processed server-side by `api/lib/imageOptimizer.mjs` (`sharp`) **transparently** (do **not** advertise conversion or compression details in the Admin UI):

- **Accepted inputs:** Raster `image/webp`, `image/png`, and `image/jpeg` (validated by actual decoded file header via `sharp(buffer).metadata()`, never trusting client MIME alone).
- **Raw safety ceiling:** `20 MB` maximum decoded image size (`30 MB` JSON/base64 HTTP body limit) and `64 MP` input pixel limit (`limitInputPixels: 64_000_000`) to prevent decompression-bomb DoS.
- **Auto-orientation & resizing:** Applies EXIF orientation (`.rotate()`) and scales down proportionally only when larger (`fit: "inside"`, `withoutEnlargement: true`).
- **Output format:** Every uploaded image is converted to **WebP** (`<slug>-<timestamp>.webp`, stored with `Content-Type: image/webp`) in the target Supabase Storage bucket (`menu`, `categories`, `gallery`, or `branches`).
- **Adaptive compression ladder:** Starts at `1200px` / `quality: 78` (`effort: 6`), and steps down cleanly (`1024px` / `70` → `900px` / `62` → `800px` / `54` → `720px` / `46`) to keep stored WebP objects under the **`300 KB`** storage target (`MAX_STORED_WEBP_BYTES = 300 * 1024`) instead of rejecting large originals or storing oversized files.
- **Client UI rule:** `admin/src/components/ui/MediaUpload.tsx` raises the client guard to `20 MB` and keeps neutral hint/toast copy with no mention of server-side WebP conversion or resizing.
- **Delivery:** Raw Supabase Storage URLs remain hidden behind the `/media/:bucket/:file` API/frontend proxy routes.