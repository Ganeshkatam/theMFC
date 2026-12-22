import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { resolveBranchScope } from "../db/analytics.mjs";
import { createStaffInvitation } from "../db/staffAuthzRepository.mjs";
import {
  ALL_PERMISSIONS,
  CANONICAL_ROLES,
  MEMBERSHIP_STATUSES,
  evaluateBranchAuthorization,
  getEffectivePermissions,
  hasPermission,
} from "../lib/permissions.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const API_DIR = path.join(__dirname, "..");

test("AUTHZ-001: resolveBranchScope fails closed for non-owner/non-manager roles and unauthenticated users", () => {
  assert.equal(resolveBranchScope(null, null).status, 401);
  assert.equal(resolveBranchScope({}, "thagarapuvalasa").status, 401);

  for (const deniedRole of [
    "branch_manager",
    "order_handover_staff",
    "kitchen_staff",
    "customer",
    "rider",
    "unknown_role",
  ]) {
    const res = resolveBranchScope(
      { id: "u1", role: deniedRole, branchId: "thagarapuvalasa" },
      "thagarapuvalasa"
    );
    assert.equal(res.status, 403, `Role '${deniedRole}' must be denied by resolveBranchScope`);
  }

  assert.deepEqual(resolveBranchScope({ role: "owner" }, null), { branchId: null });
  assert.deepEqual(resolveBranchScope({ role: "owner" }, "sangivalasa"), {
    branchId: "sangivalasa",
  });
  assert.deepEqual(
    resolveBranchScope({ role: "manager", branchId: "sangivalasa" }, "sangivalasa"),
    { branchId: "sangivalasa" }
  );
  assert.equal(
    resolveBranchScope({ role: "manager", branchId: "sangivalasa" }, "pydibhimavaram").status,
    403
  );
});

test("Batch 18: exhaustive role x permission x status x cross-branch authorization matrix", () => {
  const expectedGrants = {
    branch_manager: new Set([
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
    order_handover_staff: new Set([
      "branch.view",
      "orders.view",
      "orders.create_assisted",
      "orders.handover",
      "catalogue.view",
      "tables.view",
    ]),
    kitchen_staff: new Set([
      "branch.view",
      "kitchen.view",
      "kitchen.transition",
      "catalogue.view",
    ]),
  };

  for (const role of CANONICAL_ROLES) {
    const effective = getEffectivePermissions(role);
    assert.deepEqual([...effective].sort(), [...expectedGrants[role]].sort());

    for (const perm of ALL_PERMISSIONS) {
      const activeUser = { id: `u_${role}`, role: "manager", active: true };
      const ownBranch = evaluateBranchAuthorization({
        user: activeUser,
        memberships: [{ branchId: "b1", role, status: "active", extraPermissions: [] }],
        targetBranchId: "b1",
        requiredPermission: perm,
      });
      assert.equal(
        ownBranch.allowed,
        expectedGrants[role].has(perm),
        `${role} on own branch for ${perm}`
      );

      // Cross-branch must ALWAYS be denied
      const crossBranch = evaluateBranchAuthorization({
        user: activeUser,
        memberships: [{ branchId: "b1", role, status: "active", extraPermissions: [] }],
        targetBranchId: "b2",
        requiredPermission: perm,
      });
      assert.equal(crossBranch.allowed, false);
      assert.equal(crossBranch.status, 403);

      // Every non-active membership status must ALWAYS be denied
      for (const status of MEMBERSHIP_STATUSES) {
        if (status === "active") continue;
        assert.equal(hasPermission({ role, status }, perm), false);
        const denied = evaluateBranchAuthorization({
          user: activeUser,
          memberships: [{ branchId: "b1", role, status, extraPermissions: [] }],
          targetBranchId: "b1",
          requiredPermission: perm,
        });
        assert.equal(denied.allowed, false);
        assert.equal(denied.status, 403);
      }

      // Inactive user returns 401
      const inactive = evaluateBranchAuthorization({
        user: { id: "u_off", role: "owner", active: false },
        memberships: [],
        targetBranchId: "b1",
        requiredPermission: perm,
      });
      assert.equal(inactive.allowed, false);
      assert.equal(inactive.status, 401);
    }
  }

  // Strictly bounded extraPermissions: kitchen_staff cannot receive orders.review
  assert.equal(
    hasPermission(
      { role: "kitchen_staff", status: "active", extraPermissions: ["orders.review", "staff.manage"] },
      "orders.review"
    ),
    false
  );
  // order_handover_staff may explicitly opt in to orders.review only
  assert.equal(
    hasPermission(
      {
        role: "order_handover_staff",
        status: "active",
        extraPermissions: ["orders.review", "kitchen.transition"],
      },
      "orders.review"
    ),
    true
  );
  assert.equal(
    hasPermission(
      { role: "order_handover_staff", status: "active", extraPermissions: ["kitchen.transition"] },
      "kitchen.transition"
    ),
    false
  );
});

test("AUTHZ-002: non-owner cannot invite branch_manager accounts", async () => {
  const res = await createStaffInvitation({
    actor: { id: "bm_1", role: "manager", email: "bm@mfc.grkone.in" },
    name: "Peer BM",
    email: "peer@mfc.grkone.in",
    branchId: "b1",
    role: "branch_manager",
    tempPasswordHash: "scrypt:unused:unused",
  });
  assert.equal(res.forbidden, "role_escalation");
});

test("AUTHZ-002, AUTHZ-003, AUTHZ-004 & AUTHZ-005: server.mjs and staffAuthzRepository security invariants", async () => {
  const serverSrc = await fs.readFile(path.join(API_DIR, "server.mjs"), "utf-8");
  const staffSrc = await fs.readFile(
    path.join(API_DIR, "db", "staffAuthzRepository.mjs"),
    "utf-8"
  );

  // AUTHZ-005: requireCustomerCsrf & getClientIp must be declared BEFORE every single call site
  const csrfDeclIdx = serverSrc.indexOf("const requireCustomerCsrf =");
  assert.ok(csrfDeclIdx > 0, "requireCustomerCsrf must be declared");
  let callIdx = serverSrc.indexOf("requireCustomerCsrf(");
  while (callIdx !== -1) {
    assert.ok(
      callIdx > csrfDeclIdx,
      `requireCustomerCsrf called at index ${callIdx} BEFORE declaration at ${csrfDeclIdx}`
    );
    callIdx = serverSrc.indexOf("requireCustomerCsrf(", callIdx + 1);
  }

  const ipDeclIdx = serverSrc.indexOf("const getClientIp =");
  assert.ok(ipDeclIdx > 0, "getClientIp must be declared");
  let ipCallIdx = serverSrc.indexOf("getClientIp(");
  while (ipCallIdx !== -1) {
    assert.ok(
      ipCallIdx > ipDeclIdx,
      `getClientIp called at index ${ipCallIdx} BEFORE declaration at ${ipDeclIdx}`
    );
    ipCallIdx = serverSrc.indexOf("getClientIp(", ipCallIdx + 1);
  }

  // AUTHZ-004: invitation acceptance is rate-limited
  assert.match(serverSrc, /\/auth\/invitations\/accept[\s\S]{0,250}staffLoginLimiter\.consume/);

  // AUTHZ-003: verification-code issuance enforces CSRF for customer cookie sessions
  assert.match(
    serverSrc,
    /verification-code[\s\S]{0,1200}readCustomerAuth\(req\)[\s\S]{0,300}requireCustomerCsrf\(customerSession\)/
  );

  // AUTHZ-002: acceptStaffInvitation locks user row, rejects owner, and never overwrites active password
  assert.match(staffSrc, /SELECT id, role, active FROM users WHERE id = \$1 FOR UPDATE/);
  assert.match(staffSrc, /userRes\.rows\[0\]\.role === "owner"/);
  assert.match(staffSrc, /if \(!userRes\.rows\[0\]\.active\)/);
  assert.match(staffSrc, /forbidden: "owner_target"/);
  assert.match(staffSrc, /forbidden: "self_escalation"/);
});
