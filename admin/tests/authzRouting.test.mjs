import assert from "node:assert/strict";
import test from "node:test";
import {
  canAccessWorkspace,
  resolveAdminAccess,
  resolveLegacyRedirect,
} from "../src/lib/authz.ts";

test("B19-006: owner gets full routes, all workspaces, and analytics across all branches", () => {
  const access = resolveAdminAccess({
    id: "u1",
    name: "Owner",
    email: "owner@mfc.test",
    role: "owner",
    branchId: null,
    memberships: [],
  });
  assert.equal(access.isOwner, true);
  assert.equal(access.workspaceKey, "owner");
  assert.equal(access.canViewAnalytics, true);
  assert.equal(access.requiresAccessResolution, false);
  assert.equal(access.allowedBranchIds, null);
  assert.equal(access.defaultRoute, "/owner/overview");
  assert.equal(access.allowedRoutes.has("/owner/staff"), true);
  assert.equal(access.allowedRoutes.has("/owner/audit"), true);
  assert.equal(access.allowedRoutes.has("/owner/reports"), true);
  assert.equal(canAccessWorkspace(access, "kitchen"), true);
  assert.equal(resolveLegacyRedirect(access, "/branch-pricing"), "/owner/pricing");
});

test("B19-006: kitchen_staff membership routes directly to /kitchen/queue without orders/analytics", () => {
  const access = resolveAdminAccess({
    id: "u2",
    name: "Chef",
    email: "chef@mfc.test",
    role: "manager",
    branchId: "sangivalasa",
    memberships: [
      { id: "m1", branchId: "sangivalasa", role: "kitchen_staff", status: "active" },
    ],
  });
  assert.equal(access.workspaceKey, "kitchen");
  assert.equal(access.canViewAnalytics, false);
  assert.equal(access.canTransitionKitchen, true);
  assert.equal(access.canReviewOrders, false);
  assert.equal(access.defaultRoute, "/kitchen/queue");
  assert.equal(canAccessWorkspace(access, "kitchen"), true);
  assert.equal(canAccessWorkspace(access, "operations"), false);
  assert.equal(canAccessWorkspace(access, "manager"), false);
  assert.equal(canAccessWorkspace(access, "owner"), false);
  assert.deepEqual(access.allowedBranchIds, ["sangivalasa"]);
  assert.equal(resolveLegacyRedirect(access, "/kitchen"), "/kitchen/queue");
});

test("B19-006: order_handover_staff strictly preserves tables.view only, no deliveries, optional orders.review", () => {
  const base = resolveAdminAccess({
    id: "u3",
    name: "Desk",
    email: "desk@mfc.test",
    role: "manager",
    branchId: "sangivalasa",
    memberships: [
      { id: "m2", branchId: "sangivalasa", role: "order_handover_staff", status: "active" },
    ],
  });
  assert.equal(base.workspaceKey, "operations");
  assert.equal(base.defaultRoute, "/operations/orders");
  assert.equal(base.canCreateAssistedOrder, true);
  assert.equal(base.canHandoverOrders, true);
  assert.equal(base.canReviewOrders, false);
  assert.equal(base.canManageTables, false);
  assert.equal(base.canViewDeliveries, false);
  assert.equal(base.canManageDeliveries, false);
  assert.equal(base.allowedRoutes.has("/operations/new-order"), true);
  assert.equal(base.allowedRoutes.has("/operations/tables"), true);
  assert.equal(base.allowedRoutes.has("/deliveries"), false);
  assert.equal(canAccessWorkspace(base, "kitchen"), false);
  assert.equal(resolveLegacyRedirect(base, "/pickup"), "/operations/pickup");

  const withReview = resolveAdminAccess({
    id: "u3b",
    name: "Desk Senior",
    email: "desk2@mfc.test",
    role: "manager",
    branchId: "sangivalasa",
    memberships: [
      {
        id: "m2b",
        branchId: "sangivalasa",
        role: "order_handover_staff",
        status: "active",
        extraPermissions: ["orders.review", "tables.manage", "deliveries.manage"],
      },
    ],
  });
  assert.equal(withReview.canReviewOrders, true);
  // Disallowed extras must never escalate permissions
  assert.equal(withReview.canManageTables, false);
  assert.equal(withReview.canManageDeliveries, false);
});

test("B19-006: branch_manager gets manager workspace without kitchen.transition or owner global routes", () => {
  const access = resolveAdminAccess({
    id: "u4",
    name: "BM",
    email: "bm@mfc.test",
    role: "manager",
    branchId: "thagarapuvalasa",
    memberships: [
      { id: "m3", branchId: "thagarapuvalasa", role: "branch_manager", status: "active" },
    ],
  });
  assert.equal(access.workspaceKey, "manager");
  assert.equal(access.defaultRoute, "/manager/overview");
  assert.equal(access.canViewAnalytics, false);
  assert.equal(access.canTransitionKitchen, false);
  assert.equal(access.canManageBranchStaff, true);
  assert.equal(access.canManageBranchCatalog, true);
  assert.equal(access.canManageTables, true);
  assert.equal(access.canManageDeliveries, true);
  assert.equal(access.allowedRoutes.has("/manager/kitchen-monitor"), true);
  assert.equal(access.allowedRoutes.has("/manager/staff"), true);
  assert.equal(access.allowedRoutes.has("/manager/audit"), true);
  assert.equal(access.allowedRoutes.has("/owner/overview"), false);
  assert.equal(canAccessWorkspace(access, "owner"), false);
  assert.equal(canAccessWorkspace(access, "kitchen"), false);
  assert.equal(resolveLegacyRedirect(access, "/kitchen"), "/manager/kitchen-monitor");
});

test("B19-006: legacy manager without active branch membership FAILS CLOSED to /access-pending", () => {
  const legacy = resolveAdminAccess({
    id: "u-legacy",
    name: "Legacy Manager",
    email: "legacy@mfc.test",
    role: "manager",
    branchId: "sangivalasa",
    memberships: [],
  });
  assert.equal(legacy.requiresAccessResolution, true);
  assert.equal(legacy.workspaceKey, "unassigned");
  assert.equal(legacy.canViewAnalytics, false);
  assert.equal(legacy.defaultRoute, "/access-pending");
  assert.deepEqual([...legacy.allowedRoutes], ["/access-pending"]);
  assert.deepEqual(legacy.allowedBranchIds, []);
  assert.equal(canAccessWorkspace(legacy, "manager"), false);
  assert.equal(canAccessWorkspace(legacy, "owner"), false);
  assert.equal(resolveLegacyRedirect(legacy, "/orders"), "/access-pending");
});

test("B19-006: inactive/revoked memberships grant zero operational routes", () => {
  const access = resolveAdminAccess({
    id: "u5",
    name: "Revoked",
    email: "rev@mfc.test",
    role: "kitchen_staff",
    branchId: null,
    memberships: [
      { id: "m4", branchId: "sangivalasa", role: "branch_manager", status: "revoked" },
    ],
  });
  assert.equal(access.requiresAccessResolution, true);
  assert.equal(access.defaultRoute, "/access-pending");
  assert.equal(access.allowedRoutes.has("/deliveries"), false);
  assert.equal(access.allowedRoutes.has("/orders"), false);
  assert.deepEqual(access.allowedBranchIds, []);
});
