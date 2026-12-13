import { readStore } from "@/lib/store";
import type { Branch } from "@/lib/types";

export async function getBranches(): Promise<Branch[]> {
  const store = await readStore();
  return store.branches;
}

export async function getBranchBySlug(slug: string): Promise<Branch | null> {
  const store = await readStore();
  return store.branches.find((b) => b.slug === slug || b.id === slug) ?? null;
}
