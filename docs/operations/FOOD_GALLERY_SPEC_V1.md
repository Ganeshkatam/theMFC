# MFC Food Gallery Specification (V1)

## Overview

The **Inside MFC** Food Gallery presents verified, MFC-owned photographs of restaurant dishes, kitchen operations, and dining spaces. All content is database-driven and managed exclusively by the central owner through the admin application.

No AI-generated, stock, catering, sweets, or bakery imagery may be published in the gallery.

## Data Model

Table: `public.gallery_images` (introduced in migration `028_gallery_images.sql`).

| Column | Type | Constraints / Purpose |
|---|---|---|
| `id` | `TEXT` | Primary key (`gal_<hex>`) |
| `image_url` | `TEXT` | HTTPS Supabase Storage URL (`menu-images` bucket) or safe `/images/` path; no traversal or query strings |
| `storage_object_path` | `TEXT` | Optional object key when uploaded via `POST /admin/upload-image` |
| `alt_text` | `TEXT` | Required accessible description (`3..240` chars) |
| `caption` | `TEXT` | Optional viewer caption (`<= 180` chars) |
| `category_group` | `TEXT` | `food`, `dining`, `kitchen`, or `general` |
| `sort_order` | `INTEGER` | Display order (`0..10000`) |
| `is_active` | `BOOLEAN` | Visibility flag (`TRUE` shown publicly) |
| `created_by` / `updated_by` | `TEXT` | Nullable foreign keys to `public.users(id)` |
| `created_at` / `updated_at` | `TIMESTAMPTZ` | UTC audit timestamps |

### Permissions & Security

- RLS is enabled on `public.gallery_images`.
- `PUBLIC`, `anon`, and `authenticated` roles have no access.
- `mfc_app_role` holds `SELECT`, `INSERT`, `UPDATE`, and `DELETE` via backend policy `gallery_images_backend_all`.
- Migration `028_gallery_images.sql` intentionally inserts zero seed rows.

## API Contract

### Public

- `GET /gallery?limit=N` — Returns `{ images }` containing only active records ordered by `sort_order ASC, created_at ASC`. Cached under Redis domain `gallery:all` (`CACHE_TTL_GALLERY`, default `300s`) with `Cache-Control: public, max-age=0, s-maxage=30, stale-while-revalidate=60`. Omits internal audit fields and storage object paths.

### Owner Admin

All mutation and management routes require an authenticated `owner` session (`401` unauthenticated, `403` non-owner):

- `GET /admin/gallery` — Lists all active and hidden gallery records.
- `POST /admin/gallery` — Validates media policy and metadata, inserts record, invalidates `gallery:all`, writes `GALLERY_IMAGE_CREATED` audit log.
- `POST /admin/gallery/reorder` — Atomically updates `sort_order` for `orderedIds` inside a PostgreSQL transaction, invalidates `gallery:all`, writes `GALLERY_REORDERED` audit log.
- `PATCH /admin/gallery/:id` — Updates metadata, visibility, or ordering, invalidates `gallery:all`, writes `GALLERY_IMAGE_UPDATED` audit log.
- `DELETE /admin/gallery/:id` — Removes the gallery reference, invalidates `gallery:all`, writes `GALLERY_IMAGE_DELETED` audit log.
- Image uploads reuse the existing owner-only `POST /admin/upload-image` endpoint (Supabase Storage `menu-images` bucket, WebP/PNG/JPEG, max 5 MB).

## Customer Website

- **Homepage section (`#gallery`)**: Left editorial panel (`FOOD GALLERY`, `Inside MFC`, supporting copy, `View Gallery` link to `/gallery`) paired with an asymmetric right photo area (up to 2 large primary tiles and 3 supporting tiles, adapting cleanly for 0, 1, 2, 3, 4, or 5+ images with zero blank placeholder cards).
- **Dedicated route (`/gallery`)**: Displays all active verified photographs with optional group filtering when multiple groups exist.
- **Accessible viewer**: Native modal `<dialog closedby="any">` with `showModal()`, visible close button, `Esc` dismissal, pointer-boundary light-dismiss fallback, `ArrowLeft`/`ArrowRight` navigation, meaningful `alt` text, optional caption, and focus return.
- **No merchandising clutter**: Gallery tiles carry no product prices, promotional badges, or cart actions.
