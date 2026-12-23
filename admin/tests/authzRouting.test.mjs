import assert from "node:assert/strict";
import test from "node:test";
import { resolveAdminAccess } from "../src/lib/authz.ts";

test("B19-006: owner gets full routes and analytics across all branches", () => {
  const access = resolveAdminAccess({
    id: "u1",
    name: "Owner",
    email: "owner@mfc.test",
    role: "owner",
    branchId: null,
    memberships: [],
  });
  assert.equal(access.isOwner, true);
  assert.equal(access.canViewAnalytics, true);
  assert.equal(access.allowedBranchIds, null);
  assert.equal(access.defaultRoute, "/");
  assert.equal(access.allowedRoutes.has("/staff"), true);
  assert.equal(access.allowedRoutes.has("/audit"), true);
});

test("B19-006: kitchen_staff membership routes directly to /kitchen without analytics access", () => {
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
  assert.equal(access.canViewAnalytics, false);
  assert.equal(access.defaultRoute, "/kitchen");
  assert.deepEqual([...access.allowedRoutes], ["/kitchen"]);
  assert.deepEqual(access.allowedBranchIds, ["sangivalasa"]);
});

test("B19-006: order_handover_staff routes to /orders (no analytics, no kitchen, no deliveries)", () => {
  const access = resolveAdminAccess({
    id: "u3",
    name: "Desk",
    email: "desk@mfc.test",
    role: "manager",
    branchId: "pydibhimavaram",
    memberships: [
      { id: "m2", branchId: "pydibhimavaram", role: "order_handover_staff", status: "active" },
    ],
  });
  assert.equal(access.canViewAnalytics, false);
  assert.equal(access.defaultRoute, "/orders");
  assert.equal(access.allowedRoutes.has("/pickup"), true);
  assert.equal(access.allowedRoutes.has("/kitchen"), false);
  assert.equal(access.allowedRoutes.has("/deliveries"), false);
  assert.equal(access.allowedRoutes.has("/"), false);
});

test("B19-006: branch_manager gets branch ops routes without owner global routes or analytics", () => {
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
  assert.equal(access.canViewAnalytics, false);
  assert.equal(access.defaultRoute, "/orders");
  assert.equal(access.allowedRoutes.has("/branch-pricing"), true);
  assert.equal(access.allowedRoutes.has("/tables"), true);
  assert.equal(access.allowedRoutes.has("/deliveries"), true);
  assert.equal(access.allowedRoutes.has("/staff"), false);
  assert.equal(access.allowedRoutes.has("/catalog"), false);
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
  assert.equal(access.allowedRoutes.has("/deliveries"), false);
  assert.equal(access.allowedRoutes.has("/orders"), false);
  assert.deepEqual(access.allowedBranchIds, []);
});
