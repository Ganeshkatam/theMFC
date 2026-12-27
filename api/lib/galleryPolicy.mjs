/**
 * Validation, media policy, and projection helpers for MFC Food Gallery.
 *
 * Enforces an explicit media allowlist so arbitrary external URLs,
 * data URIs, javascript: URLs, plaintext HTTP, and traversal paths are
 * rejected before persisting to PostgreSQL.
 */

export const GALLERY_CATEGORY_GROUPS = Object.freeze([
  "food",
  "dining",
  "kitchen",
  "general",
]);

export const DEFAULT_SUPABASE_URL = "https://iufrorvgbxundoxeoome.supabase.co";
const IMAGE_EXT_RE = /\.(?:webp|png|jpe?g)$/i;
const LOCAL_IMAGE_PATH_RE = /^\/images\/[a-zA-Z0-9/_-]+\.(?:webp|png|jpe?g)$/i;
const SUPABASE_PUBLIC_PREFIX = "/storage/v1/object/public/";
const ALLOWED_GALLERY_BUCKETS = Object.freeze(["gallery", "menu-images"]);

export function getConfiguredSupabaseOrigin() {
  const raw = (process.env.SUPABASE_URL?.trim() || DEFAULT_SUPABASE_URL).replace(/\/+$/, "");
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:") return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

/**
 * Validates a gallery image URL against the MFC media policy.
 * Allowed sources:
 *   1. Configured Supabase Storage public bucket `/storage/v1/object/public/gallery/<file>`
 *      (and legacy `/storage/v1/object/public/menu-images/<file>` for existing rows)
 *   2. Approved local static asset path `/images/<safe-path>.(webp|png|jpg|jpeg)`
 */
export function validateGalleryImageUrl(rawUrl, { supabaseOrigin } = {}) {
  const value = String(rawUrl ?? "").trim();
  if (!value || value.length > 500) {
    return { ok: false, error: "Image URL is required and must be under 500 characters." };
  }
  if (/[\s\r\n\0\\]/.test(value) || value.includes("..")) {
    return { ok: false, error: "Image URL contains invalid characters or traversal." };
  }

  if (value.startsWith("/")) {
    if (!LOCAL_IMAGE_PATH_RE.test(value)) {
      return {
        ok: false,
        error: "Relative image paths must point to /images/<path> with a .webp, .png, or .jpg extension.",
      };
    }
    return { ok: true, imageUrl: value, storageObjectPath: null };
  }

  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    return { ok: false, error: "Image URL must be a valid HTTPS MFC media URL or /images/ path." };
  }

  if (parsed.protocol !== "https:") {
    return { ok: false, error: "External gallery image URLs must use HTTPS." };
  }
  if (parsed.search || parsed.hash) {
    return { ok: false, error: "Gallery image URLs must not include query strings or fragments." };
  }

  const allowedOrigin = supabaseOrigin || getConfiguredSupabaseOrigin();
  if (!allowedOrigin || parsed.origin !== allowedOrigin) {
    return {
      ok: false,
      error: "Only photos hosted in MFC's Supabase Storage bucket or /images/ are permitted.",
    };
  }

  if (!parsed.pathname.startsWith(SUPABASE_PUBLIC_PREFIX)) {
    return {
      ok: false,
      error: "Supabase gallery photos must reside inside the gallery bucket (or legacy menu-images bucket).",
    };
  }

  const remainder = parsed.pathname.slice(SUPABASE_PUBLIC_PREFIX.length);
  const slashIdx = remainder.indexOf("/");
  const bucket = slashIdx > 0 ? remainder.slice(0, slashIdx) : "";
  const objectPath = slashIdx > 0 ? remainder.slice(slashIdx + 1) : "";
  if (!ALLOWED_GALLERY_BUCKETS.includes(bucket)) {
    return {
      ok: false,
      error: "Supabase gallery photos must reside inside the gallery bucket (or legacy menu-images bucket).",
    };
  }

  if (
    !objectPath ||
    objectPath.includes("/") ||
    !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,120}$/.test(objectPath) ||
    !IMAGE_EXT_RE.test(objectPath)
  ) {
    return {
      ok: false,
      error: "Invalid Supabase storage object filename for gallery photo.",
    };
  }

  return {
    ok: true,
    imageUrl: `${allowedOrigin}${SUPABASE_PUBLIC_PREFIX}${bucket}/${objectPath}`,
    storageObjectPath: objectPath,
  };
}

function normalizeAltText(raw) {
  const alt = String(raw ?? "").trim().replace(/\s+/g, " ");
  if (alt.length < 3 || alt.length > 240) {
    return { ok: false, error: "Alternative text must be between 3 and 240 characters." };
  }
  return { ok: true, value: alt };
}

function normalizeCaption(raw) {
  if (raw === undefined || raw === null) return { ok: true, value: null };
  const trimmed = String(raw).trim().replace(/\s+/g, " ");
  if (!trimmed) return { ok: true, value: null };
  if (trimmed.length > 180) {
    return { ok: false, error: "Caption must be 180 characters or fewer." };
  }
  return { ok: true, value: trimmed };
}

function normalizeCategoryGroup(raw) {
  if (raw === undefined || raw === null || raw === "") {
    return { ok: true, value: "general" };
  }
  const group = String(raw).trim().toLowerCase();
  if (!GALLERY_CATEGORY_GROUPS.includes(group)) {
    return {
      ok: false,
      error: `Category group must be one of: ${GALLERY_CATEGORY_GROUPS.join(", ")}.`,
    };
  }
  return { ok: true, value: group };
}

function normalizeSortOrder(raw, fallback = 0) {
  if (raw === undefined || raw === null || raw === "") {
    return { ok: true, value: fallback };
  }
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0 || n > 10000) {
    return { ok: false, error: "Display order must be a whole number between 0 and 10000." };
  }
  return { ok: true, value: n };
}

export function validateCreateGalleryPayload(body = {}, opts = {}) {
  const urlRes = validateGalleryImageUrl(body.imageUrl, opts);
  if (!urlRes.ok) return urlRes;

  const altRes = normalizeAltText(body.altText);
  if (!altRes.ok) return altRes;

  const captionRes = normalizeCaption(body.caption);
  if (!captionRes.ok) return captionRes;

  const groupRes = normalizeCategoryGroup(body.categoryGroup);
  if (!groupRes.ok) return groupRes;

  const orderRes = normalizeSortOrder(body.sortOrder, 0);
  if (!orderRes.ok) return orderRes;

  const isActive = body.isActive === undefined ? true : Boolean(body.isActive);

  return {
    ok: true,
    value: {
      imageUrl: urlRes.imageUrl,
      storageObjectPath: urlRes.storageObjectPath,
      altText: altRes.value,
      caption: captionRes.value,
      categoryGroup: groupRes.value,
      sortOrder: orderRes.value,
      isActive,
    },
  };
}

export function validateUpdateGalleryPayload(body = {}, opts = {}) {
  const patch = {};

  if (body.imageUrl !== undefined) {
    const urlRes = validateGalleryImageUrl(body.imageUrl, opts);
    if (!urlRes.ok) return urlRes;
    patch.imageUrl = urlRes.imageUrl;
    patch.storageObjectPath = urlRes.storageObjectPath;
  }
  if (body.altText !== undefined) {
    const altRes = normalizeAltText(body.altText);
    if (!altRes.ok) return altRes;
    patch.altText = altRes.value;
  }
  if (body.caption !== undefined) {
    const captionRes = normalizeCaption(body.caption);
    if (!captionRes.ok) return captionRes;
    patch.caption = captionRes.value;
  }
  if (body.categoryGroup !== undefined) {
    const groupRes = normalizeCategoryGroup(body.categoryGroup);
    if (!groupRes.ok) return groupRes;
    patch.categoryGroup = groupRes.value;
  }
  if (body.sortOrder !== undefined) {
    const orderRes = normalizeSortOrder(body.sortOrder);
    if (!orderRes.ok) return orderRes;
    patch.sortOrder = orderRes.value;
  }
  if (body.isActive !== undefined) {
    if (typeof body.isActive !== "boolean") {
      return { ok: false, error: "isActive must be a boolean." };
    }
    patch.isActive = body.isActive;
  }

  if (Object.keys(patch).length === 0) {
    return { ok: false, error: "At least one updatable gallery field is required." };
  }

  return { ok: true, value: patch };
}

export function validateReorderGalleryPayload(body = {}) {
  if (!Array.isArray(body.orderedIds) || body.orderedIds.length === 0) {
    return { ok: false, error: "orderedIds must be a non-empty array of gallery IDs." };
  }
  const seen = new Set();
  const ids = [];
  for (const raw of body.orderedIds) {
    const id = String(raw ?? "").trim();
    if (!id || id.length > 80 || !/^[a-zA-Z0-9_-]+$/.test(id)) {
      return { ok: false, error: "orderedIds contains an invalid gallery ID." };
    }
    if (seen.has(id)) {
      return { ok: false, error: "orderedIds must not contain duplicate IDs." };
    }
    seen.add(id);
    ids.push(id);
  }
  if (ids.length > 200) {
    return { ok: false, error: "Cannot reorder more than 200 gallery images at once." };
  }
  return { ok: true, orderedIds: ids };
}

export function sanitizeGalleryImageForPublic(row) {
  if (!row || row.isActive === false || row.is_active === false) return null;
  const imageUrl = row.imageUrl ?? row.image_url;
  const altText = row.altText ?? row.alt_text;
  if (!imageUrl || !altText) return null;
  const updatedRaw = row.updatedAt ?? row.updated_at;
  return {
    id: row.id,
    imageUrl,
    altText,
    caption: row.caption ?? null,
    categoryGroup: row.categoryGroup ?? row.category_group ?? "general",
    sortOrder: Number(row.sortOrder ?? row.sort_order ?? 0),
    updatedAt:
      updatedRaw instanceof Date ? updatedRaw.toISOString() : updatedRaw || null,
  };
}

export function sanitizeGalleryImageForAdmin(row) {
  if (!row) return null;
  const createdRaw = row.createdAt ?? row.created_at;
  const updatedRaw = row.updatedAt ?? row.updated_at;
  return {
    id: row.id,
    imageUrl: row.imageUrl ?? row.image_url,
    storageObjectPath: row.storageObjectPath ?? row.storage_object_path ?? null,
    altText: row.altText ?? row.alt_text,
    caption: row.caption ?? null,
    categoryGroup: row.categoryGroup ?? row.category_group ?? "general",
    sortOrder: Number(row.sortOrder ?? row.sort_order ?? 0),
    isActive: Boolean(row.isActive ?? row.is_active),
    createdBy: row.createdBy ?? row.created_by ?? null,
    updatedBy: row.updatedBy ?? row.updated_by ?? null,
    createdAt:
      createdRaw instanceof Date ? createdRaw.toISOString() : createdRaw || null,
    updatedAt:
      updatedRaw instanceof Date ? updatedRaw.toISOString() : updatedRaw || null,
  };
}
