export interface StoreVersionPayload {
  updatedAt: string;
  versions?: {
    brand?: string;
    branches?: string;
    offers?: string;
    menu?: string;
    overrides?: string;
  };
  changedItemIds?: string[];
}

export type SyncAction =
  | { type: "noop" }
  | { type: "structural_refresh"; invalidateStore: boolean; invalidateBranches: boolean }
  | { type: "patch_items"; itemIds: string[] }
  | { type: "menu_refresh" };

const MAX_TARGETED_PATCH_IDS = 20;

export function classifyStoreVersionChange(
  prev: StoreVersionPayload | null,
  next: StoreVersionPayload
): SyncAction {
  if (!next?.updatedAt) return { type: "noop" };
  if (!prev?.updatedAt || prev.updatedAt === next.updatedAt) {
    return { type: "noop" };
  }

  const pv = prev.versions;
  const nv = next.versions;

  // Backward compatibility if server did not return entity-level versions
  if (!pv || !nv) {
    return {
      type: "structural_refresh",
      invalidateStore: true,
      invalidateBranches: true,
    };
  }

  const brandChanged = pv.brand !== nv.brand;
  const branchesChanged = pv.branches !== nv.branches;
  const offersChanged = pv.offers !== nv.offers;
  const menuChanged = pv.menu !== nv.menu;
  const overridesChanged = pv.overrides !== nv.overrides;

  if (brandChanged || branchesChanged || offersChanged) {
    return {
      type: "structural_refresh",
      invalidateStore: brandChanged || offersChanged || menuChanged || overridesChanged,
      invalidateBranches: branchesChanged,
    };
  }

  if (menuChanged || overridesChanged) {
    const ids = Array.isArray(next.changedItemIds)
      ? [...new Set(next.changedItemIds.map((id) => String(id || "").trim()).filter(Boolean))]
      : [];
    if (ids.length > 0 && ids.length <= MAX_TARGETED_PATCH_IDS) {
      return { type: "patch_items", itemIds: ids };
    }
    return { type: "menu_refresh" };
  }

  return { type: "noop" };
}

export function applyCatalogueItemPatches<T extends { id: string }>(
  items: T[],
  patchedById: Record<string, T>,
  removedIds: Record<string, true>
): T[] {
  const hasPatches = Object.keys(patchedById).length > 0;
  const hasRemovals = Object.keys(removedIds).length > 0;
  if (!hasPatches && !hasRemovals) return items;

  let changed = false;
  const next: T[] = [];
  const seen = new Set<string>();

  for (const item of items) {
    seen.add(item.id);
    if (removedIds[item.id]) {
      changed = true;
      continue;
    }
    const patch = patchedById[item.id];
    if (patch) {
      changed = true;
      next.push(patch);
    } else {
      next.push(item);
    }
  }

  // Note: newly created items are appended only when not already present
  for (const [id, patch] of Object.entries(patchedById)) {
    if (!seen.has(id) && !removedIds[id]) {
      changed = true;
      next.push(patch);
    }
  }

  return changed ? next : items;
}

export interface PollerCursorState {
  lastSnapshot: StoreVersionPayload | null;
  lastItemVersion: string | null;
}

function extractFractionalDigits(iso: string): string {
  const match = iso.match(/\.(\d+)(?:Z|[+-]\d{2}:?\d{2})$/i);
  return match?.[1] || "";
}

export function maxIsoVersion(a?: string | null, b?: string | null): string | null {
  const am = a ? Date.parse(a) : NaN;
  const bm = b ? Date.parse(b) : NaN;
  if (Number.isFinite(am) && Number.isFinite(bm)) {
    if (bm !== am) return bm > am ? b! : a!;
    const rawA = extractFractionalDigits(a!);
    const rawB = extractFractionalDigits(b!);
    const width = Math.max(rawA.length, rawB.length, 6);
    const fracA = rawA.padEnd(width, "0");
    const fracB = rawB.padEnd(width, "0");
    return fracB >= fracA ? b! : a!;
  }
  if (Number.isFinite(bm)) return b!;
  if (Number.isFinite(am)) return a!;
  return null;
}

export async function processStoreSyncUpdate<T extends { id: string }>(
  cursor: PollerCursorState,
  data: StoreVersionPayload,
  deps: {
    fetchItemsByIds: (ids: string[]) => Promise<{ items: T[]; removedIds: string[] }>;
    applyPatch: (items: T[], removedIds: string[]) => void;
    setCachedItem: (item: T) => void;
    removeCachedItem: (id: string) => void;
    invalidateMenuQueries: () => void;
    invalidateStoreQueries: () => void;
    invalidateBranchQueries: () => void;
    clearPatches: () => void;
    refreshRoute: () => void;
    isCancelled?: () => boolean;
  }
): Promise<{ action: SyncAction; rolledBack: boolean }> {
  const previousSnapshot = cursor.lastSnapshot;
  const previousItemVersion = cursor.lastItemVersion;
  const action = classifyStoreVersionChange(previousSnapshot, data);

  cursor.lastSnapshot = data;
  const latestItemVersion = maxIsoVersion(data.versions?.menu, data.versions?.overrides);
  if (latestItemVersion) {
    cursor.lastItemVersion = latestItemVersion;
  }

  if (action.type === "noop") {
    return { action, rolledBack: false };
  }

  if (action.type === "patch_items") {
    try {
      const res = await deps.fetchItemsByIds(action.itemIds);
      if (deps.isCancelled?.() || cursor.lastSnapshot !== data) {
        return { action, rolledBack: false };
      }
      deps.applyPatch(res.items || [], res.removedIds || []);
      for (const item of res.items || []) {
        deps.setCachedItem(item);
      }
      for (const removedId of res.removedIds || []) {
        deps.removeCachedItem(removedId);
      }
      return { action, rolledBack: false };
    } catch {
      if (!deps.isCancelled?.() && cursor.lastSnapshot === data) {
        cursor.lastSnapshot = previousSnapshot;
        cursor.lastItemVersion = previousItemVersion;
        return { action, rolledBack: true };
      }
      return { action, rolledBack: false };
    }
  }

  if (action.type === "menu_refresh") {
    deps.invalidateMenuQueries();
    deps.clearPatches();
    deps.refreshRoute();
    return { action, rolledBack: false };
  }

  if (action.invalidateStore) {
    deps.invalidateStoreQueries();
  }
  if (action.invalidateBranches) {
    deps.invalidateBranchQueries();
  }
  deps.clearPatches();
  deps.refreshRoute();
  return { action, rolledBack: false };
}
