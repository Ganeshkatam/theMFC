import test from "node:test";
import assert from "node:assert/strict";
import {
  canAssignOrReassign,
  computeDeliveryMetrics,
  countAssignedActiveDeliveries,
  filterDeliveries,
  getRiderInitials,
  resolveDeliveryPermissions,
} from "../src/features/deliveries/deliveryTypes.ts";

test("computeDeliveryMetrics accurately separates active, queued, online, offline and deduplicates riders", () => {
  const metrics = computeDeliveryMetrics(
    [
      { status: "UNASSIGNED" },
      { status: "ASSIGNED" },
      { status: "ACCEPTED" },
      { status: "PICKED_UP" },
      { status: "DELIVERED" },
      { status: "CANCELLED" },
    ],
    [
      { id: "r1", status: "active", available: true },
      { id: "r1", status: "active", available: false }, // duplicate membership in another branch
      { id: "r2", status: "active", available: false },
      { id: "r3", status: "suspended", available: true }, // suspended must never count as online
    ]
  );

  assert.deepEqual(metrics, {
    activeDeliveries: 3,
    queuedOrders: 1,
    totalRiders: 3,
    onlineRiders: 1,
    offlineRiders: 2,
    inactiveRiders: 1,
  });
});

test("countAssignedActiveDeliveries counts only active non-delivered orders scoped per branch+rider", () => {
  const map = countAssignedActiveDeliveries([
    { branchId: "thagarapuvalasa", currentRiderId: "r1", status: "ASSIGNED" },
    { branchId: "thagarapuvalasa", currentRiderId: "r1", status: "PICKED_UP" },
    { branchId: "thagarapuvalasa", currentRiderId: "r1", status: "DELIVERED" },
    { branchId: "sangivalasa", currentRiderId: "r1", status: "ACCEPTED" },
    { branchId: "sangivalasa", currentRiderId: null, status: "UNASSIGNED" },
  ]);

  assert.equal(map.get("thagarapuvalasa:r1"), 2);
  assert.equal(map.get("sangivalasa:r1"), 1);
});

test("canAssignOrReassign mirrors backend workflow rules", () => {
  assert.equal(canAssignOrReassign("UNASSIGNED"), true);
  assert.equal(canAssignOrReassign("ASSIGNED"), true);
  assert.equal(canAssignOrReassign("ACCEPTED"), true);
  assert.equal(canAssignOrReassign("PICKED_UP"), false);
  assert.equal(canAssignOrReassign("DELIVERED"), false);
  assert.equal(canAssignOrReassign("CANCELLED"), false);
});

test("filterDeliveries live includes queued and active only", () => {
  const rows = [
    { status: "UNASSIGNED" },
    { status: "ASSIGNED" },
    { status: "PICKED_UP" },
    { status: "DELIVERED" },
    { status: "CANCELLED" },
  ];
  assert.equal(filterDeliveries(rows, "live").length, 3);
  assert.equal(filterDeliveries(rows, "UNASSIGNED").length, 1);
  assert.equal(filterDeliveries(rows, "all").length, 5);
});

test("getRiderInitials formats single and multi-word names", () => {
  assert.equal(getRiderInitials("ganesh katam"), "GK");
  assert.equal(getRiderInitials("Ravi"), "RA");
  assert.equal(getRiderInitials(""), "R");
});

test("resolveDeliveryPermissions grants management to owner and branch_manager only", () => {
  assert.deepEqual(resolveDeliveryPermissions({ role: "owner", memberships: [] }), {
    canManageRiders: true,
    canAssignDeliveries: true,
    canManageDeliverySettings: true,
  });
  assert.deepEqual(
    resolveDeliveryPermissions({
      role: "branch_manager",
      memberships: [{ id: "m1", branchId: "sangivalasa", role: "branch_manager", status: "active" }],
    }),
    {
      canManageRiders: true,
      canAssignDeliveries: true,
      canManageDeliverySettings: true,
    }
  );
  assert.deepEqual(
    resolveDeliveryPermissions({
      role: "kitchen_staff",
      memberships: [{ id: "m2", branchId: "sangivalasa", role: "kitchen_staff", status: "active" }],
    }),
    {
      canManageRiders: false,
      canAssignDeliveries: false,
      canManageDeliverySettings: false,
    }
  );
});
