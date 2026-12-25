import type { MenuItem } from "./types.ts";

export interface CartLineEntry {
  item: MenuItem;
  quantity: number;
  packMultiplier?: number;
}

export interface CartCounts {
  /** Number of distinct product IDs (different pack multipliers do NOT inflate this). */
  uniqueProductCount: number;
  /** Number of distinct cart lines (unique product + packMultiplier combinations). */
  lineCount: number;
  /** Sum of quantities across all cart lines. */
  totalQuantity: number;
  knownSubtotal: number;
  hasUnlistedRates: boolean;
}

export interface SerializedCartState {
  entries: CartLineEntry[];
  selectedBranchId: string;
  fulfillmentMode: "delivery" | "pickup";
}

export function normalizePackMultiplier(packMultiplier?: number): number {
  if (typeof packMultiplier !== "number" || !Number.isFinite(packMultiplier) || packMultiplier <= 0) {
    return 1;
  }
  return packMultiplier;
}

export function getCartLineKey(productId: string, packMultiplier?: number): string {
  return `${productId}::${normalizePackMultiplier(packMultiplier)}`;
}

export function matchesCartLine(
  entry: Pick<CartLineEntry, "item" | "packMultiplier">,
  productId: string,
  packMultiplier?: number
): boolean {
  return (
    entry.item.id === productId &&
    normalizePackMultiplier(entry.packMultiplier) === normalizePackMultiplier(packMultiplier)
  );
}

export function addCartEntry(
  entries: CartLineEntry[],
  item: MenuItem,
  quantity = 1,
  packMultiplier?: number
): CartLineEntry[] {
  const safeQty = Math.max(1, Math.round(quantity));
  const existing = entries.find((e) => matchesCartLine(e, item.id, packMultiplier));
  if (existing) {
    return entries.map((e) =>
      matchesCartLine(e, item.id, packMultiplier)
        ? { ...e, quantity: e.quantity + safeQty }
        : e
    );
  }
  return [
    ...entries,
    {
      item,
      quantity: safeQty,
      ...(packMultiplier !== undefined ? { packMultiplier } : {}),
    },
  ];
}

export function removeCartEntry(
  entries: CartLineEntry[],
  productId: string,
  packMultiplier?: number
): CartLineEntry[] {
  return entries.filter((e) => !matchesCartLine(e, productId, packMultiplier));
}

export function updateCartEntryQty(
  entries: CartLineEntry[],
  productId: string,
  qty: number,
  packMultiplier?: number
): CartLineEntry[] {
  if (qty <= 0) {
    return removeCartEntry(entries, productId, packMultiplier);
  }
  const safeQty = Math.round(qty);
  return entries.map((e) =>
    matchesCartLine(e, productId, packMultiplier) ? { ...e, quantity: safeQty } : e
  );
}

export function computeCartCounts(entries: CartLineEntry[]): CartCounts {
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

  return {
    uniqueProductCount: uniqueProductIds.size,
    lineCount: entries.length,
    totalQuantity,
    knownSubtotal,
    hasUnlistedRates,
  };
}

export function serializeCartState(state: SerializedCartState): string {
  return JSON.stringify(state);
}

export function parseCartState(raw: string): SerializedCartState {
  try {
    const parsed = JSON.parse(raw) as Partial<SerializedCartState>;
    return {
      entries: Array.isArray(parsed.entries) ? parsed.entries : [],
      selectedBranchId: parsed.selectedBranchId || "thagarapuvalasa",
      fulfillmentMode: parsed.fulfillmentMode === "pickup" ? "pickup" : "delivery",
    };
  } catch {
    return {
      entries: [],
      selectedBranchId: "thagarapuvalasa",
      fulfillmentMode: "delivery",
    };
  }
}
