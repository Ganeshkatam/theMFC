import type { CartEntry, FulfillmentMode } from "@/components/CartContext";
import type { MenuItem } from "@/lib/types";

export interface CartFulfillmentGroup {
  groupId: string;
  label: string;
  estimateLabel: string;
  fulfillmentMode: FulfillmentMode;
  deliveryFeeLabel: string;
  entries: CartEntry[];
  uniqueProductCount: number;
  totalQuantity: number;
  knownSubtotal: number;
  hasUnlistedRates: boolean;
}

/**
 * Unified Customer Cart Model:
 * MFC exposes ONE unified catalogue, ONE cart, ONE checkout, and ONE order
 * to customers. Internal multi-branch allocation is performed strictly on the
 * backend and never exposed as split cart groups or branch prompts.
 */
export function resolveItemGroupKey(_item: Pick<MenuItem, "floor">): string {
  return "mfc-unified";
}

export function getGroupDisplayMeta(_groupKey: string): {
  label: string;
  estimateLabel: string;
} {
  return {
    label: "MFC Order",
    estimateLabel: "Confirmed at checkout",
  };
}

export function groupCartEntries(
  entries: CartEntry[],
  fulfillmentMode: FulfillmentMode
): CartFulfillmentGroup[] {
  if (entries.length === 0) return [];

  const uniqueProductIds = new Set<string>();
  let totalQuantity = 0;
  let knownSubtotal = 0;
  let hasUnlistedRates = false;

  for (const entry of entries) {
    uniqueProductIds.add(entry.item.id);
    totalQuantity += entry.quantity;
    if (entry.item.rate !== null && entry.item.rate !== undefined) {
      knownSubtotal += entry.item.rate * entry.quantity;
    } else {
      hasUnlistedRates = true;
    }
  }

  return [
    {
      groupId: "mfc-unified",
      label: "MFC Order",
      estimateLabel: "Confirmed at checkout",
      fulfillmentMode,
      deliveryFeeLabel:
        fulfillmentMode === "delivery" ? "Confirmed at checkout" : "Free",
      entries,
      uniqueProductCount: uniqueProductIds.size,
      totalQuantity,
      knownSubtotal,
      hasUnlistedRates,
    },
  ];
}

export function wouldCreateNewGroup(
  _entries: CartEntry[],
  _newItem: Pick<MenuItem, "floor">
): boolean {
  return false;
}
