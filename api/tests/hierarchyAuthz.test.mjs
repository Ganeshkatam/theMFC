import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { evaluateBranchAuthorization, hasPermission } from "../lib/permissions.mjs";

const serverSrc = fs.readFileSync(new URL("../server.mjs", import.meta.url), "utf8");

test("Hierarchy: owner retains global access across V1 participating branches", () => {
  for (const branchId of ["thagarapuvalasa", "sangivalasa"]) {
    const decision = evaluateBranchAuthorization({
      user: { id: "owner-1", role: "owner", active: true },
      memberships: [],
      targetBranchId: branchId,
      requiredPermission: "orders.review",
    });
    assert.equal(decision.allowed, true);
    assert.equal(decision.scope, "owner");
  }
});

test("Hierarchy: branch_manager is scoped strictly to assigned branch and does not inherit kitchen.transition", () => {
  const assigned = evaluateBranchAuthorization({
    user: { id: "bm-1", role: "manager", active: true },
    memberships: [{ branchId: "thagarapuvalasa", role: "branch_manager", status: "active" }],
    targetBranchId: "thagarapuvalasa",
    requiredPermission: "orders.review",
  });
  assert.equal(assigned.allowed, true);

  const forgedBranch = evaluateBranchAuthorization({
    user: { id: "bm-1", role: "manager", active: true },
    memberships: [{ branchId: "thagarapuvalasa", role: "branch_manager", status: "active" }],
    targetBranchId: "sangivalasa",
    requiredPermission: "orders.review",
  });
  assert.equal(forgedBranch.allowed, false);
  assert.equal(forgedBranch.status, 403);

  const kitchenTransition = evaluateBranchAuthorization({
    user: { id: "bm-1", role: "manager", active: true },
    memberships: [{ branchId: "thagarapuvalasa", role: "branch_manager", status: "active" }],
    targetBranchId: "thagarapuvalasa",
    requiredPermission: "kitchen.transition",
  });
  assert.equal(kitchenTransition.allowed, false);
  assert.equal(kitchenTransition.status, 403);
});

test("Hierarchy: operations staff cannot manage tables, manage deliveries, or review orders without explicit grant", () => {
  const mem = { branchId: "thagarapuvalasa", role: "order_handover_staff", status: "active" };
  assert.equal(hasPermission(mem, "tables.view"), true);
  assert.equal(hasPermission(mem, "tables.manage"), false);
  assert.equal(hasPermission(mem, "deliveries.view"), false);
  assert.equal(hasPermission(mem, "deliveries.manage"), false);
  assert.equal(hasPermission(mem, "orders.handover"), true);
  assert.equal(hasPermission(mem, "orders.create_assisted"), true);
  assert.equal(hasPermission(mem, "orders.review"), false);
  assert.equal(hasPermission({ ...mem, extraPermissions: ["orders.review"] }, "orders.review"), true);
});

test("Hierarchy: kitchen staff can transition tickets only, never accept/reject orders", () => {
  const mem = { branchId: "sangivalasa", role: "kitchen_staff", status: "active" };
  assert.equal(hasPermission(mem, "kitchen.view"), true);
  assert.equal(hasPermission(mem, "kitchen.transition"), true);
  assert.equal(hasPermission(mem, "orders.review"), false);
  assert.equal(hasPermission(mem, "orders.create_assisted"), false);
  assert.equal(hasPermission(mem, "staff.manage"), false);
});

test("Hierarchy: legacy unassigned manager fails closed across all protected routes", () => {
  const decision = evaluateBranchAuthorization({
    user: { id: "legacy-1", role: "manager", active: true },
    memberships: [],
    targetBranchId: "thagarapuvalasa",
    requiredPermission: "orders.view",
  });
  assert.equal(decision.allowed, false);
  assert.equal(decision.status, 403);

  // Analytics endpoints reuse authorizeLegacyBranchOp with audit.view
  assert.match(serverSrc, /ANALYTICS_HANDLERS\[pathname\][\s\S]{0,180}authorizeLegacyBranchOp\(/);
});

test("Hierarchy: V1 excludes Pydibhimavaram and legacy AdminWorkspace.tsx is absent", () => {
  assert.equal(fs.existsSync(new URL("../../admin/src/components/AdminWorkspace.tsx", import.meta.url)), false);
  assert.doesNotMatch(serverSrc, /pydibhimavaram/i);
});
