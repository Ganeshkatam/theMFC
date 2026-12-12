import type { StoreData } from "./types";

export function getApiBase(): string {
  const raw =
    process.env.MFC_API_URL?.trim() ||
    process.env.NEXT_PUBLIC_MFC_API_URL?.trim() ||
    "http://localhost:4000";
  return raw.replace(/\/+$/, "");
}

export async function readStore(): Promise<StoreData> {
  const base = getApiBase();
  const res = await fetch(`${base}/store`, { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`MFC API (${base}/store) returned HTTP ${res.status}`);
  }
  return (await res.json()) as StoreData;
}
