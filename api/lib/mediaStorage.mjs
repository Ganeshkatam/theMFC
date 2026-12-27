/**
 * Safe Supabase Storage object management for purpose-based MFC media buckets.
 *
 * Purpose-based public buckets (no `-images` suffix):
 *   - menu        (menu items & combos)
 *   - categories  (menu categories)
 *   - gallery     (food gallery photographs)
 *   - branches    (branch storefront/interior photos)
 *
 * Legacy bucket retained for existing database URLs:
 *   - menu-images
 *
 * Guarantees:
 *   1. Only parses/deletes objects inside explicitly allowlisted public buckets.
 *   2. Never deletes static `/images/...` assets or external URLs.
 *   3. Checks PostgreSQL references across menu_items, branches, categories,
 *      and gallery_images before removing an object so shared images stay intact.
 *   4. Treats storage errors non-destructively so completed database saves
 *      never fail because of a transient Storage delete hiccup.
 */

import { getConfiguredSupabaseOrigin } from "./galleryPolicy.mjs";

export const MEDIA_BUCKETS = Object.freeze([
  "menu",
  "categories",
  "gallery",
  "branches",
]);

export const LEGACY_MEDIA_BUCKETS = Object.freeze(["menu-images"]);

export const ALL_ALLOWED_MEDIA_BUCKETS = Object.freeze([
  ...MEDIA_BUCKETS,
  ...LEGACY_MEDIA_BUCKETS,
]);

const SUPABASE_PUBLIC_PREFIX = "/storage/v1/object/public/";
const IMAGE_EXT_RE = /\.(?:webp|png|jpe?g)$/i;
const OBJECT_NAME_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,120}$/;

const PURPOSE_TO_BUCKET = Object.freeze({
  menu: "menu",
  category: "categories",
  categories: "categories",
  gallery: "gallery",
  branch: "branches",
  branches: "branches",
});

/**
 * Resolves an upload `purpose` value to its canonical Supabase Storage bucket.
 * Defaults to `"menu"` when omitted for backward compatibility.
 * Returns `null` for unsupported purpose strings.
 */
export function resolveMediaBucket(purpose) {
  if (purpose === undefined || purpose === null || String(purpose).trim() === "") {
    return "menu";
  }
  const key = String(purpose).trim().toLowerCase();
  return PURPOSE_TO_BUCKET[key] ?? null;
}

/**
 * Extracts `{ bucket, objectPath }` from an allowlisted Supabase Storage public URL.
 */
export function extractSupabaseMediaObject(
  rawUrl,
  { supabaseOrigin, allowedBuckets = ALL_ALLOWED_MEDIA_BUCKETS } = {}
) {
  const value = String(rawUrl ?? "").trim();
  if (!value || value.startsWith("/") || /[\s\r\n\0\\]/.test(value) || value.includes("..")) {
    return null;
  }

  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    return null;
  }

  if (parsed.protocol !== "https:" || parsed.search || parsed.hash) {
    return null;
  }

  const allowedOrigin = (supabaseOrigin || getConfiguredSupabaseOrigin() || "").replace(/\/+$/, "");
  if (!allowedOrigin || parsed.origin !== allowedOrigin) {
    return null;
  }

  if (!parsed.pathname.startsWith(SUPABASE_PUBLIC_PREFIX)) {
    return null;
  }

  const remainder = parsed.pathname.slice(SUPABASE_PUBLIC_PREFIX.length);
  const slashIdx = remainder.indexOf("/");
  if (slashIdx <= 0) return null;

  const bucket = remainder.slice(0, slashIdx);
  const objectPath = remainder.slice(slashIdx + 1);
  if (
    !allowedBuckets.includes(bucket) ||
    !objectPath ||
    objectPath.includes("/") ||
    !OBJECT_NAME_RE.test(objectPath) ||
    !IMAGE_EXT_RE.test(objectPath)
  ) {
    return null;
  }

  return { bucket, objectPath };
}

/**
 * Backward-compatible helper returning only the object filename across allowed buckets.
 */
export function extractSupabaseMenuObjectPath(rawUrl, options = {}) {
  return extractSupabaseMediaObject(rawUrl, options)?.objectPath ?? null;
}

export async function countMediaReferences(pool, { imageUrl, objectPath }) {
  const { rows } = await pool.query(
    `SELECT (
       (SELECT COUNT(*)::int FROM public.menu_items WHERE image_url = $1) +
       (SELECT COUNT(*)::int FROM public.branches WHERE image_url = $1) +
       (SELECT COUNT(*)::int FROM public.categories WHERE image_url = $1) +
       (SELECT COUNT(*)::int FROM public.gallery_images WHERE image_url = $1 OR storage_object_path = $2)
     ) AS ref_count`,
    [imageUrl, objectPath]
  );
  return Number(rows[0]?.ref_count ?? 0);
}

export async function deleteSupabaseStorageObjectIfUnreferenced({
  pool,
  imageUrl,
  serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim(),
  supabaseOrigin,
  fetchImpl = fetch,
} = {}) {
  const cleanUrl = String(imageUrl ?? "").trim();
  const origin = (supabaseOrigin || getConfiguredSupabaseOrigin() || "").replace(/\/+$/, "");
  const target = extractSupabaseMediaObject(cleanUrl, { supabaseOrigin: origin });
  if (!target) {
    return { deleted: false, reason: "not-managed-object" };
  }

  const { bucket, objectPath } = target;
  if (!serviceKey) {
    return { deleted: false, reason: "storage-not-configured", bucket, objectPath };
  }

  if (!pool) {
    return { deleted: false, reason: "db-unavailable", bucket, objectPath };
  }

  const normalizedUrl = `${origin}${SUPABASE_PUBLIC_PREFIX}${bucket}/${objectPath}`;
  const referenceCount = await countMediaReferences(pool, {
    imageUrl: normalizedUrl,
    objectPath,
  });

  if (referenceCount > 0) {
    return { deleted: false, reason: "still-referenced", bucket, objectPath, referenceCount };
  }

  try {
    const res = await fetchImpl(
      `${origin}/storage/v1/object/${bucket}/${encodeURIComponent(objectPath)}`,
      {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${serviceKey}`,
          apikey: serviceKey,
        },
      }
    );

    if (res.ok || res.status === 404) {
      return { deleted: true, bucket, objectPath, alreadyGone: res.status === 404 };
    }

    return { deleted: false, reason: "storage-error", status: res.status, bucket, objectPath };
  } catch (err) {
    return {
      deleted: false,
      reason: "storage-error",
      error: err instanceof Error ? err.message : String(err),
      bucket,
      objectPath,
    };
  }
}
