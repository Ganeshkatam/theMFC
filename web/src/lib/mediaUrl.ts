/**
 * Central frontend media URL sanitizer for MFC customer web.
 *
 * Ensures raw storage origins (*.supabase.co) and backend API origins are never
 * exposed in HTML, RSC payloads, <img src>, <Image src>, or client state.
 * Zero runtime relative imports so Node `--experimental-strip-types` tests work directly.
 */

const ALLOWED_BUCKETS = new Set(["menu", "categories", "gallery", "branches"]);
const OBJECT_NAME_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,120}\.(?:webp|png|jpe?g)$/i;
const SAFE_VERSION_RE = /^[a-zA-Z0-9_-]{1,24}$/;
const SUPABASE_PUBLIC_PREFIX = "/storage/v1/object/public/";
const MEDIA_PROXY_PREFIX = "/media/";
const SAFE_LOCAL_IMAGE_RE = /^\/images\/[a-zA-Z0-9/_-]+\.(?:webp|png|jpe?g)$/i;

function extractVersionQuery(search: string): string {
  if (!search) return "";
  try {
    const params = new URLSearchParams(search);
    const keys = [...params.keys()];
    if (keys.length === 1 && keys[0] === "v") {
      const v = params.get("v") || "";
      if (SAFE_VERSION_RE.test(v)) return `?v=${v}`;
    }
  } catch {
    // ignore malformed query strings
  }
  return "";
}

function parseMediaRemainder(remainder: string): { bucket: string; file: string } | null {
  const slashIdx = remainder.indexOf("/");
  if (slashIdx <= 0) return null;
  const bucket = remainder.slice(0, slashIdx);
  const file = remainder.slice(slashIdx + 1);
  if (
    !ALLOWED_BUCKETS.has(bucket) ||
    !file ||
    file.includes("/") ||
    file.includes("..") ||
    !OBJECT_NAME_RE.test(file)
  ) {
    return null;
  }
  return { bucket, file };
}

/**
 * Rewrites allowlisted Supabase Storage URLs or backend API `/media/...` URLs
 * to same-origin `/media/:bucket/:file` paths. Blocks unexpected Supabase URLs.
 */
export function toFrontendMediaUrl(rawUrl: string | null | undefined): string {
  if (typeof rawUrl !== "string") return "";
  const value = rawUrl.trim();
  if (!value || /[\s\r\n\0\\]/.test(value) || value.includes("..")) return "";

  if (value.startsWith("/")) {
    if (value.startsWith("//")) return "";
    if (value.startsWith(MEDIA_PROXY_PREFIX)) {
      const qIdx = value.indexOf("?");
      const pathPart = qIdx >= 0 ? value.slice(0, qIdx) : value;
      const searchPart = qIdx >= 0 ? value.slice(qIdx) : "";
      const parsed = parseMediaRemainder(pathPart.slice(MEDIA_PROXY_PREFIX.length));
      if (!parsed) return "";
      const versionQuery = searchPart ? extractVersionQuery(searchPart) : "";
      if (searchPart && !versionQuery) return "";
      return `${MEDIA_PROXY_PREFIX}${parsed.bucket}/${parsed.file}${versionQuery}`;
    }
    return SAFE_LOCAL_IMAGE_RE.test(value) ? value : value;
  }

  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return "";
  }

  const host = parsed.hostname.toLowerCase();
  const isSupabaseHost = host.endsWith(".supabase.co") || host.endsWith(".supabase.com");

  // Never expose any *.supabase.co / *.supabase.com URL to the browser
  if (isSupabaseHost) {
    if (!parsed.pathname.startsWith(SUPABASE_PUBLIC_PREFIX)) return "";
    const target = parseMediaRemainder(parsed.pathname.slice(SUPABASE_PUBLIC_PREFIX.length));
    if (!target) return "";
    const versionQuery = parsed.search ? extractVersionQuery(parsed.search) : "";
    if (parsed.search && !versionQuery) return "";
    return `${MEDIA_PROXY_PREFIX}${target.bucket}/${target.file}${versionQuery}`;
  }

  // Convert backend API /media/:bucket/:file URLs to same-origin relative /media/:bucket/:file
  if (parsed.pathname.startsWith(MEDIA_PROXY_PREFIX)) {
    const target = parseMediaRemainder(parsed.pathname.slice(MEDIA_PROXY_PREFIX.length));
    if (target) {
      const versionQuery = parsed.search ? extractVersionQuery(parsed.search) : "";
      if (!parsed.search || versionQuery) {
        return `${MEDIA_PROXY_PREFIX}${target.bucket}/${target.file}${versionQuery}`;
      }
    }
  }

  return value;
}

function shouldInspectMediaString(value: string): boolean {
  return (
    value.includes(SUPABASE_PUBLIC_PREFIX) ||
    value.includes(".supabase.co") ||
    value.includes(".supabase.com") ||
    value.includes(MEDIA_PROXY_PREFIX)
  );
}

/**
 * Recursively converts any storage or backend media URL strings inside JSON
 * payloads to same-origin `/media/:bucket/:file` paths.
 */
export function sanitizeMediaUrlsDeep<T>(value: T): T {
  if (typeof value === "string") {
    return (shouldInspectMediaString(value) ? toFrontendMediaUrl(value) : value) as T;
  }
  if (!value || typeof value !== "object") return value;
  if (value instanceof Date) return value;
  if (Array.isArray(value)) {
    let changed = false;
    const out = value.map((item) => {
      const next = sanitizeMediaUrlsDeep(item);
      if (next !== item) changed = true;
      return next;
    });
    return (changed ? out : value) as T;
  }
  let changed = false;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    const next = sanitizeMediaUrlsDeep(v);
    if (next !== v) changed = true;
    out[k] = next;
  }
  return (changed ? out : value) as T;
}
