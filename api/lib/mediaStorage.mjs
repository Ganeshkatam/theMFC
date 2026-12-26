/**
 * Safe Supabase Storage object cleanup for replaced/removed MFC media.
 *
 * Guarantees:
 *   1. Only deletes objects inside the configured Supabase `menu-images` bucket.
 *   2. Never deletes static `/images/...` assets or external URLs.
 *   3. Checks PostgreSQL references across menu_items, branches, categories,
 *      and gallery_images before removing an object so shared images stay intact.
 *   4. Treats storage errors non-destructively so completed database saves
 *      never fail because of a transient Storage delete hiccup.
 */

import { getConfiguredSupabaseOrigin } from "./galleryPolicy.mjs";

const SUPABASE_STORAGE_PATH_PREFIX = "/storage/v1/object/public/menu-images/";
const IMAGE_EXT_RE = /\.(?:webp|png|jpe?g)$/i;
const OBJECT_NAME_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,120}$/;

export function extractSupabaseMenuObjectPath(rawUrl, { supabaseOrigin } = {}) {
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

  if (!parsed.pathname.startsWith(SUPABASE_STORAGE_PATH_PREFIX)) {
    return null;
  }

  const objectPath = parsed.pathname.slice(SUPABASE_STORAGE_PATH_PREFIX.length);
  if (
    !objectPath ||
    objectPath.includes("/") ||
    !OBJECT_NAME_RE.test(objectPath) ||
    !IMAGE_EXT_RE.test(objectPath)
  ) {
    return null;
  }

  return objectPath;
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
  const objectPath = extractSupabaseMenuObjectPath(cleanUrl, { supabaseOrigin: origin });
  if (!objectPath) {
    return { deleted: false, reason: "not-managed-object" };
  }

  if (!serviceKey) {
    return { deleted: false, reason: "storage-not-configured", objectPath };
  }

  if (!pool) {
    return { deleted: false, reason: "db-unavailable", objectPath };
  }

  const normalizedUrl = `${origin}${SUPABASE_STORAGE_PATH_PREFIX}${objectPath}`;
  const referenceCount = await countMediaReferences(pool, {
    imageUrl: normalizedUrl,
    objectPath,
  });

  if (referenceCount > 0) {
    return { deleted: false, reason: "still-referenced", objectPath, referenceCount };
  }

  try {
    const res = await fetchImpl(
      `${origin}/storage/v1/object/menu-images/${encodeURIComponent(objectPath)}`,
      {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${serviceKey}`,
          apikey: serviceKey,
        },
      }
    );

    if (res.ok || res.status === 404) {
      return { deleted: true, objectPath, alreadyGone: res.status === 404 };
    }

    return { deleted: false, reason: "storage-error", status: res.status, objectPath };
  } catch (err) {
    return {
      deleted: false,
      reason: "storage-error",
      error: err instanceof Error ? err.message : String(err),
      objectPath,
    };
  }
}
