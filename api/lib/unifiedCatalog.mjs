import { V1_PARTICIPATING_BRANCH_IDS, filterV1ParticipatingBranches } from "./v1BranchScope.mjs";
import { haversineDistanceKm } from "./fulfillmentRouter.mjs";

/**
 * Explicit MFC V1 Branch Selection & Routing Policy (AUD-005):
 *  1. Eligible scope: active V1 participating branches ONLY (`thagarapuvalasa`, `sangivalasa`).
 *     Non-participating branches are never eligible for catalogue, quote, or allocation.
 *  2. Deterministic order:
 *     - Unified catalogue display: canonical `V1_PARTICIPATING_BRANCH_IDS` order
 *       (thagarapuvalasa -> sangivalasa), picking the first visible+available branch.
 *     - Quote & checkout allocation (`rankParticipatingBranches`):
 *       (a) Preferred serviceable branch returned by `resolveFulfillment`
 *       (b) Closest branch by Haversine distance when exact customer coords are present
 *       (c) Canonical `V1_PARTICIPATING_BRANCH_IDS` index, then lexicographical ID tie-breaker
 *  3. Pricing & availability:
 *     - Evaluate branch override visibility, availability, and effective rate atomically
 *       per line via `resolveEffectiveLinePrice`.
 *     - Checkout `/orders/quote` and `/orders` are authoritative and always persist the
 *       allocated `branch_id`, `unit_rate`, `pack_multiplier`, and `price_source`.
 *  4. Unavailability:
 *     - If an item is unavailable in the preferred branch, fall back to the next eligible
 *       participating branch. If unavailable in all participating branches, reject explicitly
 *       with `409 ITEM_UNAVAILABLE`.
 */
export const BRANCH_ROUTING_POLICY = Object.freeze({
  participatingBranches: V1_PARTICIPATING_BRANCH_IDS,
  precedence: Object.freeze([
    "active_participating_branch_and_item_availability",
    "effective_branch_price_override",
    "fulfillment_capability_and_serviceability",
    "preferred_then_distance_then_canonical_branch_order",
    "persist_allocation_with_parent_order",
  ]),
});

const CANONICAL_BRANCH_RANK = new Map(
  V1_PARTICIPATING_BRANCH_IDS.map((id, idx) => [id, idx])
);

function compareCanonicalBranchId(aId, bId) {
  const rankA = CANONICAL_BRANCH_RANK.has(aId) ? CANONICAL_BRANCH_RANK.get(aId) : 999;
  const rankB = CANONICAL_BRANCH_RANK.has(bId) ? CANONICAL_BRANCH_RANK.get(bId) : 999;
  if (rankA !== rankB) return rankA - rankB;
  return String(aId).localeCompare(String(bId));
}

export function buildUnifiedCustomerMenu({
  menu = [],
  participatingBranches = [],
  overridesByBranch = new Map(),
  resolveEffectiveItem,
  formatMenuItemRate,
}) {
  const activeBranches = [...filterV1ParticipatingBranches(participatingBranches)].sort((a, b) =>
    compareCanonicalBranchId(a.id, b.id)
  );
  if (activeBranches.length === 0) {
    // Fail closed when no active V1 participating branches are available
    return [];
  }

  const unified = [];
  for (const item of menu) {
    const candidates = activeBranches.map((branch) => {
      const ov = overridesByBranch.get(branch.id) || {
        itemOverridesById: new Map(),
        variantOverridesById: new Map(),
      };
      return resolveEffectiveItem({
        item,
        itemOverride: ov.itemOverridesById.get(item.id) ?? null,
        variantOverridesById: ov.variantOverridesById,
      });
    });

    const visibleCandidates = candidates.filter((c) => c.visible !== false);
    if (visibleCandidates.length === 0) {
      // Hidden in ALL participating branches -> omit from unified catalogue
      continue;
    }

    const availableCandidate = visibleCandidates.find((c) => c.available !== false);
    const chosen = availableCandidate || visibleCandidates[0];
    const isAvailable = Boolean(availableCandidate);

    // Strip internal branch priceSource & exact branch stock counts from customer catalogue payload
    const {
      priceSource: _ps,
      globalRate: _gr,
      globalAvailable: _ga,
      stockQty: _sq,
      lowStockThreshold: _lst,
      ...customerItem
    } = chosen;

    const cleanVariants = Array.isArray(customerItem.variants)
      ? customerItem.variants.map(
          ({
            priceSource: _vps,
            overrideRate: _vor,
            stockQty: _vsq,
            lowStockThreshold: _vlst,
            ...v
          }) => v
        )
      : undefined;

    const normalized = {
      ...customerItem,
      available: isAvailable,
      ...(cleanVariants ? { variants: cleanVariants } : {}),
    };
    if (formatMenuItemRate) {
      normalized.rateLabel = formatMenuItemRate(normalized);
    }
    unified.push(normalized);
  }

  return unified;
}

/**
 * Deterministic ordering of active participating V1 branches:
 *  1. Preferred routed branch (if active & participating)
 *  2. Closest branch with coordinates (if customer coordinates provided)
 *  3. Lexicographical branch ID tie-breaker
 */
export function rankParticipatingBranches({
  participatingBranches = [],
  preferredBranchId = null,
  location = null,
}) {
  const active = filterV1ParticipatingBranches(participatingBranches);
  const hasCoords =
    location &&
    typeof location.lat === "number" &&
    Number.isFinite(location.lat) &&
    typeof location.lng === "number" &&
    Number.isFinite(location.lng);

  return [...active].sort((a, b) => {
    if (preferredBranchId) {
      if (a.id === preferredBranchId && b.id !== preferredBranchId) return -1;
      if (b.id === preferredBranchId && a.id !== preferredBranchId) return 1;
    }
    if (hasCoords) {
      const aCoords =
        typeof a.latitude === "number" && typeof a.longitude === "number"
          ? [a.latitude, a.longitude]
          : null;
      const bCoords =
        typeof b.latitude === "number" && typeof b.longitude === "number"
          ? [b.latitude, b.longitude]
          : null;
      if (aCoords && bCoords) {
        const dA = haversineDistanceKm([location.lat, location.lng], aCoords);
        const dB = haversineDistanceKm([location.lat, location.lng], bCoords);
        if (Math.abs(dA - dB) > 0.001) return dA - dB;
      } else if (aCoords && !bCoords) {
        return -1;
      } else if (!aCoords && bCoords) {
        return 1;
      }
    }
    return compareCanonicalBranchId(a.id, b.id);
  });
}

/**
 * Internally allocate every unified cart line to exactly one active participating
 * V1 branch group. Never allocates to non-participating branches.
 */
export function allocateUnifiedCartLines({
  rawItems = [],
  storeMenu = [],
  rankedBranches = [],
  overridesByBranch = new Map(),
  resolveEffectiveLinePrice,
  formatMenuItemRate,
}) {
  const menuById = new Map(storeMenu.map((m) => [m.id, m]));
  const lines = [];
  const unavailableItems = [];
  const unavailableReasons = [];
  let knownSubtotal = 0;
  let hasUnlistedRates = false;

  for (const reqItem of rawItems) {
    const qty = Number(reqItem?.quantity);
    if (!Number.isInteger(qty) || qty <= 0 || qty > 50) {
      return {
        ok: false,
        status: 400,
        error: "Every item quantity must be a whole number between 1 and 50.",
      };
    }
    const menuItem = menuById.get(reqItem?.productId);
    if (!menuItem) {
      return {
        ok: false,
        status: 400,
        code: "INVALID_ITEM",
        error: "One or more selected items are invalid.",
      };
    }

    let chosenBranch = null;
    let chosenPriced = null;
    let lastError = null;

    for (const candidateBranch of rankedBranches) {
      const ov = overridesByBranch.get(candidateBranch.id) || {
        itemOverridesById: new Map(),
        variantOverridesById: new Map(),
      };
      const priced = resolveEffectiveLinePrice({
        item: menuItem,
        itemOverride: ov.itemOverridesById.get(menuItem.id) ?? null,
        variantOverridesById: ov.variantOverridesById,
        packMultiplier: reqItem?.packMultiplier,
        quantity: qty,
      });
      if (priced.ok) {
        chosenBranch = candidateBranch;
        chosenPriced = priced;
        break;
      }
      if (priced.status !== 409) {
        return { ok: false, status: priced.status, error: priced.error };
      }
      lastError = priced;
    }

    if (!chosenBranch || !chosenPriced) {
      unavailableItems.push(menuItem.name);
      unavailableReasons.push({
        productId: menuItem.id,
        name: menuItem.name,
        code: lastError?.code || "ITEM_UNAVAILABLE",
        message: lastError?.error || `${menuItem.name} is currently unavailable.`,
      });
      continue;
    }

    const lineSubtotal =
      chosenPriced.unitRate !== null ? chosenPriced.unitRate * qty : null;
    if (lineSubtotal !== null) {
      knownSubtotal += lineSubtotal;
    } else {
      hasUnlistedRates = true;
    }

    lines.push({
      branchId: chosenBranch.id,
      productId: menuItem.id,
      name: menuItem.name,
      quantity: qty,
      unitRate: chosenPriced.unitRate,
      unit: chosenPriced.unit,
      rateLabel:
        chosenPriced.unitRate !== null
          ? `₹${chosenPriced.unitRate} ${chosenPriced.unit}`
          : formatMenuItemRate(menuItem),
      lineSubtotal,
      variantId: chosenPriced.variantId ?? null,
      packMultiplier: chosenPriced.multiplier ?? 1,
      priceSource: chosenPriced.priceSource ?? null,
    });
  }

  return {
    ok: true,
    lines,
    unavailableItems,
    unavailableReasons,
    knownSubtotal,
    hasUnlistedRates,
  };
}

/**
 * Compute maximum orderable quantity for a single item (or variant) across
 * active V1 participating branches. Returns:
 *   null -> at least one selling, available branch has unlimited stock
 *   0    -> no branch currently sells / has stock for this item
 *   > 0  -> highest single-branch remaining stock count
 */
export function computeMaxFulfillableStock({
  item,
  variantId = null,
  participatingBranches = [],
  overridesByBranch = new Map(),
}) {
  if (!item || item.available === false) return 0;
  const activeBranches = filterV1ParticipatingBranches(participatingBranches);
  if (activeBranches.length === 0) return 0;

  let maxQty = 0;
  for (const branch of activeBranches) {
    const ov = overridesByBranch.get(branch.id) || {
      itemOverridesById: new Map(),
      variantOverridesById: new Map(),
    };
    const itemOv = ov.itemOverridesById.get(item.id) ?? null;
    if (itemOv?.visible === false) continue;
    if (itemOv?.available === false) continue;

    const itemStock =
      itemOv?.stockQty !== undefined && itemOv?.stockQty !== null
        ? Number(itemOv.stockQty)
        : null;
    if (itemStock !== null && itemStock <= 0) continue;

    let branchCap = itemStock;
    if (variantId !== null && variantId !== undefined) {
      const vOv = ov.variantOverridesById.get(String(variantId)) ?? null;
      if (vOv?.available === false) continue;
      const vStock =
        vOv?.stockQty !== undefined && vOv?.stockQty !== null
          ? Number(vOv.stockQty)
          : null;
      if (vStock !== null && vStock <= 0) continue;
      if (vStock !== null) {
        branchCap = branchCap === null ? vStock : Math.min(branchCap, vStock);
      }
    }

    if (branchCap === null) return null;
    if (branchCap > maxQty) maxQty = branchCap;
  }

  return maxQty;
}

export function sanitizeOrderLineForCustomer(line) {
  if (!line || typeof line !== "object") return line;
  const {
    branchId: _bId,
    priceSource: _ps,
    ...publicLine
  } = line;
  return publicLine;
}

export function sanitizeOrderForCustomer(order) {
  if (!order || typeof order !== "object") return order;
  const {
    branchId: _bId,
    branchName: _bName,
    branchPhone: _bPhone,
    isMultiBranch: _mb,
    ...rest
  } = order;
  return {
    ...rest,
    lines: Array.isArray(rest.lines)
      ? rest.lines.map(sanitizeOrderLineForCustomer)
      : [],
  };
}

export function sanitizeQuoteForCustomer(quote) {
  if (!quote || typeof quote !== "object") return quote;
  const {
    branchId: _bId,
    branchName: _bName,
    ...rest
  } = quote;
  return {
    ...rest,
    lines: Array.isArray(rest.lines)
      ? rest.lines.map(sanitizeOrderLineForCustomer)
      : [],
  };
}

export function sanitizeTrackingForCustomer(tracking, orchestration = null) {
  if (!tracking) return null;
  const {
    isMultiBranch: _mb,
    branchGroups: _bg,
    branchId: _bId,
    branchName: _bName,
    branchPhone: _bPhone,
    ...restTracking
  } = tracking;

  const cleanDelivery = restTracking.delivery
    ? (() => {
        const { stops: _stops, branchId: _dbId, branchName: _dbName, ...d } = restTracking.delivery;
        return d;
      })()
    : null;

  return {
    ...restTracking,
    ...(cleanDelivery ? { delivery: cleanDelivery } : {}),
    overallStatus: orchestration?.overallStatus ?? restTracking.status,
    completedAt: orchestration?.completedAt ?? null,
    ...(orchestration?.rejectionReason
      ? { rejectionReason: orchestration.rejectionReason }
      : {}),
  };
}
