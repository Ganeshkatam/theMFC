import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import {
  canTransitionReservation,
  TERMINAL_RESERVATION_STATUSES,
  validateCreateReservationInput,
  validateReservationWindow,
} from "../lib/reservationPolicy.mjs";

test("reservation lifecycle matrix allows canonical transitions and locks terminal states", () => {
  assert.equal(canTransitionReservation("PENDING", "CONFIRMED"), true);
  assert.equal(canTransitionReservation("PENDING", "REJECTED"), true);
  assert.equal(canTransitionReservation("PENDING", "CANCELLED"), true);
  assert.equal(canTransitionReservation("PENDING", "CHECKED_IN"), false);
  assert.equal(canTransitionReservation("CONFIRMED", "CHECKED_IN"), true);
  assert.equal(canTransitionReservation("CONFIRMED", "NO_SHOW"), true);
  assert.equal(canTransitionReservation("CONFIRMED", "CANCELLED"), true);
  assert.equal(canTransitionReservation("CHECKED_IN", "COMPLETED"), true);
  assert.equal(canTransitionReservation("CHECKED_IN", "CANCELLED"), false);

  for (const terminal of TERMINAL_RESERVATION_STATUSES) {
    assert.equal(canTransitionReservation(terminal, "CONFIRMED"), false);
    assert.equal(canTransitionReservation(terminal, "CHECKED_IN"), false);
    assert.equal(canTransitionReservation(terminal, "COMPLETED"), false);
  }
});

test("reservation window & input validators reject past times, invalid durations, and bad guest counts", () => {
  const now = Date.parse("2026-12-25T12:00:00.000Z");
  const validStart = "2026-12-25T15:00:00.000Z";

  assert.equal(validateReservationWindow("2026-12-25T11:00:00.000Z", 90, { nowMs: now }).ok, false);
  assert.equal(validateReservationWindow(validStart, 10, { nowMs: now }).ok, false);
  assert.equal(validateReservationWindow(validStart, 300, { nowMs: now }).ok, false);
  assert.equal(validateReservationWindow("not-a-date", 90, { nowMs: now }).ok, false);

  const okWin = validateReservationWindow(validStart, 90, { nowMs: now });
  assert.equal(okWin.ok, true);
  assert.equal(okWin.endIso, "2026-12-25T16:30:00.000Z");

  assert.equal(validateCreateReservationInput({ branchId: "thagarapuvalasa", guestCount: 0, reservationStart: validStart }, { nowMs: now }).ok, false);
  assert.equal(validateCreateReservationInput({ branchId: "thagarapuvalasa", guestCount: 25, reservationStart: validStart }, { nowMs: now }).ok, false);
  assert.equal(validateCreateReservationInput({ guestCount: 4, reservationStart: validStart }, { nowMs: now }).ok, false);

  const okCreate = validateCreateReservationInput(
    { branchId: "thagarapuvalasa", guestCount: 4, reservationStart: validStart, durationMinutes: 90, notes: "Window seat" },
    { nowMs: now }
  );
  assert.equal(okCreate.ok, true);
  assert.equal(okCreate.guestCount, 4);
  assert.equal(okCreate.notes, "Window seat");
});

test("checkReservationAvailability uses contiguous SQL placeholders matching its parameter array", () => {
  const src = fs.readFileSync(
    new URL("../db/reservationRepository.mjs", import.meta.url),
    "utf8"
  );
  const fnStart = src.indexOf("export async function checkReservationAvailability");
  assert.ok(fnStart >= 0, "checkReservationAvailability must exist");
  const queryStart = src.indexOf("pool.query(", fnStart);
  const queryEnd = src.indexOf(");", queryStart);
  const queryBlock = src.slice(queryStart, queryEnd);

  const placeholders = [...new Set([...queryBlock.matchAll(/\$(\d+)/g)].map((m) => Number(m[1])))].sort(
    (a, b) => a - b
  );
  assert.deepEqual(placeholders, [1, 2, 3]);
  assert.ok(
    queryBlock.includes("[branchId, startIso, endIso]"),
    "Parameter list must match [$1=branchId, $2=startIso, $3=endIso]"
  );
});
