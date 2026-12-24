/**
 * MFC V1 Participating Branch Scope Policy.
 *
 * Only Thagarapuvalasa and Sangivalasa participate in MFC V1 operations.
 * Pydibhimavaram is excluded from ordering, allocation, fulfilment, kitchen,
 * delivery stops, and branch-manager rider assignment authorization.
 * Existing historical database rows remain preserved.
 */

export const V1_PARTICIPATING_BRANCH_IDS = Object.freeze([
  "thagarapuvalasa",
  "sangivalasa",
]);

export const V1_EXCLUDED_BRANCH_IDS = Object.freeze(["pydibhimavaram"]);

const PARTICIPATING_SET = new Set(V1_PARTICIPATING_BRANCH_IDS);
const EXCLUDED_SET = new Set(V1_EXCLUDED_BRANCH_IDS);

export function isV1ExcludedBranch(branchId) {
  return typeof branchId === "string" && EXCLUDED_SET.has(branchId.trim().toLowerCase());
}

export function isV1ParticipatingBranch(branchId) {
  return typeof branchId === "string" && PARTICIPATING_SET.has(branchId.trim().toLowerCase());
}

export function filterV1ParticipatingBranches(branches = []) {
  if (!Array.isArray(branches)) return [];
  return branches.filter(
    (b) => b && b.active !== false && isV1ParticipatingBranch(b.id)
  );
}

/**
 * Derive customer-facing overall status from parent order + branch groups + delivery.
 * Keeps `orders.status` strictly within canonical ('SUBMITTED', 'ACCEPTED', 'REJECTED').
 */
export function deriveOverallOrderStatus({ order, groups = [], delivery = null }) {
  if (!order) return "SUBMITTED";
  if (order.status === "REJECTED") return "REJECTED";
  if (order.completedAt || order.completed_at) return "COMPLETED";
  if (delivery?.status === "DELIVERED") return "COMPLETED";
  if (delivery?.status === "PICKED_UP") return "OUT_FOR_DELIVERY";
  if (groups.length === 0) return order.status;

  if (groups.some((g) => g.status === "REJECTED")) return "REJECTED";

  const activeGroups = groups.filter((g) => g.status !== "CANCELLED");
  if (activeGroups.length === 0) return "REJECTED";
  if (activeGroups.every((g) => g.status === "READY")) return "READY_FOR_PICKUP";
  if (activeGroups.some((g) => g.status === "READY" || g.status === "ACCEPTED")) {
    return activeGroups.every((g) => g.status === "ACCEPTED" || g.status === "READY")
      ? "IN_PREPARATION"
      : "PARTIALLY_ACCEPTED";
  }
  return "SUBMITTED";
}
