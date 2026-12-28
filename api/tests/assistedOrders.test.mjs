import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { evaluateBranchAuthorization, hasPermission } from "../lib/permissions.mjs";

const serverSrc = fs.readFileSync(new URL("../server.mjs", import.meta.url), "utf8");
const repoSrc = fs.readFileSync(new URL("../db/repository.mjs", import.meta.url), "utf8");

test("assisted order endpoint enforces orders.create_assisted strictly", () => {
  assert.match(serverSrc, /\/orders\\\/assisted\$/);
  assert.match(serverSrc, /authorizeBranch\(branchId,\s*"orders\.create_assisted"\)/);
  assert.match(serverSrc, /allowStaffAssisted:\s*true/);
  assert.match(serverSrc, /ASSISTED_ORDER_CREATED/);
  assert.match(serverSrc, /IDEMPOTENCY_KEY_CONFLICT/);
  assert.match(serverSrc, /resolveEffectiveLinePrice/);
});

test("public createOrder continues rejecting unauthenticated callers without allowStaffAssisted", () => {
  assert.match(repoSrc, /if \(!hasCustomerId && !allowStaffAssisted\)/);
  assert.match(repoSrc, /CUSTOMER_AUTH_REQUIRED/);
  assert.match(repoSrc, /STAFF_AUTH_REQUIRED/);
  assert.match(repoSrc, /staff_assisted_order/);
});

test("permissions model keeps order_handover_staff strictly bounded", () => {
  assert.equal(
    hasPermission({ role: "order_handover_staff", status: "active" }, "orders.create_assisted"),
    true
  );
  assert.equal(
    hasPermission({ role: "order_handover_staff", status: "active" }, "tables.view"),
    true
  );
  assert.equal(
    hasPermission({ role: "order_handover_staff", status: "active" }, "tables.manage"),
    false
  );
  assert.equal(
    hasPermission({ role: "order_handover_staff", status: "active" }, "deliveries.view"),
    false
  );
  assert.equal(
    hasPermission({ role: "order_handover_staff", status: "active" }, "deliveries.manage"),
    false
  );
  assert.equal(
    hasPermission({ role: "order_handover_staff", status: "active" }, "orders.review"),
    false
  );
  assert.equal(
    hasPermission(
      { role: "order_handover_staff", status: "active", extraPermissions: ["orders.review"] },
      "orders.review"
    ),
    true
  );
  // Disallowed extras must never escalate order_handover_staff
  assert.equal(
    hasPermission(
      {
        role: "order_handover_staff",
        status: "active",
        extraPermissions: ["tables.manage", "deliveries.manage", "kitchen.transition"],
      },
      "tables.manage"
    ),
    false
  );
});

test("kitchen_staff and branch_manager cannot place assisted orders by default and isolate branches", () => {
  const kitchenDecision = evaluateBranchAuthorization({
    user: { id: "k1", role: "manager", active: true },
    memberships: [{ branchId: "sangivalasa", role: "kitchen_staff", status: "active" }],
    targetBranchId: "sangivalasa",
    requiredPermission: "orders.create_assisted",
  });
  assert.equal(kitchenDecision.allowed, false);
  assert.equal(kitchenDecision.status, 403);

  const crossBranch = evaluateBranchAuthorization({
    user: { id: "o1", role: "manager", active: true },
    memberships: [{ branchId: "sangivalasa", role: "order_handover_staff", status: "active" }],
    targetBranchId: "thagarapuvalasa",
    requiredPermission: "orders.create_assisted",
  });
  assert.equal(crossBranch.allowed, false);
  assert.equal(crossBranch.status, 403);

  const legacyManager = evaluateBranchAuthorization({
    user: { id: "lm1", role: "manager", active: true },
    memberships: [],
    targetBranchId: "sangivalasa",
    requiredPermission: "orders.view",
  });
  assert.equal(legacyManager.allowed, false);
  assert.equal(legacyManager.status, 403);
});

test("authorizeLegacyBranchOp no longer silently falls back to resolveBranchScope for unassigned legacy managers", () => {
  const start = serverSrc.indexOf("const authorizeLegacyBranchOp");
  const end = serverSrc.indexOf("if (req.method === \"PATCH\" && pathname === \"/branches\")");
  assert.ok(start > -1 && end > start);
  const block = serverSrc.slice(start, end);
  assert.doesNotMatch(block, /resolveBranchScope\(/);
  assert.match(block, /evaluateBranchAuthorization\(/);
});
