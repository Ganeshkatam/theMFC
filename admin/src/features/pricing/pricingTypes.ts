export interface BranchItemOverride {
  id: number;
  branchId: string;
  menuItemId: string;
  overrideRate: number | null;
  available: boolean | null;
  visible: boolean;
  stockQty?: number | null;
  lowStockThreshold?: number;
  updatedBy: string | null;
  updatedAt: string;
}

export interface BranchVariantOverride {
  id: number;
  branchId: string;
  variantId: number;
  overrideRate: number | null;
  available: boolean | null;
  stockQty?: number | null;
  lowStockThreshold?: number;
  updatedBy: string | null;
  updatedAt: string;
}

export interface PricingVariant {
  id: number;
  label: string;
  shortLabel?: string;
  multiplier: number;
  available: boolean;
  overrideRate?: number | null;
  effectiveRate?: number | null;
  priceSource?: string;
  branchOverride?: BranchVariantOverride | null;
}

export interface BranchCatalogueItem {
  id: string;
  name: string;
  category: string;
  globalRate: number | null;
  globalAvailable: boolean;
  visible: boolean;
  stockQty?: number | null;
  lowStockThreshold?: number;
  /** Effective availability (globalAvailable && branchOverride.available !== false && visible && stockQty !== 0). */
  available: boolean;
  /** Effective rate (branchOverride.overrideRate ?? globalRate). */
  rate: number | null;
  priceSource: "branch-item-override" | "global-item-rate" | "unlisted";
  branchOverride: BranchItemOverride | null;
  variants?: PricingVariant[];
}

export interface CatalogItemRecord {
  id: string;
  name: string;
  category: string;
  rate: number | null;
  unit: string;
  available: boolean;
  variants?: PricingVariant[];
}

export interface PriceAuditLogEntry {
  id: string;
  actorId: string | null;
  actorEmail: string;
  branchId: string | null;
  branchName: string | null;
  entityType: "item" | "variant";
  entityId: string;
  itemName: string | null;
  variantLabel: string | null;
  action: string;
  previousRate: number | null;
  newRate: number | null;
  delta: number | null;
  reason: string | null;
  createdAt: string;
}

export interface BulkPreviewRow {
  entityType: "item" | "variant";
  id: string | number;
  name: string;
  label: string | null;
  previousRate: number | null;
  nextRate: number | null;
  delta: number | null;
  changed: boolean;
  error: string | null;
}

export interface BulkPricingResponse {
  ok: boolean;
  dryRun: boolean;
  scope: "global" | "branch";
  branchId: string | null;
  appliedCount?: number;
  preview: BulkPreviewRow[];
  summary: {
    total: number;
    changed: number;
    unchanged: number;
    errors: number;
  };
  error?: string;
}

export type BulkAdjustmentMode =
  | "exact"
  | "inc_inr"
  | "dec_inr"
  | "inc_pct"
  | "dec_pct";

export function formatRate(val: number | null | undefined): string {
  return val !== null && val !== undefined ? `₹${val}` : "—";
}

export function formatCategoryLabel(slug: string): string {
  return slug
    .split("-")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function formatDeltaBadge(
  previousRate: number | null | undefined,
  nextRate: number | null | undefined
): string | null {
  if (
    previousRate === null ||
    previousRate === undefined ||
    nextRate === null ||
    nextRate === undefined ||
    previousRate === nextRate
  ) {
    return null;
  }
  const diff = nextRate - previousRate;
  return diff > 0 ? `+₹${diff}` : `-₹${Math.abs(diff)}`;
}

export function computeBulkTargetRate(
  baseRate: number | null,
  mode: BulkAdjustmentMode,
  rawValue: number
): number | null {
  if (!Number.isFinite(rawValue) || rawValue < 0) return null;
  if (mode === "exact") {
    return Math.round(rawValue);
  }
  if (baseRate === null) return null;
  if (mode === "inc_inr") return Math.max(0, Math.round(baseRate + rawValue));
  if (mode === "dec_inr") return Math.max(0, Math.round(baseRate - rawValue));
  if (mode === "inc_pct") return Math.max(0, Math.round(baseRate * (1 + rawValue / 100)));
  if (mode === "dec_pct") return Math.max(0, Math.round(baseRate * (1 - rawValue / 100)));
  return baseRate;
}

export function formatActionLabel(action: string): string {
  return action
    .replace(/^BULK_/, "Bulk · ")
    .replace(/^GLOBAL_/, "Global · ")
    .replace(/^BRANCH_/, "Branch · ")
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/(^|\s|·\s)([a-z])/g, (_, sep, ch) => `${sep}${ch.toUpperCase()}`);
}
