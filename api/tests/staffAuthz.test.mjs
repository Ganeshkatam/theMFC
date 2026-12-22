import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  ALL_PERMISSIONS,
  CANONICAL_ROLES,
  evaluateBranchAuthorization,
  hasPermission,
  isValidMembershipStatus,
  isValidOperationalRole,
  sanitizeExtraPermissions,
} from "../lib/permissions.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

test("B2.1: exactly 3 canonical operational roles exist with no unintended inheritance", () => {
  assert.deepEqual(CANONICAL_ROLES, [
    "branch_manager",
    "order_handover_staff",
    "kitchen_staff",
  ]);
  assert.equal(isValidOperationalRole("branch_manager"), true);
  assert.equal(isValidOperationalRole("order_handover_staff"), true);
  assert.equal(isValidOperationalRole("kitchen_staff"), true);
  assert.equal(isValidOperationalRole("super_admin"), false);
  assert.equal(isValidOperationalRole("handover_staff"), false);

  // branch_manager must NOT inherit kitchen.transition
  assert.equal(
    hasPermission({ role: "branch_manager", status: "active" }, "orders.review"),
    true
  );
  assert.equal(
    hasPermission({ role: "branch_manager", status: "active" }, "staff.manage"),
    true
  );
  assert.equal(
    hasPermission({ role: "branch_manager", status: "active" }, "kitchen.transition"),
    false
  );

  // kitchen_staff must NOT accept/reject or confirm handover
  assert.equal(
    hasPermission({ role: "kitchen_staff", status: "active" }, "kitchen.transition"),
    true
  );
  assert.equal(
    hasPermission({ role: "kitchen_staff", status: "active" }, "orders.review"),
    false
  );
  assert.equal(
    hasPermission({ role: "kitchen_staff", status: "active" }, "orders.handover"),
    false
  );

  // order_handover_staff only gets orders.review when explicitly granted
  assert.equal(
    hasPermission({ role: "order_handover_staff", status: "active" }, "orders.handover"),
    true
  );
  assert.equal(
    hasPermission({ role: "order_handover_staff", status: "active" }, "orders.review"),
    false
  );
  assert.equal(
    hasPermission(
      {
        role: "order_handover_staff",
        status: "active",
        extraPermissions: ["orders.review"],
      },
      "orders.review"
    ),
    true
  );

  // Privilege escalation via extraPermissions is stripped
  assert.deepEqual(sanitizeExtraPermissions("kitchen_staff", ["staff.manage", "orders.review"]), []);
  assert.deepEqual(sanitizeExtraPermissions("branch_manager", ["kitchen.transition"]), []);
  assert.deepEqual(
    sanitizeExtraPermissions("order_handover_staff", ["orders.review", "staff.manage"]),
    ["orders.review"]
  );
});

test("B2.2 & B2.3: invalid membership states (invited/suspended/revoked) deny every permission", () => {
  for (const status of ["invited", "suspended", "revoked"]) {
    assert.equal(isValidMembershipStatus(status), true);
    for (const role of CANONICAL_ROLES) {
      for (const perm of ALL_PERMISSIONS) {
        assert.equal(hasPermission({ role, status }, perm), false);
      }
    }
  }
  assert.equal(isValidMembershipStatus("deleted"), false);
});

test("B2.3: evaluateBranchAuthorization blocks unauthenticated, cross-branch, and missing-permission requests", () => {
  // Unauthenticated / inactive
  assert.equal(
    evaluateBranchAuthorization({
      user: null,
      memberships: [],
      targetBranchId: "thagarapuvalasa",
      requiredPermission: "orders.view",
    }).status,
    401
  );

  const staffUser = { id: "u1", role: "manager", active: true };
  const memberships = [
    {
      branchId: "thagarapuvalasa",
      role: "kitchen_staff",
      status: "active",
      extraPermissions: [],
    },
  ];

  // Allowed on assigned branch for kitchen permission
  assert.equal(
    evaluateBranchAuthorization({
      user: staffUser,
      memberships,
      targetBranchId: "thagarapuvalasa",
      requiredPermission: "kitchen.transition",
    }).allowed,
    true
  );

  // Cross-branch denied
  const cross = evaluateBranchAuthorization({
    user: staffUser,
    memberships,
    targetBranchId: "sangivalasa",
    requiredPermission: "kitchen.transition",
  });
  assert.equal(cross.allowed, false);
  assert.equal(cross.status, 403);

  // Privilege escalation denied on same branch
  const esc = evaluateBranchAuthorization({
    user: staffUser,
    memberships,
    targetBranchId: "thagarapuvalasa",
    requiredPermission: "staff.manage",
  });
  assert.equal(esc.allowed, false);
  assert.equal(esc.status, 403);

  // Existing central owner remains functional
  assert.equal(
    evaluateBranchAuthorization({
      user: { id: "owner1", role: "owner", active: true },
      memberships: [],
      targetBranchId: "sangivalasa",
      requiredPermission: "staff.manage",
    }).allowed,
    true
  );
});

test("B2.2, B2.6 & B2.7: schema enforces FK, UNIQUE, RLS, append-only audit trigger, and session invalidation", async () => {
  const schema = await fs.readFile(path.join(__dirname, "..", "db", "schema.sql"), "utf-8");
  const repo = await fs.readFile(
    path.join(__dirname, "..", "db", "staffAuthzRepository.mjs"),
    "utf-8"
  );

  for (const tbl of [
    "staff_branch_memberships",
    "staff_invitations",
    "authorization_audit_logs",
  ]) {
    assert.ok(schema.includes(`CREATE TABLE IF NOT EXISTS ${tbl}`), `Missing ${tbl}`);
    assert.ok(schema.includes(`ALTER TABLE ${tbl} ENABLE ROW LEVEL SECURITY;`), `RLS missing on ${tbl}`);
  }
  assert.ok(schema.includes("UNIQUE (user_id, branch_id)"));
  assert.ok(schema.includes("prevent_authz_audit_mutation"));
  assert.ok(schema.includes("BEFORE UPDATE OR DELETE ON authorization_audit_logs"));

  // Concurrency guard + session invalidation
  assert.ok(repo.includes("FOR UPDATE"));
  assert.ok(repo.includes("DELETE FROM sessions WHERE user_id = $1"));
});
