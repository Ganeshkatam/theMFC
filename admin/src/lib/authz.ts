import type { AuthUser, OperationalRole } from "./api.ts";

export type WorkspaceKey = "owner" | "manager" | "operations" | "kitchen" | "unassigned";

const ROLE_BASE_PERMISSIONS: Readonly<Record<OperationalRole, readonly string[]>> = {
  branch_manager: [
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
  ],
  order_handover_staff: [
    "branch.view",
    "orders.view",
    "orders.create_assisted",
    "orders.handover",
    "catalogue.view",
    "tables.view",
  ],
  kitchen_staff: [
    "branch.view",
    "kitchen.view",
    "kitchen.transition",
    "catalogue.view",
  ],
};

const GRANTABLE_EXTRAS: Readonly<Record<OperationalRole, ReadonlySet<string>>> = {
  order_handover_staff: new Set(["orders.review"]),
  branch_manager: new Set(),
  kitchen_staff: new Set(),
};

export interface AdminAccessProfile {
  isOwner: boolean;
  canViewAnalytics: boolean;
  requiresAccessResolution: boolean;
  workspaceKey: WorkspaceKey;
  workspaceRoot: string;
  availableWorkspaces: WorkspaceKey[];
  activeRoles: Set<string>;
  permissions: Set<string>;
  allowedBranchIds: string[] | null;
  defaultBranchId: string | null;
  allowedRoutes: Set<string>;
  defaultRoute: string;
  canTransitionKitchen: boolean;
  canReviewOrders: boolean;
  canCreateAssistedOrder: boolean;
  canHandoverOrders: boolean;
  canManageTables: boolean;
  canViewDeliveries: boolean;
  canManageDeliveries: boolean;
  canManageBranchStaff: boolean;
  canViewAudit: boolean;
  canManageBranchCatalog: boolean;
}

const OWNER_ROUTES = [
  "/owner/overview",
  "/owner/orders",
  "/owner/kitchen",
  "/owner/pickup",
  "/owner/deliveries",
  "/owner/tables",
  "/owner/pricing",
  "/owner/catalog",
  "/owner/categories",
  "/owner/offers",
  "/owner/gallery",
  "/owner/branches",
  "/owner/staff",
  "/owner/reports",
  "/owner/audit",
  "/owner/settings",
  "/owner/profile",
  // Legacy aliases retained during transition
  "/",
  "/orders",
  "/kitchen",
  "/kitchen/queue",
  "/kitchen/preparing",
  "/kitchen/ready",
  "/kitchen/history",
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
  "/staff/new",
  "/audit",
  "/settings",
  "/profile",
];

/**
 * Resolve Admin workspace, permissions, and allowed routes strictly from the
 * server-returned user role and active `staff_branch_memberships`.
 *
 * Fail-closed rule: legacy `users.role === "manager"` accounts without an active
 * explicit branch membership receive ZERO workspace access and land on `/access-pending`.
 * UI gating never replaces backend authorization.
 */
export function resolveAdminAccess(user: AuthUser): AdminAccessProfile {
  if (user.role === "owner") {
    const allPerms = new Set<string>([
      ...ROLE_BASE_PERMISSIONS.branch_manager,
      ...ROLE_BASE_PERMISSIONS.order_handover_staff,
      ...ROLE_BASE_PERMISSIONS.kitchen_staff,
      "owner.global",
    ]);
    return {
      isOwner: true,
      canViewAnalytics: true,
      requiresAccessResolution: false,
      workspaceKey: "owner",
      workspaceRoot: "/owner/overview",
      availableWorkspaces: ["owner", "manager", "operations", "kitchen"],
      activeRoles: new Set(["owner"]),
      permissions: allPerms,
      allowedBranchIds: null,
      defaultBranchId: user.branchId ?? null,
      allowedRoutes: new Set(OWNER_ROUTES),
      defaultRoute: "/owner/overview",
      canTransitionKitchen: true,
      canReviewOrders: true,
      canCreateAssistedOrder: true,
      canHandoverOrders: true,
      canManageTables: true,
      canViewDeliveries: true,
      canManageDeliveries: true,
      canManageBranchStaff: true,
      canViewAudit: true,
      canManageBranchCatalog: true,
    };
  }

  const activeMemberships = (user.memberships || []).filter(
    (m) => m.status === "active" && Boolean(m.branchId)
  );
  const activeRoles = new Set<string>();
  const permissions = new Set<string>();
  const branchSet = new Set<string>();

  for (const m of activeMemberships) {
    activeRoles.add(m.role);
    if (m.branchId) branchSet.add(m.branchId);
    const base = ROLE_BASE_PERMISSIONS[m.role];
    if (base) {
      for (const p of base) permissions.add(p);
    }
    const allowedExtras = GRANTABLE_EXTRAS[m.role];
    if (allowedExtras && Array.isArray(m.extraPermissions)) {
      for (const p of m.extraPermissions) {
        if (allowedExtras.has(p)) permissions.add(p);
      }
    }
  }

  // Strictly NO silent fallback for legacy `users.role === "manager"` without active membership.
  const hasActiveOperationalScope = activeMemberships.length > 0 && activeRoles.size > 0;
  if (!hasActiveOperationalScope) {
    return {
      isOwner: false,
      canViewAnalytics: false,
      requiresAccessResolution: true,
      workspaceKey: "unassigned",
      workspaceRoot: "/access-pending",
      availableWorkspaces: [],
      activeRoles: new Set(),
      permissions: new Set(),
      allowedBranchIds: [],
      defaultBranchId: null,
      allowedRoutes: new Set(["/access-pending"]),
      defaultRoute: "/access-pending",
      canTransitionKitchen: false,
      canReviewOrders: false,
      canCreateAssistedOrder: false,
      canHandoverOrders: false,
      canManageTables: false,
      canViewDeliveries: false,
      canManageDeliveries: false,
      canManageBranchStaff: false,
      canViewAudit: false,
      canManageBranchCatalog: false,
    };
  }

  const allowedBranchIds = [...branchSet];
  const availableWorkspaces: WorkspaceKey[] = [];
  const allowedRoutes = new Set<string>();

  if (activeRoles.has("branch_manager")) {
    availableWorkspaces.push("manager");
    for (const r of [
      "/manager/overview",
      "/manager/orders",
      "/manager/kitchen-monitor",
      "/manager/reservations",
      "/manager/tables",
      "/manager/deliveries",
      "/manager/pricing",
      "/manager/catalog",
      "/manager/staff",
      "/manager/audit",
      "/manager/profile",
      // Legacy aliases retained during transition
      "/orders",
      "/kitchen",
      "/pickup",
      "/deliveries",
      "/tables",
      "/branch-pricing",
      "/profile",
      "/settings",
    ]) {
      allowedRoutes.add(r);
    }
  }

  if (activeRoles.has("order_handover_staff")) {
    availableWorkspaces.push("operations");
    for (const r of [
      "/operations/orders",
      "/operations/new-order",
      "/operations/pickup",
      "/operations/tables",
      "/operations/profile",
      // Legacy aliases retained during transition
      "/orders",
      "/pickup",
      "/profile",
      "/settings",
    ]) {
      allowedRoutes.add(r);
    }
  }

  if (activeRoles.has("kitchen_staff")) {
    availableWorkspaces.push("kitchen");
    for (const r of [
      "/kitchen",
      "/kitchen/queue",
      "/kitchen/preparing",
      "/kitchen/ready",
      "/kitchen/history",
      "/profile",
      "/settings",
    ]) {
      allowedRoutes.add(r);
    }
  }

  const workspaceKey: WorkspaceKey = availableWorkspaces[0] ?? "unassigned";
  let defaultRoute = "/access-pending";
  if (workspaceKey === "manager") defaultRoute = "/manager/overview";
  else if (workspaceKey === "operations") defaultRoute = "/operations/orders";
  else if (workspaceKey === "kitchen") defaultRoute = "/kitchen/queue";

  return {
    isOwner: false,
    canViewAnalytics: false,
    requiresAccessResolution: false,
    workspaceKey,
    workspaceRoot: defaultRoute,
    availableWorkspaces,
    activeRoles,
    permissions,
    allowedBranchIds,
    defaultBranchId: allowedBranchIds[0] ?? null,
    allowedRoutes,
    defaultRoute,
    canTransitionKitchen: permissions.has("kitchen.transition"),
    canReviewOrders: permissions.has("orders.review"),
    canCreateAssistedOrder: permissions.has("orders.create_assisted"),
    canHandoverOrders: permissions.has("orders.handover"),
    canManageTables: permissions.has("tables.manage"),
    canViewDeliveries: permissions.has("deliveries.view"),
    canManageDeliveries: permissions.has("deliveries.manage"),
    canManageBranchStaff: permissions.has("staff.manage"),
    canViewAudit: permissions.has("audit.view"),
    canManageBranchCatalog: permissions.has("catalogue.manage"),
  };
}

export function canAccessWorkspace(
  access: AdminAccessProfile,
  workspace: Exclude<WorkspaceKey, "unassigned">
): boolean {
  if (access.requiresAccessResolution) return false;
  if (access.isOwner) return true;
  return access.availableWorkspaces.includes(workspace);
}

/**
 * Safely map a legacy top-level path (e.g. `/orders`, `/branch-pricing`) to the
 * authenticated user's server-resolved workspace route. Never inspects client query params.
 */
export function resolveLegacyRedirect(
  access: AdminAccessProfile,
  legacyPath: string
): string {
  if (access.requiresAccessResolution) return "/access-pending";
  const path = legacyPath.split("?")[0].replace(/\/+$/, "") || "/";

  if (access.isOwner) {
    switch (path) {
      case "/":
        return "/owner/overview";
      case "/orders":
        return "/owner/orders";
      case "/kitchen":
        return "/owner/kitchen";
      case "/pickup":
        return "/owner/pickup";
      case "/deliveries":
        return "/owner/deliveries";
      case "/tables":
        return "/owner/tables";
      case "/branch-pricing":
        return "/owner/pricing";
      case "/catalog":
        return "/owner/catalog";
      case "/categories":
        return "/owner/categories";
      case "/offers":
        return "/owner/offers";
      case "/gallery":
        return "/owner/gallery";
      case "/branches":
        return "/owner/branches";
      case "/staff":
        return "/owner/staff";
      case "/staff/new":
        return "/owner/staff?create=1";
      case "/audit":
        return "/owner/audit";
      case "/settings":
        return "/owner/settings";
      case "/profile":
        return "/owner/profile";
      default:
        return "/owner/overview";
    }
  }

  if (access.availableWorkspaces.includes("manager")) {
    switch (path) {
      case "/":
        return "/manager/overview";
      case "/orders":
        return "/manager/orders";
      case "/kitchen":
        return "/manager/kitchen-monitor";
      case "/tables":
        return "/manager/tables";
      case "/deliveries":
        return "/manager/deliveries";
      case "/branch-pricing":
        return "/manager/pricing";
      case "/catalog":
        return "/manager/catalog";
      case "/staff":
        return "/manager/staff";
      case "/audit":
        return "/manager/audit";
      case "/profile":
        return "/manager/profile";
      default:
        return access.defaultRoute;
    }
  }

  if (access.availableWorkspaces.includes("operations")) {
    switch (path) {
      case "/orders":
        return "/operations/orders";
      case "/pickup":
        return "/operations/pickup";
      case "/tables":
        return "/operations/tables";
      case "/profile":
        return "/operations/profile";
      default:
        return access.defaultRoute;
    }
  }

  if (access.availableWorkspaces.includes("kitchen")) {
    switch (path) {
      case "/kitchen":
        return "/kitchen/queue";
      default:
        return "/kitchen/queue";
    }
  }

  return "/access-pending";
}
