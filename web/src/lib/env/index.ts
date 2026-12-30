export function getApiBase(): string | null {
  const raw =
    process.env.MFC_API_URL?.trim() ||
    process.env.NEXT_PUBLIC_MFC_API_URL?.trim();
  if (!raw) return null;
  return raw.replace(/\/+$/, "");
}

export function getPublicApiBase(): string {
  const raw = process.env.NEXT_PUBLIC_MFC_API_URL?.trim();
  if (raw) return raw.replace(/\/+$/, "");
  if (process.env.NODE_ENV !== "production") {
    return "http://localhost:4000";
  }
  return "";
}

export const SITE_CONFIG = {
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://manikantafoodcourt.in",
  brandName: process.env.NEXT_PUBLIC_BRAND_NAME?.trim() || "Manikanta Food Court",
};
