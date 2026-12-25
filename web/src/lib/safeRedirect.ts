/**
 * Strict open-redirect-safe return path helpers for customer auth flows
 * (login, register, email verification, QR dine-in checkout).
 */
export function sanitizeNextPath(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 512) return null;
  // Must start with a single "/" (reject protocol-relative "//", backslashes, control chars)
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return null;
  if (/[\\\r\n\t\0]/.test(trimmed)) return null;
  // Ensure it stays strictly on the same origin when parsed
  try {
    const base = "https://mfc.local";
    const parsed = new URL(trimmed, base);
    if (parsed.origin !== base) return null;
    if (!parsed.pathname.startsWith("/") || parsed.pathname.startsWith("//")) return null;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return null;
  }
}

export type AuthRoutePath =
  | "/login"
  | "/register"
  | "/verify-email"
  | "/reset-password";

export function buildAuthHref(
  route: AuthRoutePath,
  nextPath?: string | null,
  options?: { reason?: "session-expired" }
): string {
  const params = new URLSearchParams();
  const safe = sanitizeNextPath(nextPath);
  if (safe) params.set("next", safe);
  if (route === "/login" && options?.reason === "session-expired") {
    params.set("reason", "session-expired");
  }
  const qs = params.toString();
  return qs ? `${route}?${qs}` : route;
}

export function buildQrCheckoutHref(branchId: string, tableCode: string): string {
  const b = branchId.trim();
  const t = tableCode.trim();
  return `/checkout?branch=${encodeURIComponent(b)}&table=${encodeURIComponent(t)}`;
}
