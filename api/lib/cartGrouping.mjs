/**
 * Pure fulfilment-group model for multi-location carts.
 * Groups items by their fulfilment source without exposing internal branch IDs.
 *
 * Notice: No database schema migration is required because each group maps
 * 1-to-1 to an independent, server-validated `orders` row with its own
 * `idempotency_key` and independent status lifecycle.
 */

export function resolveItemGroupKey(item) {
  if (!item || typeof item !== "object") return "grp-general";
  if (item.floor === "ground") return "grp-bakery-sweets";
  if (item.floor === "first") return "grp-kitchen-dining";
  return "grp-general";
}

export function getGroupDisplayMeta(groupKey) {
  if (groupKey === "grp-bakery-sweets") {
    return {
      label: "Sweets & Bakery",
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
        totalCount: 0,
        knownSubtotal: 0,
        hasUnlistedRates: false,
      });
    }
    const group = byKey.get(key);
    group.entries.push(entry);
    group.totalCount += entry.quantity;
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
  return groups.reduce(
    (acc, g) => ({
      groupCount: acc.groupCount + 1,
      totalItems: acc.totalItems + g.totalCount,
      knownSubtotal: acc.knownSubtotal + g.knownSubtotal,
      hasUnlistedRates: acc.hasUnlistedRates || g.hasUnlistedRates,
    }),
    { groupCount: 0, totalItems: 0, knownSubtotal: 0, hasUnlistedRates: false }
  );
}
