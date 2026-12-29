/**
 * Safe Supabase Storage object management for purpose-based MFC media buckets.
 *
 * Purpose-based public buckets (no `-images` suffix):
 *   - menu        (menu items & combos)
 *   - categories  (menu categories)
 *   - gallery     (food gallery photographs)
 *   - branches    (branch storefront/interior photos)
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
  "riders",
]);

export const ALL_ALLOWED_MEDIA_BUCKETS = MEDIA_BUCKETS;
export const MEDIA_PROXY_PREFIX = "/media/";
export const DEFAULT_API_PUBLIC_ORIGIN = "https://api.mfc.grkone.in";
export const MAX_MEDIA_PROXY_BYTES = 10 * 1024 * 1024;

/**
 * Resolves the explicitly configured Supabase HTTPS origin from `SUPABASE_URL`.
 * Returns `null` when absent or invalid so proxy/upload routes fail closed instead
 * of silently targeting a hardcoded project origin.
 */
export function resolveExplicitSupabaseOrigin(rawUrl = process.env.SUPABASE_URL) {
  const trimmed = String(rawUrl ?? "").trim().replace(/\/+$/, "");
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

function readNextWithIdleTimeout(reader, idleTimeoutMs, onTimeout) {
  if (!idleTimeoutMs || idleTimeoutMs <= 0) {
    return reader.read();
  }
  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      const err = new Error("Media upstream stream timed out.");
      err.code = "MEDIA_STREAM_TIMEOUT";
      onTimeout?.();
      reject(err);
    }, idleTimeoutMs);
    reader.read().then(
      (chunk) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(chunk);
      },
      (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function waitForDrainOrClose(res) {
  return new Promise((resolve) => {
    if (res.destroyed || res.writableEnded) {
      resolve(false);
      return;
    }
    const cleanup = () => {
      res.removeListener("drain", onDrain);
      res.removeListener("close", onClose);
      res.removeListener("error", onClose);
    };
    const onDrain = () => {
      cleanup();
      resolve(true);
    };
    const onClose = () => {
      cleanup();
      resolve(false);
    };
    res.once("drain", onDrain);
    res.once("close", onClose);
    res.once("error", onClose);
  });
}

/**
 * Streams a Web `ReadableStream` media body to a Node `ServerResponse` with:
 *   - strict cumulative byte ceiling (works even without `Content-Length`)
 *   - per-chunk idle timeout
 *   - backpressure handling (`drain`/`close`)
 *   - client-disconnect cancellation via `onAbort`
 */
export async function streamBoundedMediaResponse({
  upstreamBody,
  res,
  headers = {},
  maxBytes = MAX_MEDIA_PROXY_BYTES,
  idleTimeoutMs = 10_000,
  onAbort,
} = {}) {
  if (!upstreamBody || typeof upstreamBody.getReader !== "function") {
    return { ok: false, reason: "no-body", bytesRead: 0 };
  }

  const reader = upstreamBody.getReader();
  let bytesRead = 0;
  let headersWritten = Boolean(res.headersSent);

  try {
    while (true) {
      if (res.destroyed || res.writableEnded) {
        onAbort?.();
        await reader.cancel("Client disconnected").catch(() => {});
        return { ok: false, reason: "client-closed", bytesRead };
      }

      const { done, value } = await readNextWithIdleTimeout(reader, idleTimeoutMs, () => {
        onAbort?.();
        reader.cancel("Media upstream timeout").catch(() => {});
      });

      if (done) {
        if (!headersWritten && !res.destroyed && !res.writableEnded) {
          res.writeHead(200, headers);
          headersWritten = true;
        }
        if (!res.destroyed && !res.writableEnded) {
          res.end();
        }
        return { ok: true, bytesRead };
      }

      const chunk = value instanceof Uint8Array ? value : new Uint8Array(value);
      bytesRead += chunk.byteLength;
      if (bytesRead > maxBytes) {
        onAbort?.();
        await reader.cancel("Media response exceeded size limit").catch(() => {});
        if (headersWritten && !res.destroyed && !res.writableEnded) {
          res.destroy(new Error("Media response exceeded size limit."));
        }
        return { ok: false, reason: "limit-exceeded", bytesRead };
      }

      if (!headersWritten) {
        res.writeHead(200, headers);
        headersWritten = true;
      }

      if (res.destroyed || res.writableEnded) {
        onAbort?.();
        await reader.cancel("Client disconnected").catch(() => {});
        return { ok: false, reason: "client-closed", bytesRead };
      }

      const canContinue = res.write(chunk);
      if (!canContinue) {
        const drained = await waitForDrainOrClose(res);
        if (!drained) {
          onAbort?.();
          await reader.cancel("Client disconnected").catch(() => {});
          return { ok: false, reason: "client-closed", bytesRead };
        }
      }
    }
  } catch (err) {
    onAbort?.();
    await reader.cancel("Media stream error").catch(() => {});
    if (err?.code === "MEDIA_STREAM_TIMEOUT") {
      if (headersWritten && !res.destroyed && !res.writableEnded) {
        res.destroy(err);
      }
      return { ok: false, reason: "timeout", bytesRead };
    }
    if (headersWritten && !res.destroyed && !res.writableEnded) {
      res.destroy(err instanceof Error ? err : new Error(String(err)));
    }
    return {
      ok: false,
      reason: "stream-error",
      error: err instanceof Error ? err.message : String(err),
      bytesRead,
    };
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // ignore if already released/cancelled
    }
  }
}

const SUPABASE_PUBLIC_PREFIX = "/storage/v1/object/public/";
const IMAGE_EXT_RE = /\.(?:webp|png|jpe?g)$/i;
const OBJECT_NAME_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,120}$/;
const SAFE_VERSION_PARAM_RE = /^[a-zA-Z0-9_-]{1,24}$/;
const SAFE_HOST_RE = /^[a-zA-Z0-9.-]+(?::\d{1,5})?$/;

const PURPOSE_TO_BUCKET = Object.freeze({
  menu: "menu",
  category: "categories",
  categories: "categories",
  gallery: "gallery",
  branch: "branches",
  branches: "branches",
});

/**
 * Validates a bucket name and single-segment image object filename for /media/:bucket/:file.
 */
export function isValidMediaBucket(bucket, allowedBuckets = ALL_ALLOWED_MEDIA_BUCKETS) {
  return typeof bucket === "string" && allowedBuckets.includes(bucket);
}

export function isValidMediaObjectPath(objectPath) {
  return (
    typeof objectPath === "string" &&
    objectPath.length > 0 &&
    !objectPath.includes("/") &&
    !objectPath.includes("..") &&
    OBJECT_NAME_RE.test(objectPath) &&
    IMAGE_EXT_RE.test(objectPath)
  );
}

/**
 * Derives the public API origin used for client-facing /media/:bucket/:file URLs.
 * Priority: explicit API_PUBLIC_URL -> validated request host -> RENDER_EXTERNAL_URL -> default.
 */
export function resolvePublicApiOrigin(req) {
  const configured = String(process.env.API_PUBLIC_URL || "").trim().replace(/\/+$/, "");
  if (configured) {
    try {
      const parsed = new URL(configured);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        return parsed.origin;
      }
    } catch {
      // fall through
    }
  }

  const rawHost = String(req?.headers?.["x-forwarded-host"] || req?.headers?.host || "")
    .split(",")[0]
    .trim();
  if (rawHost && SAFE_HOST_RE.test(rawHost)) {
    const xfProto = String(req?.headers?.["x-forwarded-proto"] || "")
      .split(",")[0]
      .trim()
      .toLowerCase();
    const proto =
      xfProto === "https" || xfProto === "http"
        ? xfProto
        : /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(rawHost)
          ? "http"
          : "https";
    return `${proto}://${rawHost}`;
  }

  const renderUrl = String(process.env.RENDER_EXTERNAL_URL || "").trim().replace(/\/+$/, "");
  if (renderUrl) {
    try {
      const parsed = new URL(renderUrl);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        return parsed.origin;
      }
    } catch {
      // fall through
    }
  }

  return DEFAULT_API_PUBLIC_ORIGIN;
}

/**
 * Parses a safe cache-bust query string (`?v=<alnum>`) and returns `?v=...` or `""`.
 */
function extractSafeVersionQuery(search) {
  if (!search) return "";
  try {
    const params = new URLSearchParams(search);
    const keys = [...params.keys()];
    if (keys.length === 1 && keys[0] === "v") {
      const v = params.get("v") || "";
      if (SAFE_VERSION_PARAM_RE.test(v)) {
        return `?v=${v}`;
      }
    }
  } catch {
    // ignore invalid query strings
  }
  return "";
}

/**
 * Parses an allowlisted Supabase Storage public URL allowing an optional safe `?v=` version param.
 */
function parseSupabaseMediaUrl(
  rawUrl,
  { supabaseOrigin, allowedBuckets = ALL_ALLOWED_MEDIA_BUCKETS, allowVersionQuery = false } = {}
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

  if (parsed.protocol !== "https:" || parsed.hash) {
    return null;
  }
  if (parsed.search) {
    if (!allowVersionQuery || !extractSafeVersionQuery(parsed.search)) {
      return null;
    }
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
  if (!isValidMediaBucket(bucket, allowedBuckets) || !isValidMediaObjectPath(objectPath)) {
    return null;
  }

  return {
    bucket,
    objectPath,
    versionQuery: allowVersionQuery ? extractSafeVersionQuery(parsed.search) : "",
  };
}

/**
 * Parses an MFC proxy URL (`/media/:bucket/:file` or `<apiOrigin>/media/:bucket/:file`).
 */
export function parseMediaProxyTarget(
  rawUrl,
  { apiOrigin, allowedBuckets = ALL_ALLOWED_MEDIA_BUCKETS, allowVersionQuery = true } = {}
) {
  const value = String(rawUrl ?? "").trim();
  if (!value || /[\s\r\n\0\\]/.test(value) || value.includes("..")) {
    return null;
  }

  let pathname = "";
  let search = "";

  if (value.startsWith("/")) {
    if (value.startsWith("//")) return null;
    const qIdx = value.indexOf("?");
    if (value.includes("#")) return null;
    pathname = qIdx >= 0 ? value.slice(0, qIdx) : value;
    search = qIdx >= 0 ? value.slice(qIdx) : "";
  } else {
    let parsed;
    try {
      parsed = new URL(value);
    } catch {
      return null;
    }
    if ((parsed.protocol !== "https:" && parsed.protocol !== "http:") || parsed.hash) {
      return null;
    }
    const allowedOrigins = new Set([DEFAULT_API_PUBLIC_ORIGIN]);
    if (apiOrigin) {
      try {
        allowedOrigins.add(new URL(apiOrigin).origin);
      } catch {
        // ignore invalid origin
      }
    }
    const envOrigin = String(process.env.API_PUBLIC_URL || "").trim();
    if (envOrigin) {
      try {
        allowedOrigins.add(new URL(envOrigin).origin);
      } catch {
        // ignore invalid origin
      }
    }
    if (!allowedOrigins.has(parsed.origin)) {
      return null;
    }
    pathname = parsed.pathname;
    search = parsed.search;
  }

  if (search) {
    if (!allowVersionQuery || !extractSafeVersionQuery(search)) {
      return null;
    }
  }

  if (!pathname.startsWith(MEDIA_PROXY_PREFIX)) {
    return null;
  }

  const remainder = pathname.slice(MEDIA_PROXY_PREFIX.length);
  const slashIdx = remainder.indexOf("/");
  if (slashIdx <= 0) return null;

  const bucket = remainder.slice(0, slashIdx);
  const objectPath = remainder.slice(slashIdx + 1);
  if (!isValidMediaBucket(bucket, allowedBuckets) || !isValidMediaObjectPath(objectPath)) {
    return null;
  }

  return {
    bucket,
    objectPath,
    versionQuery: allowVersionQuery ? extractSafeVersionQuery(search) : "",
  };
}

/**
 * Rewrites a Supabase Storage public URL to the MFC API media proxy URL so
 * clients never receive raw *.supabase.co storage URLs.
 */
export function rewriteMediaUrlForClient(
  rawUrl,
  { apiOrigin = DEFAULT_API_PUBLIC_ORIGIN, supabaseOrigin } = {}
) {
  if (typeof rawUrl !== "string") return rawUrl;
  if (!rawUrl.includes(SUPABASE_PUBLIC_PREFIX)) return rawUrl;
  const parsed = parseSupabaseMediaUrl(rawUrl, {
    supabaseOrigin,
    allowVersionQuery: true,
  });
  if (!parsed) return rawUrl;
  const cleanOrigin = String(apiOrigin || DEFAULT_API_PUBLIC_ORIGIN).replace(/\/+$/, "");
  return `${cleanOrigin}${MEDIA_PROXY_PREFIX}${parsed.bucket}/${parsed.objectPath}${parsed.versionQuery}`;
}

/**
 * Recursively rewrites any Supabase Storage public URL strings inside an API
 * JSON response payload to MFC API proxy URLs.
 */
export function rewriteMediaUrlsDeep(value, options = {}) {
  if (typeof value === "string") {
    return value.includes(SUPABASE_PUBLIC_PREFIX)
      ? rewriteMediaUrlForClient(value, options)
      : value;
  }
  if (!value || typeof value !== "object") return value;
  if (value instanceof Date) return value;
  if (Array.isArray(value)) {
    let changed = false;
    const out = value.map((item) => {
      const next = rewriteMediaUrlsDeep(item, options);
      if (next !== item) changed = true;
      return next;
    });
    return changed ? out : value;
  }
  let changed = false;
  const out = {};
  for (const [k, v] of Object.entries(value)) {
    const next = rewriteMediaUrlsDeep(v, options);
    if (next !== v) changed = true;
    out[k] = next;
  }
  return changed ? out : value;
}

/**
 * Converts an incoming MFC proxy URL (`/media/:bucket/:file` or `<apiOrigin>/media/...`)
 * back to the canonical internal Supabase Storage URL for DB persistence and
 * reference-counted cleanup. Non-proxy URLs are returned trimmed as-is.
 */
export function canonicalizeMediaUrlForStorage(
  rawUrl,
  { apiOrigin, supabaseOrigin } = {}
) {
  const value = String(rawUrl ?? "").trim();
  if (!value) return value;
  const target = parseMediaProxyTarget(value, { apiOrigin, allowVersionQuery: true });
  if (!target) return value;
  const origin = (supabaseOrigin || getConfiguredSupabaseOrigin() || "").replace(/\/+$/, "");
  if (!origin) return value;
  return `${origin}${SUPABASE_PUBLIC_PREFIX}${target.bucket}/${target.objectPath}${target.versionQuery}`;
}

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
