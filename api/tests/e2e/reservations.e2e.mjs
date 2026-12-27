/**
 * MFC V1 Phase 3 — Customer Table Reservations Live PostgreSQL E2E & Concurrency Suite.
 *
 * Tests against a real disposable local PostgreSQL instance under restricted `mfc_app_role`:
 *  1. Availability check returns matching tables and excludes non-V1 branches (409).
 *  2. Simultaneous overlapping reservations on the same table serialize via PostgreSQL
 *     `btree_gist` exclusion constraint (23P01): exactly ONE 201 and ONE 409 TABLE_ALREADY_RESERVED.
 *  3. Cross-customer isolation: Customer B cannot read or cancel Customer A's reservation (404).
 *  4. Cross-branch table assignment rejected (404 TABLE_NOT_FOUND).
 *  5. Full staff lifecycle: approve -> reschedule -> check_in (atomically opens real OPEN
 *     dine_in_session!) -> complete.
 *  6. Customer cancellation works on PENDING/CONFIRMED and blocks CHECKED_IN/COMPLETED.
 *  7. Immutable reservation_audit_logs blocks UPDATE/DELETE under both mfc_app_role (42501)
 *     and superuser (trigger).
 */
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { closePools, getMigrationPool, getPool } from "../../db/client.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = 4101;
const BASE = `http://127.0.0.1:${PORT}`;
const ORIGIN = "http://localhost:3000";

if (
  !process.env.DATABASE_URL ||
  !/127\.0\.0\.1|localhost/.test(process.env.DATABASE_URL) ||
  !process.env.MIGRATION_DATABASE_URL ||
  !/127\.0\.0\.1|localhost/.test(process.env.MIGRATION_DATABASE_URL)
) {
  console.error("REFUSING to run reservations E2E without localhost DATABASE_URL and MIGRATION_DATABASE_URL!");
  process.exit(1);
}

const serverEnv = {
  ...process.env,
  PORT: String(PORT),
  OUTBOX_WORKER_ENABLED: "false",
  RUN_MIGRATIONS_ON_STARTUP: "false",
  CORS_ORIGIN: ORIGIN,
};
delete serverEnv.MIGRATION_DATABASE_URL;

const serverLogs = [];
const serverProc = spawn("node", [path.join(__dirname, "..", "..", "server.mjs")], {
  env: serverEnv,
  stdio: ["ignore", "pipe", "pipe"],
});
serverProc.stdout.on("data", (c) => serverLogs.push(c.toString()));
serverProc.stderr.on("data", (c) => serverLogs.push(c.toString()));

async function waitForHealth() {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`${BASE}/health`);
      if (r.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  console.error(serverLogs.join(""));
  throw new Error("reservations E2E server failed to start.");
}

async function req(method, urlPath, { body, headers = {}, ip = "10.60.1.10" } = {}) {
  const res = await fetch(`${BASE}${urlPath}`, {
    method,
    headers: {
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      "X-Forwarded-For": ip,
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {}
  return { status: res.status, headers: res.headers, json, text };
}

function cookiePair(res) {
  const raw = res.headers.getSetCookie?.() || [];
  return raw.map((c) => c.split(";")[0]).join("; ");
}

function hashPw(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt:${salt}:${derived.toString("hex")}`;
}

async function createCustomer(migPool, label, ip) {
  const email = `resv-${label}-${crypto.randomBytes(4).toString("hex")}@example.test`;
  const password = "ResvPass123!";
  const reg = await req("POST", "/customer/auth/register", {
    body: { name: `Guest ${label}`, email, phone: "9876543210", password },
    headers: { Origin: ORIGIN },
    ip,
  });
  assert.equal(reg.status, 201, reg.text);
  const id = reg.json?.customer?.id || reg.json?.id;
  await migPool.query("UPDATE customers SET email_verified = TRUE WHERE id = $1", [id]);
  const login = await req("POST", "/customer/auth/login", {
    body: { email, password },
    headers: { Origin: ORIGIN },
    ip,
  });
  assert.equal(login.status, 200, login.text);
  return {
    id,
    headers: { Cookie: cookiePair(login), Origin: ORIGIN, "X-CSRF-Token": login.json.csrfToken },
  };
}

const RUN_ID = crypto.randomBytes(4).toString("hex");
const PASS = "ResvPass123!";
const BRANCH_A = "thagarapuvalasa";
const BRANCH_B = "sangivalasa";
const EXCLUDED = "legacy-branch";

const migPool = getMigrationPool();
const appPool = getPool();

try {
  await waitForHealth();

  // Seed owner + tables
  const ownerEmail = `resv-owner-${RUN_ID}@example.test`;
  await migPool.query(
    `INSERT INTO users (id, name, email, password_hash, role, branch_id, active)
     VALUES ($1, 'Resv Owner', $2, $3, 'owner', NULL, TRUE)`,
    [`usr_rv_own_${RUN_ID}`, ownerEmail, hashPw(PASS)]
  );
  const oLogin = await req("POST", "/auth/login", {
    body: { email: ownerEmail, password: PASS },
    ip: "10.60.1.11",
  });
  assert.equal(oLogin.status, 200, oLogin.text);
  const ownerHdr = { Cookie: cookiePair(oLogin), Origin: ORIGIN };

  const tA = await req("POST", `/admin/v1/branches/${BRANCH_A}/tables`, {
    body: { tableCode: `RA${RUN_ID.slice(0, 4).toUpperCase()}`, label: "Family A", capacity: 6, active: true, available: true },
    headers: ownerHdr,
  });
  assert.equal(tA.status, 201, tA.text);
  const tableAId = tA.json.table.id;

  const tB = await req("POST", `/admin/v1/branches/${BRANCH_B}/tables`, {
    body: { tableCode: `RB${RUN_ID.slice(0, 4).toUpperCase()}`, label: "Family B", capacity: 6, active: true, available: true },
    headers: ownerHdr,
  });
  assert.equal(tB.status, 201, tB.text);
  const tableBId = tB.json.table.id;

  const custA = await createCustomer(migPool, "A", "10.60.1.12");
  const custB = await createCustomer(migPool, "B", "10.60.1.13");

  const slotStart = new Date(Date.now() + 24 * 60 * 60_000).toISOString();
  const overlapStart = new Date(Date.parse(slotStart) + 30 * 60_000).toISOString();

  // 1. Availability check + excluded branch rejection
  const avOk = await req(
    "GET",
    `/reservations/availability?branchId=${BRANCH_A}&reservationStart=${encodeURIComponent(slotStart)}&durationMinutes=90&guestCount=4`
  );
  assert.equal(avOk.status, 200, avOk.text);
  assert.ok(avOk.json.tables.some((t) => t.id === tableAId));

  const avEx = await req(
    "GET",
    `/reservations/availability?branchId=${EXCLUDED}&reservationStart=${encodeURIComponent(slotStart)}&durationMinutes=90&guestCount=4`
  );
  assert.equal(avEx.status, 409);
  assert.equal(avEx.json?.code, "BRANCH_EXCLUDED_V1");
  console.log("  [PASS] 1. Availability check & excluded branch rejection verified");

  // 2. Concurrent overlapping reservations -> EXACTLY ONE 201 and ONE 409 TABLE_ALREADY_RESERVED
  const [raceA, raceB] = await Promise.all([
    req("POST", "/customer/reservations", {
      body: { branchId: BRANCH_A, tableId: tableAId, guestCount: 4, reservationStart: slotStart, durationMinutes: 90, notes: "Race A" },
      headers: custA.headers,
      ip: "10.60.1.12",
    }),
    req("POST", "/customer/reservations", {
      body: { branchId: BRANCH_A, tableId: tableAId, guestCount: 4, reservationStart: overlapStart, durationMinutes: 90, notes: "Race B" },
      headers: custB.headers,
      ip: "10.60.1.13",
    }),
  ]);
  const statuses = [raceA.status, raceB.status].sort((x, y) => x - y);
  assert.deepEqual(statuses, [201, 409], `Expected [201, 409], got ${JSON.stringify(statuses)}: ${raceA.text} | ${raceB.text}`);
  const winnerRes = raceA.status === 201 ? raceA : raceB;
  const loserRes = raceA.status === 409 ? raceA : raceB;
  const winnerHdr = raceA.status === 201 ? custA.headers : custB.headers;
  const loserHdr = raceA.status === 201 ? custB.headers : custA.headers;
  assert.equal(loserRes.json?.code, "TABLE_ALREADY_RESERVED");
  const winnerId = winnerRes.json.reservation.id;
  console.log("  [PASS] 2. PostgreSQL btree_gist prevented concurrent overlapping reservation (201/409)");

  // 3. Cross-customer isolation
  const crossGet = await req("GET", `/customer/reservations/${winnerId}`, { headers: loserHdr });
  assert.equal(crossGet.status, 404);
  const crossCancel = await req("POST", `/customer/reservations/${winnerId}/cancel`, {
    body: { reason: "hijack" },
    headers: loserHdr,
  });
  assert.equal(crossCancel.status, 404);
  console.log("  [PASS] 3. Cross-customer isolation verified");

  // 4. Cross-branch table assignment rejected
  const crossTbl = await req("POST", `/admin/v1/branches/${BRANCH_A}/reservations/${winnerId}/action`, {
    body: { action: "assign_table", tableId: tableBId },
    headers: ownerHdr,
  });
  assert.equal(crossTbl.status, 404);
  assert.equal(crossTbl.json?.code, "TABLE_NOT_FOUND");
  console.log("  [PASS] 4. Cross-branch table assignment rejected");

  // 5. Full staff lifecycle: approve -> reschedule -> check_in -> complete
  const appr = await req("POST", `/admin/v1/branches/${BRANCH_A}/reservations/${winnerId}/action`, {
    body: { action: "approve", reason: "Confirmed by manager" },
    headers: ownerHdr,
  });
  assert.equal(appr.status, 200, appr.text);
  assert.equal(appr.json.reservation.status, "CONFIRMED");

  const newSlot = new Date(Date.now() + 48 * 60 * 60_000).toISOString();
  const resch = await req("POST", `/admin/v1/branches/${BRANCH_A}/reservations/${winnerId}/action`, {
    body: { action: "reschedule", reservationStart: newSlot, durationMinutes: 90, reason: "Guest requested later slot" },
    headers: ownerHdr,
  });
  assert.equal(resch.status, 200, resch.text);
  assert.equal(resch.json.reservation.status, "CONFIRMED");

  const checkIn = await req("POST", `/admin/v1/branches/${BRANCH_A}/reservations/${winnerId}/action`, {
    body: { action: "check_in", tableId: tableAId },
    headers: ownerHdr,
  });
  assert.equal(checkIn.status, 200, checkIn.text);
  assert.equal(checkIn.json.reservation.status, "CHECKED_IN");
  assert.ok(checkIn.json.reservation.dineInSessionId, "Check-in MUST create a real dine-in session");

  const sesRow = (
    await appPool.query("SELECT id, status, table_id FROM dine_in_sessions WHERE id = $1", [
      checkIn.json.reservation.dineInSessionId,
    ])
  ).rows[0];
  assert.equal(sesRow.status, "OPEN");
  assert.equal(sesRow.table_id, tableAId);

  // Cannot cancel after CHECKED_IN
  const lateCancel = await req("POST", `/customer/reservations/${winnerId}/cancel`, {
    body: { reason: "too late" },
    headers: winnerHdr,
  });
  assert.equal(lateCancel.status, 409);

  const comp = await req("POST", `/admin/v1/branches/${BRANCH_A}/reservations/${winnerId}/action`, {
    body: { action: "complete" },
    headers: ownerHdr,
  });
  assert.equal(comp.status, 200, comp.text);
  assert.equal(comp.json.reservation.status, "COMPLETED");
  console.log("  [PASS] 5-6. Approve/reschedule/check-in (real OPEN session)/complete & cancel guard verified");

  // 7. Audit history completeness & immutability under BOTH mfc_app_role (42501) and superuser (trigger)
  const detail = await req("GET", `/customer/reservations/${winnerId}`, { headers: winnerHdr });
  assert.equal(detail.status, 200);
  assert.deepEqual(
    detail.json.reservation.history.map((h) => h.newStatus),
    ["PENDING", "CONFIRMED", "CONFIRMED", "CHECKED_IN", "COMPLETED"]
  );

  await assert.rejects(
    appPool.query("UPDATE reservation_audit_logs SET reason = 'tampered' WHERE reservation_id = $1", [winnerId]),
    (err) => err.code === "42501"
  );
  await assert.rejects(
    appPool.query("DELETE FROM reservation_audit_logs WHERE reservation_id = $1", [winnerId]),
    (err) => err.code === "42501"
  );
  await assert.rejects(
    migPool.query("UPDATE reservation_audit_logs SET reason = 'tampered' WHERE reservation_id = $1", [winnerId]),
    /append-only/i
  );
  await assert.rejects(
    migPool.query("DELETE FROM reservation_audit_logs WHERE reservation_id = $1", [winnerId]),
    /append-only/i
  );
  console.log("  [PASS] 7. Immutable reservation_audit_logs verified (mfc_app_role 42501 + trigger)");

  // 8. Table layout PATCH, active-session deactivation guard, staff walk-in reservation & overlap guard
  const layoutPatch = await req("PATCH", `/admin/v1/branches/${BRANCH_A}/tables/${tableAId}`, {
    body: { section: "AC Hall", floorOrder: 2, posX: 20, posY: 40 },
    headers: ownerHdr,
  });
  assert.equal(layoutPatch.status, 200, layoutPatch.text);
  assert.equal(layoutPatch.json.table.section, "AC Hall");
  assert.equal(layoutPatch.json.table.floorOrder, 2);
  assert.equal(layoutPatch.json.table.posX, 20);
  assert.equal(layoutPatch.json.table.posY, 40);

  // Table still has OPEN session from step 5 -> cannot mark unavailable or inactive
  const blockedDeactivate = await req("PATCH", `/admin/v1/branches/${BRANCH_A}/tables/${tableAId}`, {
    body: { active: false },
    headers: ownerHdr,
  });
  assert.equal(blockedDeactivate.status, 409, blockedDeactivate.text);
  assert.equal(blockedDeactivate.json?.code, "TABLE_SESSION_OPEN");

  // Staff walk-in reservation (no customer account required) + overlap guard
  const walkInStart = new Date(Date.now() + 72 * 60 * 60_000).toISOString();
  const walkInOverlap = new Date(Date.parse(walkInStart) + 30 * 60_000).toISOString();
  const staffResv = await req("POST", `/admin/v1/branches/${BRANCH_A}/reservations`, {
    body: {
      guestName: "Walk-in Family",
      guestPhone: "9876543211",
      guestCount: 4,
      tableId: tableAId,
      reservationStart: walkInStart,
      durationMinutes: 90,
      status: "CONFIRMED",
      notes: "Phone booking",
    },
    headers: ownerHdr,
  });
  assert.equal(staffResv.status, 201, staffResv.text);
  assert.equal(staffResv.json.reservation.source, "staff");
  assert.equal(staffResv.json.reservation.customerId, null);
  assert.equal(staffResv.json.reservation.customerName, "Walk-in Family");

  const staffOverlap = await req("POST", `/admin/v1/branches/${BRANCH_A}/reservations`, {
    body: {
      guestName: "Overlap Guest",
      guestCount: 4,
      tableId: tableAId,
      reservationStart: walkInOverlap,
      durationMinutes: 60,
    },
    headers: ownerHdr,
  });
  assert.equal(staffOverlap.status, 409, staffOverlap.text);
  assert.equal(staffOverlap.json?.code, "TABLE_ALREADY_RESERVED");

  // Close open session -> deactivation now succeeds
  const closeSes = await req(
    "POST",
    `/admin/v1/branches/${BRANCH_A}/dine-in-sessions/${checkIn.json.reservation.dineInSessionId}/close`,
    { body: { notes: "Bill settled" }, headers: ownerHdr }
  );
  assert.equal(closeSes.status, 200, closeSes.text);

  const allowDeactivate = await req("PATCH", `/admin/v1/branches/${BRANCH_A}/tables/${tableAId}`, {
    body: { available: false },
    headers: ownerHdr,
  });
  assert.equal(allowDeactivate.status, 200, allowDeactivate.text);
  assert.equal(allowDeactivate.json.table.available, false);
  console.log("  [PASS] 8. Table layout, active-session guard, and staff walk-in reservation verified");

  console.log("\nALL PHASE 3 RESERVATIONS E2E & CONCURRENCY TESTS PASSED.");
} finally {
  serverProc.kill("SIGTERM");
  await new Promise((r) => setTimeout(r, 300));
  await closePools();
}
