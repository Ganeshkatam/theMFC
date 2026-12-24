import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  ALLOWED_DELIVERY_TRANSITIONS,
  DELIVERY_STATUSES,
  canReassignDelivery,
  evaluateDeliveryTransition,
  generateVerificationCode,
  hashVerificationCode,
  isValidDeliveryStatus,
  isValidRiderStatus,
  verifySecretCodeConstantTime,
} from "../lib/deliveryWorkflow.mjs";
import {
  evaluateBranchAuthorization,
  hasPermission,
} from "../lib/permissions.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

test("B6.4: delivery workflow enforces canonical 6x6 matrix (including terminal CANCELLED) and expected-state checks", () => {
  assert.deepEqual(DELIVERY_STATUSES, [
    "UNASSIGNED",
    "ASSIGNED",
    "ACCEPTED",
    "PICKED_UP",
    "DELIVERED",
    "CANCELLED",
  ]);
  assert.equal(isValidDeliveryStatus("ASSIGNED"), true);
  assert.equal(isValidDeliveryStatus("CANCELLED"), true);
  assert.equal(isValidDeliveryStatus("QUEUED"), false);
  assert.equal(isValidRiderStatus("active"), true);
  assert.equal(isValidRiderStatus("suspended"), true);
  assert.equal(isValidRiderStatus("revoked"), true);
  assert.equal(isValidRiderStatus("deleted"), false);

  const expected = {
    UNASSIGNED: ["ASSIGNED"],
    ASSIGNED: ["ACCEPTED", "UNASSIGNED"],
    ACCEPTED: ["PICKED_UP", "UNASSIGNED"],
    PICKED_UP: ["DELIVERED"],
    DELIVERED: [],
    CANCELLED: [],
  };
  for (const from of DELIVERY_STATUSES) {
    for (const to of DELIVERY_STATUSES) {
      assert.equal(
        ALLOWED_DELIVERY_TRANSITIONS[from].has(to),
        expected[from].includes(to),
        `${from} -> ${to}`
      );
    }
  }

  // Reassignment allowed only before pickup
  assert.equal(canReassignDelivery("ASSIGNED"), true);
  assert.equal(canReassignDelivery("ACCEPTED"), true);
  assert.equal(canReassignDelivery("PICKED_UP"), false);
  assert.equal(canReassignDelivery("DELIVERED"), false);
  assert.equal(canReassignDelivery("UNASSIGNED"), false);

  // Skip jump UNASSIGNED -> DELIVERED rejected
  const skip = evaluateDeliveryTransition({
    currentStatus: "UNASSIGNED",
    nextStatus: "DELIVERED",
  });
  assert.equal(skip.allowed, false);
  assert.equal(skip.status, 409);

  // Concurrent stale expected state rejected
  const conflict = evaluateDeliveryTransition({
    currentStatus: "ACCEPTED",
    nextStatus: "PICKED_UP",
    expectedCurrentStatus: "ASSIGNED",
  });
  assert.equal(conflict.allowed, false);
  assert.equal(conflict.status, 409);
  assert.equal(conflict.code, "DELIVERY_STATE_CONFLICT");

  // Terminal DELIVERED lock
  const done = evaluateDeliveryTransition({
    currentStatus: "DELIVERED",
    nextStatus: "DELIVERED",
  });
  assert.equal(done.allowed, false);
  assert.equal(done.status, 409);
  assert.equal(done.code, "DELIVERY_ALREADY_DELIVERED");
});

test("B6.5 & B6.6: verification codes are 6-digit, hashed, and checked constant-time", () => {
  const code = generateVerificationCode();
  assert.match(code, /^\d{6}$/);
  const hash = hashVerificationCode(code);
  assert.notEqual(hash, code);
  assert.equal(hash.length, 64);
  assert.equal(verifySecretCodeConstantTime(code, hash), true);
  assert.equal(verifySecretCodeConstantTime("000000", hash), code === "000000");
  assert.equal(verifySecretCodeConstantTime("", hash), false);
  assert.equal(verifySecretCodeConstantTime(code, ""), false);
});

test("B6.7: strict role separation for deliveries, pickup handover, and kitchen staff", () => {
  // branch_manager manages deliveries and views delivery history, no kitchen.transition
  assert.equal(hasPermission({ role: "branch_manager", status: "active" }, "deliveries.view"), true);
  assert.equal(hasPermission({ role: "branch_manager", status: "active" }, "deliveries.manage"), true);
  assert.equal(hasPermission({ role: "branch_manager", status: "active" }, "kitchen.transition"), false);

  // order_handover_staff handles pickup handovers, no rider/delivery management
  assert.equal(hasPermission({ role: "order_handover_staff", status: "active" }, "orders.handover"), true);
  assert.equal(hasPermission({ role: "order_handover_staff", status: "active" }, "deliveries.manage"), false);

  // kitchen_staff has NO rider management and NO pickup verification
  assert.equal(hasPermission({ role: "kitchen_staff", status: "active" }, "deliveries.manage"), false);
  assert.equal(hasPermission({ role: "kitchen_staff", status: "active" }, "orders.handover"), false);

  // Cross-branch delivery management denied
  assert.equal(
    evaluateBranchAuthorization({
      user: { id: "u_mgr", role: "manager", active: true },
      memberships: [{ branchId: "thagarapuvalasa", role: "branch_manager", status: "active", extraPermissions: [] }],
      targetBranchId: "sangivalasa",
      requiredPermission: "deliveries.manage",
    }).status,
    403
  );
});

test("B6.2–B6.8: separate rider auth, RLS, active assignment uniqueness, replay & secret protection", async () => {
  const mig = await fs.readFile(
    path.join(__dirname, "..", "db", "migrations", "006_pickup_and_rider_operations.sql"),
    "utf-8"
  );
  const rollback = await fs.readFile(
    path.join(__dirname, "..", "db", "migrations", "006_pickup_and_rider_operations.rollback.sql"),
    "utf-8"
  );
  const riderRepo = await fs.readFile(
    path.join(__dirname, "..", "db", "riderAuthRepository.mjs"),
    "utf-8"
  );
  const pdRepo = await fs.readFile(
    path.join(__dirname, "..", "db", "pickupDeliveryRepository.mjs"),
    "utf-8"
  );
  const server = await fs.readFile(path.join(__dirname, "..", "server.mjs"), "utf-8");

  // All 7 Batch 6 tables exist with RLS enabled
  for (const tbl of [
    "riders",
    "rider_sessions",
    "rider_branch_memberships",
    "deliveries",
    "delivery_assignments",
    "delivery_events",
    "pickup_handovers",
  ]) {
    assert.ok(mig.includes(`CREATE TABLE IF NOT EXISTS ${tbl}`), `Missing ${tbl}`);
    assert.ok(mig.includes(`ALTER TABLE ${tbl} ENABLE ROW LEVEL SECURITY;`), `RLS missing on ${tbl}`);
  }

  // Unique active assignment + immutable triggers + rollback
  assert.ok(mig.includes("idx_delivery_assignments_active_unique"));
  assert.ok(mig.includes("WHERE status = 'ACTIVE'"));
  assert.ok(mig.includes("prevent_delivery_event_mutation"));
  assert.ok(mig.includes("prevent_completed_handover_mutation"));
  assert.ok(rollback.includes("DROP TABLE IF EXISTS pickup_handovers"));

  // Suspended/revoked rider revokes all active sessions immediately
  assert.ok(riderRepo.includes("UPDATE rider_sessions SET revoked_at = NOW()"));
  assert.ok(riderRepo.includes("r.status = 'active'"));

  // Atomic locking, cross-rider isolation, replay clearing, secret never returned
  assert.ok(pdRepo.includes("CROSS_RIDER_ACCESS_DENIED"));
  assert.ok(pdRepo.includes("VERIFICATION_ALREADY_USED"));
  assert.ok(pdRepo.includes("HANDOVER_ALREADY_COMPLETED"));
  assert.ok(pdRepo.includes("verification_code_hash = CASE WHEN $3 = 'DELIVERED' THEN NULL"));
  assert.ok(pdRepo.includes("verification_code_hash = NULL"));
  assert.ok(pdRepo.includes("FOR UPDATE"));

  // Separate rider cookie & isolated routes
  const olRepo = await fs.readFile(
    path.join(__dirname, "..", "db", "orderLifecycleRepository.mjs"),
    "utf-8"
  );
  assert.ok(olRepo.includes("initializeFulfillmentRecordTx(client,"));
  assert.ok(server.includes('const RIDER_COOKIE_NAME = "mfc_rider_session"'));
  assert.ok(server.includes("riderLoginLimiter"));
  assert.ok(server.includes('pathname === "/rider/auth/login"'));
  assert.ok(server.includes('pathname === "/rider/deliveries"'));
});
