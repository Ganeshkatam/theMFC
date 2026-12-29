import type { Branch, OrderRecord } from "../../lib/api.ts";

function pickAuthorizedBranchIds(
  branches: Pick<Branch, "id">[],
  allowedBranchIds: string[]
): string[] {
  const allowed = new Set(allowedBranchIds);
  return branches.filter((b) => allowed.has(b.id)).map((b) => b.id);
}

function mergeSettledBranchItems<T>(
  branchIds: string[],
  settled: PromiseSettledResult<T[]>[],
  fallbackMessage: string
): { items: T[]; failedBranchIds: string[]; firstError: string } {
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

export interface OrderTargetScope {
  mode: "global" | "scoped" | "empty";
  branchIds: string[];
  unauthorized: boolean;
}

export interface LoadScopedOrdersResult {
  orders: OrderRecord[];
  failedBranchIds: string[];
  firstError: string;
  partial: boolean;
  unauthorized: boolean;
  aborted: boolean;
}

/**
 * Determine which `/admin/orders` requests should be issued strictly from
 * server-returned role and active branch memberships.
 * Client-supplied `selectedBranchId` is validated against `allowedBranchIds`
 * and never grants access outside explicit membership.
 */
export function resolveOrderTargetBranches({
  isOwner,
  selectedBranchId,
  branches,
  allowedBranchIds,
}: {
  isOwner: boolean;
  selectedBranchId: string | null;
  branches: Pick<Branch, "id">[];
  allowedBranchIds: string[] | null;
}): OrderTargetScope {
  if (isOwner) {
    if (selectedBranchId) {
      return { mode: "scoped", branchIds: [selectedBranchId], unauthorized: false };
    }
    return { mode: "global", branchIds: [], unauthorized: false };
  }

  const allowedSet = new Set(allowedBranchIds || []);
  if (allowedSet.size === 0) {
    return { mode: "empty", branchIds: [], unauthorized: true };
  }

  if (selectedBranchId) {
    if (!allowedSet.has(selectedBranchId)) {
      return { mode: "empty", branchIds: [], unauthorized: true };
    }
    return { mode: "scoped", branchIds: [selectedBranchId], unauthorized: false };
  }

  const authorizedIds = pickAuthorizedBranchIds(branches, [...allowedSet]);
  if (authorizedIds.length === 0) {
    return { mode: "empty", branchIds: [], unauthorized: true };
  }
  return { mode: "scoped", branchIds: authorizedIds, unauthorized: false };
}

/**
 * Deduplicate orders by `id` (keeping the newest `updatedAt` snapshot) and sort
 * deterministically by `createdAt DESC`, tie-breaking by `id DESC`.
 */
export function dedupeAndSortOrders(orders: OrderRecord[]): OrderRecord[] {
  const byId = new Map<string, OrderRecord>();
  for (const order of orders) {
    const existing = byId.get(order.id);
    if (!existing) {
      byId.set(order.id, order);
      continue;
    }
    const existingTs = Date.parse(existing.updatedAt || existing.createdAt || "") || 0;
    const nextTs = Date.parse(order.updatedAt || order.createdAt || "") || 0;
    if (nextTs >= existingTs) {
      byId.set(order.id, order);
    }
  }
  return [...byId.values()].sort((a, b) => {
    const diff =
      (Date.parse(b.createdAt || "") || 0) - (Date.parse(a.createdAt || "") || 0);
    if (diff !== 0) return diff;
    return b.id.localeCompare(a.id);
  });
}

function isAbortError(err: unknown): boolean {
  return Boolean(
    err &&
      typeof err === "object" &&
      ("name" in err && (err as { name?: string }).name === "AbortError")
  );
}

/**
 * Load orders strictly for the resolved authorized target scope.
 * Issues one explicit `?branchId=...` call per branch when scoped, merges
 * deterministically with deduplication, surfaces partial failures explicitly,
 * and respects AbortSignal cancellation.
 */
export async function loadScopedOrders({
  target,
  fetcher,
  signal,
}: {
  target: OrderTargetScope;
  fetcher: (url: string, init?: { signal?: AbortSignal }) => Promise<{ orders: OrderRecord[] }>;
  signal?: AbortSignal;
}): Promise<LoadScopedOrdersResult> {
  if (signal?.aborted) {
    return {
      orders: [],
      failedBranchIds: [],
      firstError: "",
      partial: false,
      unauthorized: false,
      aborted: true,
    };
  }

  if (target.mode === "empty") {
    return {
      orders: [],
      failedBranchIds: [],
      firstError: target.unauthorized ? "No authorized branch access for orders." : "",
      partial: false,
      unauthorized: target.unauthorized,
      aborted: false,
    };
  }

  if (target.mode === "global") {
    try {
      const res = await fetcher("/admin/orders", { signal });
      if (signal?.aborted) {
        return {
          orders: [],
          failedBranchIds: [],
          firstError: "",
          partial: false,
          unauthorized: false,
          aborted: true,
        };
      }
      return {
        orders: dedupeAndSortOrders(res.orders || []),
        failedBranchIds: [],
        firstError: "",
        partial: false,
        unauthorized: false,
        aborted: false,
      };
    } catch (err) {
      if (signal?.aborted || isAbortError(err)) {
        return {
          orders: [],
          failedBranchIds: [],
          firstError: "",
          partial: false,
          unauthorized: false,
          aborted: true,
        };
      }
      return {
        orders: [],
        failedBranchIds: ["all"],
        firstError: err instanceof Error ? err.message : "Failed to load orders.",
        partial: false,
        unauthorized: false,
        aborted: false,
      };
    }
  }

  const settled = await Promise.allSettled(
    target.branchIds.map(async (bId) => {
      const res = await fetcher(
        `/admin/orders?branchId=${encodeURIComponent(bId)}`,
        { signal }
      );
      return (res.orders || []).map((o) => ({ ...o, branchId: o.branchId || bId }));
    })
  );

  if (signal?.aborted) {
    return {
      orders: [],
      failedBranchIds: [],
      firstError: "",
      partial: false,
      unauthorized: false,
      aborted: true,
    };
  }

  const merged = mergeSettledBranchItems(
    target.branchIds,
    settled,
    "Failed to load orders."
  );

  const partial =
    merged.failedBranchIds.length > 0 &&
    merged.failedBranchIds.length < target.branchIds.length;

  return {
    orders: dedupeAndSortOrders(merged.items),
    failedBranchIds: merged.failedBranchIds,
    firstError: merged.firstError,
    partial,
    unauthorized: false,
    aborted: false,
  };
}
