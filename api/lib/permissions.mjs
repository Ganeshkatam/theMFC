/**
 * MFC V1 Centralized Operational Role & Permission Registry (Batch 2).
 *
 * Canonical operational roles (no extra operational roles allowed):
 * - branch_manager
 * - order_handover_staff
 * - kitchen_staff
 *
 * Strict no-broad-inheritance rule:
 * - branch_manager does NOT inherit kitchen.transition.
 * - kitchen_staff cannot accept/reject orders or confirm handovers.
 * - order_handover_staff cannot accept/reject unless explicitly granted orders.review.
 */

export const CANONICAL_ROLES = Object.freeze([
  "branch_manager",
  "order_handover_staff",
  "kitchen_staff",
]);

export const MEMBERSHIP_STATUSES = Object.freeze([
  "invited",
  "active",
  "suspended",
  "revoked",
]);

export const ALL_PERMISSIONS = Object.freeze([
  "branch.view",
  "orders.view",
  "orders.review",
  "orders.create_assisted",
  "orders.handover",
  "orders.override",
  "kitchen.view",
  "kitchen.transition",
  "staff.view",
  "staff.manage",
  "audit.view",
  "catalogue.view",
  "catalogue.manage",
  "tables.view",
  "tables.manage",
  "deliveries.view",
  "deliveries.manage",
]);

const ROLE_PERMISSION_MAP = Object.freeze({
  branch_manager: Object.freeze([
    "branch.view",
    "orders.view",
    "orders.review",
    "orders.override",
    "kitchen.view",
    "staff.view",
    "staff.manage",
    "audit.view",
    "catalogue.view",
    "catalogue.manage",
    "tables.view",
    "tables.manage",
    "deliveries.view",
    "deliveries.manage",
  ]),
  order_handover_staff: Object.freeze([
    "branch.view",
    "orders.view",
    "orders.create_assisted",
    "orders.handover",
    "catalogue.view",
    "tables.view",
  ]),
  kitchen_staff: Object.freeze([
    "branch.view",
    "kitchen.view",
    "kitchen.transition",
    "catalogue.view",
  ]),
});

// Explicit grantable extra permissions (strictly bounded)
const GRANTABLE_EXTRA_PERMISSIONS = Object.freeze({
  order_handover_staff: new Set(["orders.review"]),
  branch_manager: new Set([]),
  kitchen_staff: new Set([]),
});

export function isValidOperationalRole(role) {
  return CANONICAL_ROLES.includes(role);
}

export function isValidMembershipStatus(status) {
  return MEMBERSHIP_STATUSES.includes(status);
}

export function sanitizeExtraPermissions(role, extraPermissions = []) {
  const allowedSet = GRANTABLE_EXTRA_PERMISSIONS[role];
  if (!allowedSet || !Array.isArray(extraPermissions)) return [];
  return [...new Set(extraPermissions.filter((p) => allowedSet.has(p)))];
}

export function getEffectivePermissions(role, extraPermissions = []) {
  const base = ROLE_PERMISSION_MAP[role];
  if (!base) return new Set();
  const perms = new Set(base);
  const allowedExtras = GRANTABLE_EXTRA_PERMISSIONS[role];
  if (allowedExtras && Array.isArray(extraPermissions)) {
    for (const p of extraPermissions) {
      if (allowedExtras.has(p)) perms.add(p);
    }
  }
  return perms;
}

export function hasPermission({ role, status, extraPermissions = [] }, permission) {
  if (status !== "active") return false;
  if (!isValidOperationalRole(role)) return false;
  return getEffectivePermissions(role, extraPermissions).has(permission);
}

/**
 * Centralized fail-closed branch authorization decision.
 * Preserves existing `owner` bootstrap/central access while enforcing strict
 * branch membership isolation for all operational roles.
 */
export function evaluateBranchAuthorization({
  user,
  memberships = [],
  targetBranchId,
  requiredPermission,
}) {
  if (!user || !user.active) {
    return { allowed: false, status: 401, reason: "Authentication required." };
  }
  if (!targetBranchId || typeof targetBranchId !== "string") {
    return { allowed: false, status: 400, reason: "Branch scope is required." };
  }

  // Existing central owner retains explicit management access (never cross-role escalation for staff)
  if (user.role === "owner") {
    return { allowed: true, status: 200, reason: null, scope: "owner" };
  }

  const membership = memberships.find((m) => m.branchId === targetBranchId);
  if (!membership) {
    return {
      allowed: false,
      status: 403,
      reason: "Access denied: no membership for this branch.",
    };
  }
  if (membership.status !== "active") {
    return {
      allowed: false,
      status: 403,
      reason: `Access denied: membership is ${membership.status}.`,
    };
  }
  if (!hasPermission(membership, requiredPermission)) {
    return {
      allowed: false,
      status: 403,
      reason: `Access denied: missing permission '${requiredPermission}'.`,
    };
  }
  return {
    allowed: true,
    status: 200,
    reason: null,
    scope: "branch",
    membership,
  };
}
