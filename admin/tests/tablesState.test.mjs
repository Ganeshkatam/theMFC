import test from "node:test";
import assert from "node:assert/strict";
import {
  deriveTableStates,
  formatSessionDuration,
  getTodaysReservations,
  resolveTablesPermissions,
} from "../src/features/tables/tableTypes.ts";

const NOW = Date.parse("2026-12-28T13:30:00.000Z");

test("deriveTableStates prioritizes out_of_service > occupied > reserved > available per branch", () => {
  const tables = [
    { id: "t1", branchId: "thagarapuvalasa", tableCode: "T1", label: "Hall 1", capacity: 4, active: true, available: true },
    { id: "t2", branchId: "thagarapuvalasa", tableCode: "T2", label: "Hall 2", capacity: 4, active: true, available: true },
    { id: "t3", branchId: "thagarapuvalasa", tableCode: "T3", label: "Window 1", capacity: 6, active: true, available: true },
    { id: "t4", branchId: "thagarapuvalasa", tableCode: "T4", label: "Corner", capacity: 4, active: true, available: false },
    // Same table id in another branch must not collide!
    { id: "t2", branchId: "sangivalasa", tableCode: "S2", label: "SGV 2", capacity: 4, active: true, available: true },
  ];

  const sessions = [
    { id: "s1", branchId: "thagarapuvalasa", tableId: "t2", guestCount: 4, status: "OPEN", openedAt: "2026-12-28T12:42:00.000Z" },
  ];

  const reservations = [
    {
      id: "r1", branchId: "thagarapuvalasa", referenceCode: "RES-1", tableId: "t3", guestCount: 6,
      reservationStart: "2026-12-28T14:00:00.000Z", reservationEnd: "2026-12-28T15:30:00.000Z", status: "CONFIRMED",
      dineInSessionId: null, notes: null, decisionReason: null,
    },
    {
      // Past reservation ending before NOW should not mark table reserved
      id: "r_old", branchId: "thagarapuvalasa", referenceCode: "RES-OLD", tableId: "t1", guestCount: 2,
      reservationStart: "2026-12-28T06:00:00.000Z", reservationEnd: "2026-12-28T07:30:00.000Z", status: "CONFIRMED",
      dineInSessionId: null, notes: null, decisionReason: null,
    },
  ];

  const states = deriveTableStates(tables, sessions, reservations, NOW);
  assert.equal(states[0].status, "available");
  assert.equal(states[1].status, "occupied");
  assert.equal(states[1].activeSession?.id, "s1");
  assert.equal(states[2].status, "reserved");
  assert.equal(states[2].upcomingReservation?.id, "r1");
  assert.equal(states[3].status, "out_of_service");
  assert.equal(states[4].status, "available");
});

test("formatSessionDuration handles minutes and hours cleanly", () => {
  assert.equal(formatSessionDuration("2026-12-28T12:42:00.000Z", null, NOW), "48 min");
  assert.equal(formatSessionDuration("2026-12-28T11:30:00.000Z", null, NOW), "2h");
  assert.equal(formatSessionDuration("2026-12-28T11:15:00.000Z", null, NOW), "2h 15m");
  assert.equal(
    formatSessionDuration("2026-12-28T10:00:00.000Z", "2026-12-28T10:35:00.000Z", NOW),
    "35 min"
  );
});

test("getTodaysReservations excludes cancelled and rejected entries", () => {
  const today = new Date();
  const inFuture = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 19, 30).toISOString();
  const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1, 19, 30).toISOString();

  const list = getTodaysReservations([
    { id: "1", branchId: "b1", referenceCode: "R1", tableId: null, guestCount: 2, reservationStart: inFuture, reservationEnd: inFuture, status: "CONFIRMED", dineInSessionId: null, notes: null, decisionReason: null },
    { id: "2", branchId: "b1", referenceCode: "R2", tableId: null, guestCount: 2, reservationStart: inFuture, reservationEnd: inFuture, status: "CANCELLED", dineInSessionId: null, notes: null, decisionReason: null },
    { id: "3", branchId: "b1", referenceCode: "R3", tableId: null, guestCount: 2, reservationStart: inFuture, reservationEnd: inFuture, status: "REJECTED", dineInSessionId: null, notes: null, decisionReason: null },
    { id: "4", branchId: "b1", referenceCode: "R4", tableId: null, guestCount: 2, reservationStart: tomorrow, reservationEnd: tomorrow, status: "CONFIRMED", dineInSessionId: null, notes: null, decisionReason: null },
  ], today.getTime());

  assert.deepEqual(list.map((r) => r.id), ["1"]);
});

test("resolveTablesPermissions grants mutations only to owner and branch_manager", () => {
  assert.equal(resolveTablesPermissions({ role: "owner", memberships: [] }).canManageTables, true);
  assert.equal(
    resolveTablesPermissions({
      role: "branch_manager",
      memberships: [{ id: "m1", branchId: "thagarapuvalasa", role: "branch_manager", status: "active" }],
    }).canManageReservations,
    true
  );
  assert.equal(
    resolveTablesPermissions({
      role: "order_handover_staff",
      memberships: [{ id: "m2", branchId: "thagarapuvalasa", role: "order_handover_staff", status: "active" }],
    }).canManageTables,
    false
  );
});
