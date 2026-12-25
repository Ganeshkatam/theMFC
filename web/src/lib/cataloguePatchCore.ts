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
