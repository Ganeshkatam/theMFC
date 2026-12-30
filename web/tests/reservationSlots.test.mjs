import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  buildBranchTimeSlots,
  describeServerReservationOutcome,
  filterReservationBranches,
  getReservationDateBounds,
  resolveInitialReservationDate,
  toIstTimestampIso,
} from "../src/lib/reservationSlots.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_SRC = path.join(__dirname, "..", "src");

test("filterReservationBranches allows only active Thagarapuvalasa and Sangivalasa branches", () => {
  const input = [
    { id: "thagarapuvalasa", slug: "thagarapuvalasa", name: "Thagarapuvalasa", active: true, openHour: 8, openMinute: 0, closeHour: 22, closeMinute: 30 },
    { id: "sangivalasa", slug: "sangivalasa", name: "Sangivalasa", active: true, openHour: 8, openMinute: 0, closeHour: 22, closeMinute: 30 },
    { id: "vizag-other", slug: "vizag-other", name: "Vizag Other", active: true, openHour: 9, openMinute: 0, closeHour: 21, closeMinute: 0 },
    { id: "inactive-sangivalasa", slug: "sangivalasa", name: "Sangivalasa Old", active: false, openHour: 8, openMinute: 0, closeHour: 22, closeMinute: 30 },
  ];
  const out = filterReservationBranches(input);
  assert.deepEqual(
    out.map((b) => b.id),
    ["thagarapuvalasa", "sangivalasa"]
  );
});

test("buildBranchTimeSlots derives IST slots strictly from branch operating hours and 90-day window", () => {
  // 2026-12-27 10:00 IST = 2026-12-27T04:30:00Z
  const nowMs = Date.parse("2026-12-27T04:30:00.000Z");
  const bounds = getReservationDateBounds(nowMs);
  assert.equal(bounds.minDate, "2026-12-27");
  assert.equal(bounds.maxDate, "2027-03-27");

  const branch = {
    id: "thagarapuvalasa",
    name: "Thagarapuvalasa",
    openHour: 11,
    openMinute: 0,
    closeHour: 22,
    closeMinute: 0,
  };

  // Full future day with 90m duration: 11:00 -> 20:30 last slot (20:30 + 90m = 22:00)
  const tomorrowSlots = buildBranchTimeSlots(branch, "2026-12-28", 90, nowMs);
  assert.equal(tomorrowSlots[0].value, "11:00");
  assert.equal(tomorrowSlots[tomorrowSlots.length - 1].value, "20:30");

  // Past or beyond-90-day dates return empty
  assert.equal(buildBranchTimeSlots(branch, "2026-12-26", 90, nowMs).length, 0);
  assert.equal(buildBranchTimeSlots(branch, "2027-03-28", 90, nowMs).length, 0);

  // Missing branch hours return empty (never hardcoded fallback)
  assert.equal(
    buildBranchTimeSlots(
      { id: "x", name: "X", openHour: Number.NaN, openMinute: 0, closeHour: 22, closeMinute: 0 },
      "2026-12-28",
      90,
      nowMs
    ).length,
    0
  );

  // IST offset check: 19:30 IST = 14:00 UTC
  assert.equal(toIstTimestampIso("2026-12-28", "19:30"), "2026-12-28T14:00:00.000Z");
});

test("describeServerReservationOutcome is strictly server-authoritative", () => {
  const pending = describeServerReservationOutcome("PENDING");
  assert.equal(pending.isConfirmed, false);
  assert.match(pending.title, /request submitted/i);
  assert.match(pending.description, /pending confirmation/i);
  assert.doesNotMatch(pending.description, /instant confirmation/i);

  const confirmed = describeServerReservationOutcome("CONFIRMED");
  assert.equal(confirmed.isConfirmed, true);
  assert.match(confirmed.title, /confirmed/i);
});

test("resolveInitialReservationDate keeps today when slots remain and advances to tomorrow late at night", () => {
  const branch = {
    id: "thagarapuvalasa",
    name: "Thagarapuvalasa",
    openHour: 8,
    openMinute: 0,
    closeHour: 22,
    closeMinute: 30,
  };
  // 10:00 IST -> plenty of slots today
  const morningMs = Date.parse("2026-12-30T04:30:00.000Z");
  assert.equal(resolveInitialReservationDate(branch, 90, morningMs), "2026-12-30");

  // 21:02 IST -> no 90-min slot left today (21:30 + 90m = 23:00 > 22:30), advances to tomorrow
  const nightMs = Date.parse("2026-12-30T15:32:00.000Z");
  assert.equal(resolveInitialReservationDate(branch, 90, nightMs), "2026-12-31");

  // 21:02 IST with 60-min duration -> 21:30-22:30 still open today
  assert.equal(resolveInitialReservationDate(branch, 60, nightMs), "2026-12-30");
});

test("ReservationsClient avoids instant-confirmation promises, uses CustomDropdown, and links to My Account Reservations", async () => {
  const src = await fs.readFile(
    path.join(WEB_SRC, "app", "reservations", "ReservationsClient.tsx"),
    "utf8"
  );
  assert.doesNotMatch(src, /instant confirmation|guaranteed table|immediately confirmed/i);
  assert.match(src, /\/account\?tab=reservations/);
  assert.match(src, /View in My Account/);
  assert.match(src, /filterReservationBranches/);
  assert.doesNotMatch(src, /<select\b/);
  assert.match(src, /id="resv-duration"/);
  assert.match(src, /ariaLabel="Reservation duration"/);
  assert.match(src, /variant="pill"[\s\S]*?align="right"[\s\S]*?RESERVATION_DURATION_OPTIONS/);
  assert.match(src, /RESERVATION_DURATION_OPTIONS\.map/);
  assert.match(src, /id="resv-section-filter"/);
  assert.match(src, /ariaLabel="Filter by floor or section"/);
  assert.match(src, /id="resv-section-filter"[\s\S]*?variant="pill"[\s\S]*?align="left"/);
  assert.match(src, /resolveInitialReservationDate/);
  assert.match(src, /Check Availability/);
  assert.match(src, /Try 60 min today/);
  assert.match(src, /EXCEEDS_MAX_CAPACITY/);
  assert.match(src, /ALL_TABLES_RESERVED/);
});
