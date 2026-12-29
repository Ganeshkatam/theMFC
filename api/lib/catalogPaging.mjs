/**
 * Optional offset/limit windowing and server-side filtering for Admin catalog endpoints.
 * When `limit` is omitted, callers keep receiving the full legacy response unchanged.
 */

export function parseCatalogWindow(searchParams) {
  const rawLimit = searchParams.get("limit");
  if (rawLimit === null || rawLimit.trim() === "") {
    return null;
  }
  const parsedLimit = Number(rawLimit);
  const limit = Number.isFinite(parsedLimit)
    ? Math.max(1, Math.min(100, Math.floor(parsedLimit)))
    : 20;
  const parsedOffset = Number(searchParams.get("offset") ?? "0");
  const offset = Number.isFinite(parsedOffset)
    ? Math.max(0, Math.floor(parsedOffset))
    : 0;
  return { limit, offset };
}

export function isBranchInfoLowStock(branchInfo) {
  if (!branchInfo || branchInfo.visible === false) return false;
  const threshold =
    typeof branchInfo.lowStockThreshold === "number"
      ? branchInfo.lowStockThreshold
      : 5;
  if (
    typeof branchInfo.stockQty === "number" &&
    branchInfo.stockQty > 0 &&
    branchInfo.stockQty <= threshold
  ) {
    return true;
  }
  if (Array.isArray(branchInfo.variants)) {
    return branchInfo.variants.some((v) => {
      const vt =
        typeof v.lowStockThreshold === "number" ? v.lowStockThreshold : 5;
      return typeof v.stockQty === "number" && v.stockQty > 0 && v.stockQty <= vt;
    });
  }
  return false;
}

export function computeAdminCatalogSummary(items, branchId = "all") {
  let total = 0;
  let sold = 0;
  let notSold = 0;
  let available = 0;
  let lowStock = 0;

  for (const item of items) {
    total += 1;
    if (branchId && branchId !== "all") {
      const bInfo = Array.isArray(item.branches)
        ? item.branches.find((b) => b.branchId === branchId) ?? null
        : null;
      if (bInfo) {
        if (!bInfo.visible) {
          notSold += 1;
          continue;
        }
        sold += 1;
        if (bInfo.available) available += 1;
        if (isBranchInfoLowStock(bInfo)) lowStock += 1;
        continue;
      }
    }
    sold += 1;
    if (item.available) available += 1;
    if (
      Array.isArray(item.branches) &&
      item.branches.some((b) => isBranchInfoLowStock(b))
    ) {
      lowStock += 1;
    }
  }

  return {
    total,
    sold,
    notSold,
    available,
    unavailable: Math.max(0, sold - available),
    lowStock,
  };
}

export function filterAdminCatalogItems(items, searchParams) {
  const branchId = (searchParams.get("branchId") || "all").trim() || "all";
  const q = (searchParams.get("q") || "").trim().toLowerCase();
  const category = (searchParams.get("category") || "all").trim() || "all";
  const diet = (searchParams.get("diet") || "all").trim() || "all";
  const floor = (searchParams.get("floor") || "all").trim() || "all";
  const availability =
    (searchParams.get("availability") || "all").trim() || "all";

  return items.filter((item) => {
    const bInfo =
      branchId !== "all" && Array.isArray(item.branches)
        ? item.branches.find((b) => b.branchId === branchId) ?? null
        : null;

    if (branchId !== "all" && bInfo) {
      if (availability === "not_sold") {
        if (bInfo.visible) return false;
      } else if (availability === "low_stock") {
        if (!isBranchInfoLowStock(bInfo)) return false;
      } else if (availability === "available") {
        if (!bInfo.visible || !bInfo.available) return false;
      } else if (availability === "sold_out") {
        if (!bInfo.visible || bInfo.available) return false;
      } else if (!bInfo.visible) {
        return false;
      }
    } else {
      if (availability === "available" && !item.available) return false;
      if (availability === "sold_out" && item.available) return false;
      if (availability === "not_sold") {
        if (
          !Array.isArray(item.branches) ||
          !item.branches.some((b) => !b.visible)
        ) {
          return false;
        }
      }
      if (availability === "low_stock") {
        if (
          !Array.isArray(item.branches) ||
          !item.branches.some((b) => isBranchInfoLowStock(b))
        ) {
          return false;
        }
      }
    }

    if (category !== "all" && item.category !== category) return false;
    if (diet !== "all" && item.dietary !== diet) return false;
    if (floor !== "all" && item.floor !== floor) return false;
    if (!q) return true;
    return (
      String(item.name || "").toLowerCase().includes(q) ||
      String(item.category || "").toLowerCase().includes(q) ||
      String(item.description || "").toLowerCase().includes(q)
    );
  });
}

export function computeBranchCatalogueSummary(items) {
  let overrides = 0;
  let global = 0;
  let unavailable = 0;
  let restricted = 0;

  for (const it of items) {
    if (it.priceSource === "branch-item-override") overrides += 1;
    else global += 1;
    if (!it.globalAvailable || !it.visible) restricted += 1;
    else if (!it.available) unavailable += 1;
  }

  return {
    total: items.length,
    overrides,
    global,
    unavailable,
    restricted,
  };
}

export function filterBranchCatalogueItems(items, searchParams) {
  const q = (searchParams.get("q") || "").trim().toLowerCase();
  const category = (searchParams.get("category") || "all").trim() || "all";
  const status = (searchParams.get("status") || "all").trim() || "all";

  return items.filter((it) => {
    if (category !== "all" && it.category !== category) return false;
    if (status === "override" && it.priceSource !== "branch-item-override") {
      return false;
    }
    if (status === "global" && it.priceSource === "branch-item-override") {
      return false;
    }
    if (status === "unavailable" && it.available) return false;
    if (!q) return true;
    return (
      String(it.name || "").toLowerCase().includes(q) ||
      String(it.category || "").toLowerCase().includes(q) ||
      String(it.category || "").replace(/[-_]/g, " ").toLowerCase().includes(q)
    );
  });
}

export function sliceCatalogWindow(items, win) {
  const total = items.length;
  const sliced = items.slice(win.offset, win.offset + win.limit);
  const nextOffset = win.offset + sliced.length;
  return {
    items: sliced,
    pagination: {
      total,
      offset: win.offset,
      limit: win.limit,
      hasMore: nextOffset < total,
      nextOffset,
    },
  };
}
