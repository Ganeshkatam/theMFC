import type { CartEntry, FulfillmentMode } from "@/components/CartContext";
import type { MenuItem } from "@/lib/types";

export interface CartFulfillmentGroup {
  groupId: string;
  label: string;
  estimateLabel: string;
  fulfillmentMode: FulfillmentMode;
  deliveryFeeLabel: string;
  entries: CartEntry[];
  totalCount: number;
  knownSubtotal: number;
  hasUnlistedRates: boolean;
}

export function resolveItemGroupKey(item: Pick<MenuItem, "floor">): string {
  if (item.floor === "ground") return "grp-bakery-sweets";
  if (item.floor === "first") return "grp-kitchen-dining";
  return "grp-general";
}

export function getGroupDisplayMeta(groupKey: string): {
  label: string;
  estimateLabel: string;
} {
  if (groupKey === "grp-bakery-sweets") {
    return {
      label: "Sweets & Bakery",
      estimateLabel: "Prepared fresh",
    };
  }
  if (groupKey === "grp-kitchen-dining") {
    return {
      label: "Kitchen & Dining",
      estimateLabel: "Prepared to order",
    };
  }
  return {
    label: "MFC Fulfilment",
    estimateLabel: "Confirmed at checkout",
  };
}

export function groupCartEntries(
  entries: CartEntry[],
  fulfillmentMode: FulfillmentMode
): CartFulfillmentGroup[] {
  const byKey = new Map<string, CartFulfillmentGroup>();

  for (const entry of entries) {
    const key = resolveItemGroupKey(entry.item);
    let group = byKey.get(key);
    if (!group) {
      const meta = getGroupDisplayMeta(key);
      group = {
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
      };
      byKey.set(key, group);
    }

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

export function wouldCreateNewGroup(
  entries: CartEntry[],
  newItem: Pick<MenuItem, "floor">
): boolean {
  if (entries.length === 0) return false;
  const targetKey = resolveItemGroupKey(newItem);
  return !entries.some((e) => resolveItemGroupKey(e.item) === targetKey);
}
