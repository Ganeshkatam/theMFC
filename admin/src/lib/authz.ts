import type { AuthUser, OperationalRole } from "./api.ts";

export interface AdminAccessProfile {
  isOwner: boolean;
  canViewAnalytics: boolean;
  activeRoles: Set<string>;
  allowedBranchIds: string[] | null;
  defaultBranchId: string | null;
  allowedRoutes: Set<string>;
  defaultRoute: string;
}

/**
 * Resolve exact Admin UI navigation & landing route from server-returned user role
 * and active branch_memberships. Strictly additive per role (no broad inheritance).
 * UI gating never replaces backend authorization.
 */
export function resolveAdminAccess(user: AuthUser): AdminAccessProfile {
  if (user.role === "owner") {
    return {
      isOwner: true,
      canViewAnalytics: true,
      activeRoles: new Set(["owner"]),
      allowedBranchIds: null,
      defaultBranchId: user.branchId ?? null,
      allowedRoutes: new Set([
        "/",
        "/orders",
        "/kitchen",
        "/pickup",
        "/deliveries",
        "/tables",
        "/branch-pricing",
        "/catalog",
        "/categories",
        "/offers",
        "/gallery",
        "/branches",
        "/staff",
        "/audit",
      ]),
      defaultRoute: "/",
    };
  }

  const activeMemberships = (user.memberships || []).filter(
    (m) => m.status === "active"
  );
  const activeRoles = new Set<string>(activeMemberships.map((m) => m.role));

  // Include explicit legacy role only when no V1 membership overrides it,
  // or if user.role is a V1 operational role directly.
  if (
    user.role === "branch_manager" ||
    user.role === "order_handover_staff" ||
    user.role === "kitchen_staff"
  ) {
    activeRoles.add(user.role);
  }
  const hasOperationalMembership =
    activeRoles.has("branch_manager") ||
    activeRoles.has("order_handover_staff") ||
    activeRoles.has("kitchen_staff");
  const canViewAnalytics = user.role === "manager" && !hasOperationalMembership;

  const branchSet = new Set<string>();
  if (user.branchId) branchSet.add(user.branchId);
  for (const m of activeMemberships) {
    if (m.branchId) branchSet.add(m.branchId);
  }
  const allowedBranchIds = [...branchSet];

  const allowedRoutes = new Set<string>();
  if (canViewAnalytics) {
    allowedRoutes.add("/");
    allowedRoutes.add("/orders");
    allowedRoutes.add("/kitchen");
    allowedRoutes.add("/pickup");
    allowedRoutes.add("/deliveries");
    allowedRoutes.add("/tables");
    allowedRoutes.add("/branch-pricing");
  }
  if (activeRoles.has("branch_manager" satisfies OperationalRole)) {
    allowedRoutes.add("/orders");
    allowedRoutes.add("/kitchen");
    allowedRoutes.add("/pickup");
    allowedRoutes.add("/deliveries");
    allowedRoutes.add("/tables");
    allowedRoutes.add("/branch-pricing");
  }
  if (activeRoles.has("order_handover_staff" satisfies OperationalRole)) {
    allowedRoutes.add("/orders");
    allowedRoutes.add("/pickup");
  }
  if (activeRoles.has("kitchen_staff" satisfies OperationalRole)) {
    allowedRoutes.add("/kitchen");
  }

  let defaultRoute = "/profile";
  if (allowedRoutes.has("/")) defaultRoute = "/";
  else if (allowedRoutes.has("/orders")) defaultRoute = "/orders";
  else if (allowedRoutes.has("/kitchen")) defaultRoute = "/kitchen";
  else if (allowedRoutes.has("/pickup")) defaultRoute = "/pickup";

  return {
    isOwner: false,
    canViewAnalytics,
    activeRoles,
    allowedBranchIds,
    defaultBranchId: allowedBranchIds[0] ?? null,
    allowedRoutes,
    defaultRoute,
  };
}
