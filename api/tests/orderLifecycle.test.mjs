import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  ALLOWED_ORDER_TRANSITIONS,
  CANONICAL_ORDER_STATUSES,
  INITIAL_ORDER_STATUS,
  LEGACY_STATUS_MAP,
  evaluateOrderTransition,
  isCanonicalOrderStatus,
  isTerminalOrderStatus,
  mapLegacyStatus,
} from "../lib/orderLifecycle.mjs";
import { evaluateBranchAuthorization } from "../lib/permissions.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

test("B4.2: canonical V1 lifecycle allows only SUBMITTED -> ACCEPTED | REJECTED", () => {
  assert.deepEqual(CANONICAL_ORDER_STATUSES, ["SUBMITTED", "ACCEPTED", "REJECTED"]);
  assert.equal(INITIAL_ORDER_STATUS, "SUBMITTED");
  assert.equal(isCanonicalOrderStatus("SUBMITTED"), true);
  assert.equal(isCanonicalOrderStatus("ACCEPTED"), true);
  assert.equal(isCanonicalOrderStatus("REJECTED"), true);
  assert.equal(isCanonicalOrderStatus("ORDER_PLACED"), false);
  assert.equal(isCanonicalOrderStatus("CONFIRMED"), false);
  assert.equal(isCanonicalOrderStatus("DELIVERED"), false);
  assert.equal(isCanonicalOrderStatus("CANCELLED"), false);
  assert.equal(isTerminalOrderStatus("SUBMITTED"), false);
  assert.equal(isTerminalOrderStatus("ACCEPTED"), true);
  assert.equal(isTerminalOrderStatus("REJECTED"), true);

  for (const from of CANONICAL_ORDER_STATUSES) {
    for (const to of CANONICAL_ORDER_STATUSES) {
      const allowed = ALLOWED_ORDER_TRANSITIONS[from].has(to);
      const expected = from === "SUBMITTED" && (to === "ACCEPTED" || to === "REJECTED");
      assert.equal(allowed, expected, `${from} -> ${to}`);
    }
  }
});

test("B4.3: legacy status mapping converts all 7 pre-V1 statuses losslessly", () => {
  assert.equal(Object.keys(LEGACY_STATUS_MAP).length, 7);
  assert.equal(mapLegacyStatus("ORDER_PLACED"), "SUBMITTED");
  assert.equal(mapLegacyStatus("CONFIRMED"), "ACCEPTED");
  assert.equal(mapLegacyStatus("PREPARING"), "ACCEPTED");
  assert.equal(mapLegacyStatus("READY_FOR_PICKUP"), "ACCEPTED");
  assert.equal(mapLegacyStatus("OUT_FOR_DELIVERY"), "ACCEPTED");
  assert.equal(mapLegacyStatus("DELIVERED"), "ACCEPTED");
  assert.equal(mapLegacyStatus("CANCELLED"), "REJECTED");
  assert.equal(mapLegacyStatus("UNKNOWN"), null);
});

test("B4.4: evaluateOrderTransition enforces expected state, terminal lock, and rejection reason", () => {
  // Valid accept
  const acc = evaluateOrderTransition({
    currentStatus: "SUBMITTED",
    nextStatus: "ACCEPTED",
    expectedCurrentStatus: "SUBMITTED",
  });
  assert.equal(acc.allowed, true);
  assert.equal(acc.from, "SUBMITTED");
  assert.equal(acc.to, "ACCEPTED");

  // Reject without reason fails 400
  const noReason = evaluateOrderTransition({
    currentStatus: "SUBMITTED",
    nextStatus: "REJECTED",
    reason: "  ",
  });
  assert.equal(noReason.allowed, false);
  assert.equal(noReason.status, 400);
  assert.equal(noReason.code, "REJECTION_REASON_REQUIRED");

  // Valid reject with reason
  const rej = evaluateOrderTransition({
    currentStatus: "SUBMITTED",
    nextStatus: "REJECTED",
    expectedCurrentStatus: "SUBMITTED",
    reason: "Item out of stock",
  });
  assert.equal(rej.allowed, true);
  assert.equal(rej.reason, "Item out of stock");
  assert.ok(rej.customerMessage.includes("Item out of stock"));

  // Legacy arbitrary status target rejected 400
  const badTarget = evaluateOrderTransition({
    currentStatus: "SUBMITTED",
    nextStatus: "PREPARING",
  });
  assert.equal(badTarget.allowed, false);
  assert.equal(badTarget.status, 400);
  assert.equal(badTarget.code, "INVALID_ORDER_STATUS");

  // Expected-state conflict returns 409
  const stale = evaluateOrderTransition({
    currentStatus: "ACCEPTED",
    nextStatus: "REJECTED",
    expectedCurrentStatus: "SUBMITTED",
    reason: "Too late",
  });
  assert.equal(stale.allowed, false);
  assert.equal(stale.status, 409);
  assert.equal(stale.code, "ORDER_STATE_CONFLICT");

  // Terminal-state transition returns 409 (including duplicate ACCEPTED -> ACCEPTED)
  const dupAcc = evaluateOrderTransition({
    currentStatus: "ACCEPTED",
    nextStatus: "ACCEPTED",
  });
  assert.equal(dupAcc.allowed, false);
  assert.equal(dupAcc.status, 409);
  assert.equal(dupAcc.code, "ORDER_ALREADY_FINALIZED");

  const flipRej = evaluateOrderTransition({
    currentStatus: "REJECTED",
    nextStatus: "ACCEPTED",
  });
  assert.equal(flipRej.allowed, false);
  assert.equal(flipRej.status, 409);
  assert.equal(flipRej.code, "ORDER_ALREADY_FINALIZED");
});

test("B4.5: authorization enforces branch_manager review, handover opt-in, kitchen deny, and cross-branch deny", () => {
  const mgr = { id: "u_mgr", role: "manager", active: true };
  const mgrMems = [{ branchId: "thagarapuvalasa", role: "branch_manager", status: "active", extraPermissions: [] }];

  assert.equal(
    evaluateBranchAuthorization({
      user: mgr,
      memberships: mgrMems,
      targetBranchId: "thagarapuvalasa",
      requiredPermission: "orders.review",
    }).allowed,
    true
  );
  assert.equal(
    evaluateBranchAuthorization({
      user: mgr,
      memberships: mgrMems,
      targetBranchId: "sangivalasa",
      requiredPermission: "orders.review",
    }).status,
    403
  );

  // order_handover_staff denied by default, allowed only with explicit extraPermission
  assert.equal(
    evaluateBranchAuthorization({
      user: { id: "u_ho1", role: "manager", active: true },
      memberships: [{ branchId: "thagarapuvalasa", role: "order_handover_staff", status: "active", extraPermissions: [] }],
      targetBranchId: "thagarapuvalasa",
      requiredPermission: "orders.review",
    }).status,
    403
  );
  assert.equal(
    evaluateBranchAuthorization({
      user: { id: "u_ho2", role: "manager", active: true },
      memberships: [
        {
          branchId: "thagarapuvalasa",
          role: "order_handover_staff",
          status: "active",
          extraPermissions: ["orders.review"],
        },
      ],
      targetBranchId: "thagarapuvalasa",
      requiredPermission: "orders.review",
    }).allowed,
    true
  );

  // kitchen_staff denied accept/reject even with attempted extraPermission
  assert.equal(
    evaluateBranchAuthorization({
      user: { id: "u_kit", role: "manager", active: true },
      memberships: [
        {
          branchId: "thagarapuvalasa",
          role: "kitchen_staff",
          status: "active",
          extraPermissions: ["orders.review"],
        },
      ],
      targetBranchId: "thagarapuvalasa",
      requiredPermission: "orders.review",
    }).status,
    403
  );
});

test("B4.3, B4.4, B4.6 & B4.7: migration, rollback, concurrency locks, immutable audit, and privacy invariants", async () => {
  const mig = await fs.readFile(
    path.join(__dirname, "..", "db", "migrations", "004_canonical_order_lifecycle.sql"),
    "utf-8"
  );
  const rollback = await fs.readFile(
    path.join(__dirname, "..", "db", "migrations", "004_canonical_order_lifecycle.rollback.sql"),
    "utf-8"
  );
  const repo = await fs.readFile(
    path.join(__dirname, "..", "db", "orderLifecycleRepository.mjs"),
    "utf-8"
  );
  const server = await fs.readFile(path.join(__dirname, "..", "server.mjs"), "utf-8");

  // Additive migration preserves legacy_status & enforces canonical CHECK + RLS + immutable audit trigger
  assert.ok(mig.includes("ADD COLUMN IF NOT EXISTS legacy_status TEXT"));
  assert.ok(mig.includes("ADD COLUMN IF NOT EXISTS customer_id TEXT REFERENCES customers(id)"));
  assert.ok(mig.includes("CHECK (status IN ('SUBMITTED', 'ACCEPTED', 'REJECTED'))"));
  assert.ok(mig.includes("ALTER TABLE order_lifecycle_audit_logs ENABLE ROW LEVEL SECURITY;"));
  assert.ok(mig.includes("prevent_order_lifecycle_audit_mutation"));
  assert.ok(rollback.includes("legacy_status"));
  assert.ok(rollback.includes("ORDER_PLACED"));

  // Concurrency guards: row lock + conditional UPDATE + immutable audit log
  assert.ok(repo.includes("FOR UPDATE"));
  assert.ok(repo.includes("WHERE id = $1 AND status = $2"));
  assert.ok(repo.includes("INSERT INTO order_lifecycle_audit_logs"));

  // Server binds customerId from authenticated cookie only, redacts customerId/reviewedBy, routes transitions centrally
  assert.ok(server.includes("status: INITIAL_ORDER_STATUS"));
  assert.ok(server.includes("const customerSession = await readCustomerAuth(req);"));
  assert.ok(server.includes("customerId: _cid"));
  assert.ok(server.includes("reviewedBy: _rb"));
  assert.ok(server.includes('pathname === "/customer/orders"'));
  assert.ok(server.includes("transitionOrderStatus({"));
  assert.ok(!server.includes("ORDER_PLACED"));
});
