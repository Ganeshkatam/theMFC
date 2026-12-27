import type { Branch } from "./api.ts";

export function resolveTargetBranchIds(
  selectedBranchId: string | null,
  branches: Pick<Branch, "id">[],
  allowedBranchIds: string[] | null
): string[] {
  if (selectedBranchId) return [selectedBranchId];
  if (allowedBranchIds === null) {
    return branches.map((b) => b.id);
  }
  const allowed = new Set(allowedBranchIds);
  return branches.filter((b) => allowed.has(b.id)).map((b) => b.id);
}

export function getBranchLabel(
  branches: Pick<Branch, "id" | "name" | "shortName">[],
  branchId: string
): string {
  const match = branches.find((b) => b.id === branchId);
  return match?.shortName || match?.name || branchId;
}

export function formatBranchScopeSubtitle(
  branches: Pick<Branch, "id" | "name" | "shortName">[],
  targetBranchIds: string[]
): string {
  if (targetBranchIds.length === 0) return "Select a branch in the header";
  if (targetBranchIds.length === 1) {
    return `Branch: ${getBranchLabel(branches, targetBranchIds[0])}`;
  }
  const names = targetBranchIds.map((id) => getBranchLabel(branches, id));
  return `All branches (${names.join(" · ")})`;
}

export interface MergedBranchResults<T> {
  items: T[];
  failedBranchIds: string[];
  firstError: string;
}

export function mergeBranchResults<T>(
  branchIds: string[],
  settled: PromiseSettledResult<T[]>[],
  fallbackMessage: string
): MergedBranchResults<T> {
  const items: T[] = [];
  const failedBranchIds: string[] = [];
  let firstError = "";

  settled.forEach((result, index) => {
    const bId = branchIds[index];
    if (result.status === "fulfilled") {
      items.push(...result.value);
    } else {
      failedBranchIds.push(bId);
      if (!firstError) {
        firstError =
          result.reason instanceof Error ? result.reason.message : fallbackMessage;
      }
    }
  });

  return { items, failedBranchIds, firstError };
}
