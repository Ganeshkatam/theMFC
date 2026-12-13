import type { MenuItem } from "./types";

export function formatMenuItemRate(item: MenuItem): string {
  if (item.rateLabel) return item.rateLabel;
  if (item.rate === null) {
    return "In-store rate";
  }
  return `₹${item.rate} ${item.unit}`;
}
