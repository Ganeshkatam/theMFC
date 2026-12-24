import { filterV1ParticipatingBranches } from "./v1BranchScope.mjs";
import { haversineDistanceKm } from "./fulfillmentRouter.mjs";

/**
 * Pure helpers enforcing the MFC V1 Unified Customer Catalogue & API Boundary.
 *
 * Customer-facing endpoints expose ONE unified MFC catalogue across the active
 * V1 participating branches (thagarapuvalasa, sangivalasa) without exposing
 * internal branch IDs, branch labels, allocation metadata, branch groups, or
 * delivery collection stops.
 */

export function buildUnifiedCustomerMenu({
  menu = [],
  participatingBranches = [],
  overridesByBranch = new Map(),
  resolveEffectiveItem,
  formatMenuItemRate,
}) {
  const activeBranches = filterV1ParticipatingBranches(participatingBranches);
  if (activeBranches.length === 0) {
    return menu.map((item) => ({
      ...item,
      ...(formatMenuItemRate ? { rateLabel: formatMenuItemRate(item) } : {}),
    }));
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

    // Strip internal branch priceSource from customer catalogue payload
    const {
      priceSource: _ps,
      globalRate: _gr,
      globalAvailable: _ga,
      ...customerItem
    } = chosen;

    const cleanVariants = Array.isArray(customerItem.variants)
      ? customerItem.variants.map(({ priceSource: _vps, overrideRate: _vor, ...v }) => v)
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
    return a.id.localeCompare(b.id);
  });
}

/**
 * Internally allocate every unified cart line to exactly one active participating
 * V1 branch group. Never allocates to excluded branches (e.g. pydibhimavaram).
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
      if (lastError) continue;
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
    knownSubtotal,
    hasUnlistedRates,
  };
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
    ...restTracking
  } = tracking;

  const cleanDelivery = restTracking.delivery
    ? (() => {
        const { stops: _stops, ...d } = restTracking.delivery;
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
