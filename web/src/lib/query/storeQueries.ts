import { getPublicApiBase } from "@/lib/env";

export const queryKeys = {
  store: ["store"] as const,
  storeVersion: ["store", "version"] as const,
  branches: ["branches"] as const,
  menu: (filters?: {
    category?: string;
    dietary?: string;
    availableOnly?: boolean;
  }) => ["menu", filters ?? {}] as const,
};

export async function fetchStoreVersion(): Promise<{ updatedAt: string }> {
  const apiBase = getPublicApiBase();
  if (!apiBase) {
    throw new Error("API base URL is not configured");
  }
  const res = await fetch(`${apiBase}/store/version`, {
    cache: "no-store",
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) {
    throw new Error(`Store version check failed (${res.status})`);
  }
  return (await res.json()) as { updatedAt: string };
}
