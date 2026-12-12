import type { StoreData } from "./types";

export function getApiBase(): string | null {
  const raw =
    process.env.MFC_API_URL?.trim() ||
    process.env.NEXT_PUBLIC_MFC_API_URL?.trim();
  if (!raw) return null;
  return raw.replace(/\/+$/, "");
}

export type StoreFetchResult =
  | { ok: true; data: StoreData }
  | { ok: false; reason: "not-configured" | "unreachable" };

export async function readStoreSafe(): Promise<StoreFetchResult> {
  const base = getApiBase();
  if (!base) {
    return { ok: false, reason: "not-configured" };
  }

  try {
    const res = await fetch(`${base}/store`, { cache: "no-store" });
    if (!res.ok) {
      return { ok: false, reason: "unreachable" };
    }
    const data = (await res.json()) as StoreData;
    return { ok: true, data };
  } catch {
    return { ok: false, reason: "unreachable" };
  }
}

export async function readStore(): Promise<StoreData> {
  const result = await readStoreSafe();
  if (!result.ok) {
    throw new Error(
      result.reason === "not-configured"
        ? "MFC_API_URL is not configured."
        : "Could not reach the MFC API server."
    );
  }
  return result.data;
}
