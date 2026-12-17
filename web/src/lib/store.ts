import { cache } from "react";
import { apiFetch } from "@/lib/api/client";
import { StoreDataSchema } from "@/lib/api/schemas";
import type { StoreData } from "./types";

export { getApiBase } from "@/lib/env";

export type StoreFetchResult =
  | { ok: true; data: StoreData }
  | { ok: false; reason: "not-configured" | "unreachable" };

export const readStoreSafe = cache(async (): Promise<StoreFetchResult> => {
  const result = await apiFetch("/store", StoreDataSchema, {
    next: { revalidate: 60 },
  });
  if (!result.ok) {
    return {
      ok: false,
      reason:
        result.error.code === "API_NOT_CONFIGURED"
          ? "not-configured"
          : "unreachable",
    };
  }
  return { ok: true, data: result.data };
});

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
