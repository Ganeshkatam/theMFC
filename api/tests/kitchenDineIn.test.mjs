import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  ALLOWED_KITCHEN_TRANSITIONS,
  INITIAL_KITCHEN_STATUS,
  KITCHEN_TICKET_STATUSES,
  evaluateKitchenTransition,
  isValidKitchenStatus,
} from "../lib/kitchenWorkflow.mjs";
import {
  evaluateBranchAuthorization,
  hasPermission,
} from "../lib/permissions.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

test("B5.5: kitchen workflow enforces strict QUEUED -> IN_PREPARATION -> READY sequence and terminal CANCELLED", () => {
  assert.deepEqual(KITCHEN_TICKET_STATUSES, [
    "QUEUED",
    "IN_PREPARATION",
    "READY",
    "CANCELLED",
  ]);
  assert.equal(INITIAL_KITCHEN_STATUS, "QUEUED");
  assert.equal(isValidKitchenStatus("QUEUED"), true);
  assert.equal(isValidKitchenStatus("IN_PREPARATION"), true);
  assert.equal(isValidKitchenStatus("READY"), true);
  assert.equal(isValidKitchenStatus("CANCELLED"), true);
  assert.equal(isValidKitchenStatus("ACCEPTED"), false);
  assert.equal(isValidKitchenStatus("DELIVERED"), false);

  // Exhaustive 4x4 matrix (CANCELLED is terminal and only triggered by whole-order rejection)
  for (const from of KITCHEN_TICKET_STATUSES) {
    for (const to of KITCHEN_TICKET_STATUSES) {
      const expected =
        (from === "QUEUED" && to === "IN_PREPARATION") ||
        (from === "IN_PREPARATION" && to === "READY");
      assert.equal(ALLOWED_KITCHEN_TRANSITIONS[from].has(to), expected, `${from} -> ${to}`);
    }
  }

  // Valid transitions
  assert.equal(
    evaluateKitchenTransition({
      currentStatus: "QUEUED",
      nextStatus: "IN_PREPARATION",
      expectedCurrentStatus: "QUEUED",
    }).allowed,
    true
  );
  assert.equal(
    evaluateKitchenTransition({
      currentStatus: "IN_PREPARATION",
      nextStatus: "READY",
      expectedCurrentStatus: "IN_PREPARATION",
    }).allowed,
    true
  );

  // Skip jump QUEUED -> READY rejected 409
  const skip = evaluateKitchenTransition({
    currentStatus: "QUEUED",
    nextStatus: "READY",
  });
  assert.equal(skip.allowed, false);
  assert.equal(skip.status, 409);
  assert.equal(skip.code, "INVALID_KITCHEN_TRANSITION");

  // Backward transition rejected 409
  const back = evaluateKitchenTransition({
    currentStatus: "IN_PREPARATION",
    nextStatus: "QUEUED",
  });
  assert.equal(back.allowed, false);
  assert.equal(back.status, 409);

  // Expected-state mismatch rejected 409 (concurrent transition guard)
  const conflict = evaluateKitchenTransition({
    currentStatus: "IN_PREPARATION",
    nextStatus: "READY",
    expectedCurrentStatus: "QUEUED",
  });
  assert.equal(conflict.allowed, false);
  assert.equal(conflict.status, 409);
  assert.equal(conflict.code, "KITCHEN_STATE_CONFLICT");

  // Terminal READY lock
  const done = evaluateKitchenTransition({
    currentStatus: "READY",
    nextStatus: "READY",
  });
  assert.equal(done.allowed, false);
  assert.equal(done.status, 409);
  assert.equal(done.code, "TICKET_ALREADY_READY");

  // Order status rejected as invalid kitchen status
  const orderState = evaluateKitchenTransition({
    currentStatus: "QUEUED",
    nextStatus: "ACCEPTED",
  });
  assert.equal(orderState.allowed, false);
  assert.equal(orderState.status, 400);
  assert.equal(orderState.code, "INVALID_KITCHEN_STATUS");
});

test("B5.6: kitchen and table authorization enforces role separation and cross-branch isolation", () => {
  // branch_manager: kitchen oversight (view) + table management, NO kitchen.transition
  assert.equal(hasPermission({ role: "branch_manager", status: "active" }, "kitchen.view"), true);
  assert.equal(hasPermission({ role: "branch_manager", status: "active" }, "kitchen.transition"), false);
  assert.equal(hasPermission({ role: "branch_manager", status: "active" }, "tables.view"), true);
  assert.equal(hasPermission({ role: "branch_manager", status: "active" }, "tables.manage"), true);

  // kitchen_staff: queue & transition, NO orders.review, NO tables.manage
  assert.equal(hasPermission({ role: "kitchen_staff", status: "active" }, "kitchen.view"), true);
  assert.equal(hasPermission({ role: "kitchen_staff", status: "active" }, "kitchen.transition"), true);
  assert.equal(hasPermission({ role: "kitchen_staff", status: "active" }, "orders.review"), false);
  assert.equal(hasPermission({ role: "kitchen_staff", status: "active" }, "tables.manage"), false);

  // order_handover_staff: NO kitchen view or transition
  assert.equal(hasPermission({ role: "order_handover_staff", status: "active" }, "kitchen.view"), false);
  assert.equal(hasPermission({ role: "order_handover_staff", status: "active" }, "kitchen.transition"), false);
  assert.equal(hasPermission({ role: "order_handover_staff", status: "active" }, "tables.manage"), false);
  assert.equal(hasPermission({ role: "order_handover_staff", status: "active" }, "tables.view"), true);

  // Cross-branch isolation for kitchen_staff and branch_manager
  const kitUser = { id: "u_k1", role: "manager", active: true };
  const kitMems = [{ branchId: "thagarapuvalasa", role: "kitchen_staff", status: "active", extraPermissions: [] }];
  assert.equal(
    evaluateBranchAuthorization({
      user: kitUser,
      memberships: kitMems,
      targetBranchId: "thagarapuvalasa",
      requiredPermission: "kitchen.transition",
    }).allowed,
    true
  );
  assert.equal(
    evaluateBranchAuthorization({
      user: kitUser,
      memberships: kitMems,
      targetBranchId: "sangivalasa",
      requiredPermission: "kitchen.transition",
    }).status,
    403
  );
  assert.equal(
    evaluateBranchAuthorization({
      user: { id: "u_m1", role: "manager", active: true },
      memberships: [{ branchId: "thagarapuvalasa", role: "branch_manager", status: "active", extraPermissions: [] }],
      targetBranchId: "sangivalasa",
      requiredPermission: "tables.manage",
    }).status,
    403
  );
});

test("B5.2–B5.7: migration, duplicate prevention, atomic acceptance ticket, closed-session guard, and immutable events", async () => {
  const mig = await fs.readFile(
    path.join(__dirname, "..", "db", "migrations", "005_kitchen_and_dine_in.sql"),
    "utf-8"
  );
  const rollback = await fs.readFile(
    path.join(__dirname, "..", "db", "migrations", "005_kitchen_and_dine_in.rollback.sql"),
    "utf-8"
  );
  const kdRepo = await fs.readFile(
    path.join(__dirname, "..", "db", "kitchenDineInRepository.mjs"),
    "utf-8"
  );
  const olRepo = await fs.readFile(
    path.join(__dirname, "..", "db", "orderLifecycleRepository.mjs"),
    "utf-8"
  );
  const mainRepo = await fs.readFile(
    path.join(__dirname, "..", "db", "repository.mjs"),
    "utf-8"
  );

  // Tables + RLS
  for (const tbl of [
    "dining_tables",
    "dine_in_sessions",
    "kitchen_tickets",
    "kitchen_ticket_items",
    "kitchen_ticket_events",
  ]) {
    assert.ok(mig.includes(`CREATE TABLE IF NOT EXISTS ${tbl}`), `Missing ${tbl}`);
    assert.ok(mig.includes(`ALTER TABLE ${tbl} ENABLE ROW LEVEL SECURITY;`), `RLS missing on ${tbl}`);
  }

  // Uniqueness constraints & immutable event trigger
  assert.ok(mig.includes("UNIQUE (branch_id, table_code)"));
  assert.ok(mig.includes("idx_dine_in_sessions_active_table"));
  assert.ok(mig.includes("WHERE status = 'OPEN'"));
  assert.ok(mig.includes("order_id TEXT NOT NULL UNIQUE REFERENCES orders(id)"));
  assert.ok(mig.includes("prevent_kitchen_ticket_event_mutation"));
  assert.ok(rollback.includes("DROP TABLE IF EXISTS kitchen_tickets"));

  // Duplicate ticket prevention (per order + branch) + atomic acceptance-only creation (never on REJECTED)
  assert.ok(kdRepo.includes("ON CONFLICT (order_id, branch_id) DO NOTHING"));
  assert.ok(olRepo.includes('if (check.to === "ACCEPTED")'));
  assert.ok(olRepo.includes("createKitchenTicketForAcceptedOrderTx(client,"));
  assert.ok(kdRepo.includes("FOR UPDATE"));
  assert.ok(kdRepo.includes("WHERE id = $1 AND status = $2"));

  // Closed-session & table eligibility rejection inside createOrder transaction (R001/R003)
  assert.ok(mainRepo.includes("FOR SHARE OF t, s"));
  assert.ok(mainRepo.includes("canPlaceDineInOrder("));
});
