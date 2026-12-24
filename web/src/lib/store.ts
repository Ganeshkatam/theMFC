import { cache } from "react";
import { apiFetch } from "@/lib/api/client";
import { StoreDataSchema } from "@/lib/api/schemas";
import { filterV1StoreData } from "@/lib/v1Scope";
import type { StoreData } from "./types";

export { getApiBase } from "@/lib/env";

export type StoreFetchResult =
  | { ok: true; data: StoreData }
  | { ok: false; reason: "not-configured" | "unreachable" };

export const readStoreSafe = cache(
  async (branchId?: string): Promise<StoreFetchResult> => {
    const query = branchId
      ? `?branchId=${encodeURIComponent(branchId.trim())}`
      : "";
    const result = await apiFetch(`/store${query}`, StoreDataSchema, {
      cache: "no-store",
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
    return { ok: true, data: filterV1StoreData(result.data) };
  }
);

export async function readStore(branchId?: string): Promise<StoreData> {
  const result = await readStoreSafe(branchId);
  if (!result.ok) {
    throw new Error(
      result.reason === "not-configured"
        ? "MFC_API_URL is not configured."
        : "Could not reach the MFC API server."
    );
  }
  return result.data;
}
