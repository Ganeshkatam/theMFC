/**
 * Pure fulfilment-group model for multi-branch carts (FE-GAP-010).
 *
 * Groups map internally to `order_branch_groups` + `branch_group_items` under
 * ONE parent `orders` row with ONE customer payment lifecycle and ONE central
 * delivery assignment (`deliveries`) with ordered `delivery_stops`.
 */

export function resolveItemGroupKey(item) {
  if (!item || typeof item !== "object") return "grp-general";
  if (item.floor === "ground") return "grp-express-counter";
  if (item.floor === "first") return "grp-kitchen-dining";
  return "grp-general";
}

export function getGroupDisplayMeta(groupKey) {
  if (groupKey === "grp-express-counter") {
    return {
      label: "Express Counter",
      estimateLabel: "Prepared fresh",
    };
  }
  if (groupKey === "grp-kitchen-dining") {
    return {
      label: "Kitchen & Dining",
      estimateLabel: "Prepared to order (15–30 min)",
    };
  }
  return {
    label: "MFC Fulfilment",
    estimateLabel: "Confirmed at checkout",
  };
}

export function groupCartEntries(entries = [], fulfillmentMode = "delivery") {
  const byKey = new Map();

  for (const entry of entries) {
    const key = resolveItemGroupKey(entry.item);
    if (!byKey.has(key)) {
      const meta = getGroupDisplayMeta(key);
      byKey.set(key, {
        groupId: key,
        label: meta.label,
        estimateLabel: meta.estimateLabel,
        fulfillmentMode,
        deliveryFeeLabel:
          fulfillmentMode === "delivery" ? "Confirmed by kitchen" : "Free",
        entries: [],
        uniqueProductCount: 0,
        totalQuantity: 0,
        knownSubtotal: 0,
        hasUnlistedRates: false,
      });
    }
    const group = byKey.get(key);
    group.entries.push(entry);
    group.uniqueProductCount = new Set(group.entries.map((e) => e.item.id)).size;
    group.totalQuantity += entry.quantity;
    if (entry.item.rate !== null && entry.item.rate !== undefined) {
      group.knownSubtotal += entry.item.rate * entry.quantity;
    } else {
      group.hasUnlistedRates = true;
    }
  }

  return Array.from(byKey.values());
}

export function wouldCreateNewGroup(entries = [], newItem) {
  if (!entries || entries.length === 0) return false;
  const targetKey = resolveItemGroupKey(newItem);
  return !entries.some((e) => resolveItemGroupKey(e.item) === targetKey);
}

export function computeCombinedGroupsSummary(groups = []) {
  const uniqueIds = new Set();
  let totalQuantity = 0;
  let knownSubtotal = 0;
  let hasUnlistedRates = false;
  for (const g of groups) {
    for (const e of g.entries || []) {
      uniqueIds.add(e.item.id);
    }
    totalQuantity += g.totalQuantity ?? 0;
    knownSubtotal += g.knownSubtotal ?? 0;
    hasUnlistedRates = hasUnlistedRates || Boolean(g.hasUnlistedRates);
  }
  return {
    groupCount: groups.length,
    uniqueProductCount: uniqueIds.size,
    totalQuantity,
    knownSubtotal,
    hasUnlistedRates,
  };
}
