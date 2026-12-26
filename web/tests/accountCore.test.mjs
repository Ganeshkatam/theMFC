import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  canCancelReservation,
  filterOrdersByKey,
  formatAccountBranch,
  formatOrderStatusPill,
  formatReservationStatusPill,
  getAccountInitials,
  getFirstName,
  getOrderFilterGroup,
  isOrderDeliveredStatus,
  selectUpcomingReservation,
  summarizeOrderLines,
} from "../src/lib/accountCore.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_SRC = path.join(__dirname, "..", "src");

test("accountCore derives initials, branch labels, and dish summaries strictly from real data", () => {
  assert.equal(getAccountInitials("Ganesh Katam"), "GK");
  assert.equal(getAccountInitials("Asha"), "AS");
  assert.equal(getAccountInitials(""), "MC");

  assert.equal(formatAccountBranch("thagarapuvalasa"), "Thagarapuvalasa Branch");
  assert.equal(formatAccountBranch("sangivalasa"), "Sangivalasa Branch");
  assert.equal(formatAccountBranch(""), "MFC Branch");

  assert.equal(summarizeOrderLines([]), "Order items");
  assert.equal(
    summarizeOrderLines([{ name: "Chicken Biryani" }, { name: "Chicken 65" }]),
    "Chicken Biryani, Chicken 65"
  );
  assert.equal(
    summarizeOrderLines([{ name: "Biryani" }, { name: "Roti" }, { name: "Curry" }, { name: "Lassi" }]),
    "Biryani, Roti +2 more"
  );
});

test("accountCore maps order and reservation statuses dynamically and picks nearest upcoming reservation", () => {
  assert.equal(formatOrderStatusPill("DELIVERED").label, "Delivered");
  assert.equal(formatOrderStatusPill("PREPARING").label, "Preparing");
  assert.equal(formatOrderStatusPill("SUBMITTED").label, "Pending");
  assert.equal(formatOrderStatusPill("CANCELLED").label, "Cancelled");

  assert.equal(formatReservationStatusPill("CONFIRMED").label, "Confirmed");
  assert.equal(formatReservationStatusPill("PENDING").label, "Pending");
  assert.equal(formatReservationStatusPill("CHECKED_IN").label, "Checked In");
  assert.equal(canCancelReservation("PENDING"), true);
  assert.equal(canCancelReservation("CONFIRMED"), true);
  assert.equal(canCancelReservation("COMPLETED"), false);
  assert.equal(canCancelReservation("CANCELLED"), false);

  const nowMs = Date.parse("2026-12-27T10:00:00.000Z");
  const picked = selectUpcomingReservation(
    [
      {
        id: "r_past",
        status: "CONFIRMED",
        reservationStart: "2026-12-26T10:00:00.000Z",
        reservationEnd: "2026-12-26T11:30:00.000Z",
        guestCount: 2,
        branchId: "sangivalasa",
      },
      {
        id: "r_cancelled",
        status: "CANCELLED",
        reservationStart: "2026-12-28T10:00:00.000Z",
        reservationEnd: "2026-12-28T11:30:00.000Z",
        guestCount: 4,
        branchId: "thagarapuvalasa",
      },
      {
        id: "r_later",
        status: "CONFIRMED",
        reservationStart: "2026-12-30T14:00:00.000Z",
        reservationEnd: "2026-12-30T15:30:00.000Z",
        guestCount: 6,
        branchId: "sangivalasa",
      },
      {
        id: "r_soonest",
        status: "PENDING",
        reservationStart: "2026-12-28T14:00:00.000Z",
        reservationEnd: "2026-12-28T15:30:00.000Z",
        guestCount: 4,
        branchId: "thagarapuvalasa",
      },
    ],
    nowMs
  );
  assert.equal(picked?.id, "r_soonest");
  assert.equal(selectUpcomingReservation([], nowMs), null);
});

test("AccountClient contains zero sample customer data, fake rewards points, or MobileStickyBar overlap", async () => {
  const accountSrc = await fs.readFile(path.join(WEB_SRC, "app/account/AccountClient.tsx"), "utf-8");
  const stickySrc = await fs.readFile(path.join(WEB_SRC, "components/MobileStickyBar.tsx"), "utf-8");

  for (const forbidden of [
    "Ganesh Katam",
    "ganesh.katam@mfc.in",
    "98765 43210",
    "MFC12839",
    "MFC12791",
    "480 pts",
    "MFC Rewards",
    "branchName",
  ]) {
    assert.ok(!accountSrc.includes(forbidden), `AccountClient must not contain '${forbidden}'`);
  }

  assert.ok(accountSrc.includes("safe-area-inset-bottom"));
  assert.ok(accountSrc.includes("/customer/reservations"));
  assert.ok(accountSrc.includes("ORDER_FILTER_OPTIONS"));
  assert.ok(accountSrc.includes("Looking for something else?"));
  assert.ok(accountSrc.includes('href="/"'));
  assert.ok(stickySrc.includes('pathname === "/account"'));
});

test("accountCore filters orders into ongoing, delivered, and cancelled groups accurately", () => {
  assert.equal(getFirstName("Ganesh Katam"), "Ganesh");
  assert.equal(getFirstName("  "), "");

  assert.equal(getOrderFilterGroup("SUBMITTED"), "ongoing");
  assert.equal(getOrderFilterGroup("PREPARING"), "ongoing");
  assert.equal(getOrderFilterGroup("DELIVERED"), "delivered");
  assert.equal(getOrderFilterGroup("COMPLETED"), "delivered");
  assert.equal(getOrderFilterGroup("HANDED_OVER"), "delivered");
  assert.equal(getOrderFilterGroup("CANCELLED"), "cancelled");
  assert.equal(getOrderFilterGroup("REJECTED"), "cancelled");

  assert.equal(isOrderDeliveredStatus("DELIVERED"), true);
  assert.equal(isOrderDeliveredStatus("PREPARING"), false);

  const sample = [
    { id: "1", status: "PREPARING" },
    { id: "2", status: "DELIVERED" },
    { id: "3", status: "HANDED_OVER" },
    { id: "4", status: "CANCELLED" },
  ];
  assert.deepEqual(
    filterOrdersByKey(sample, "all").map((o) => o.id),
    ["1", "2", "3", "4"]
  );
  assert.deepEqual(
    filterOrdersByKey(sample, "ongoing").map((o) => o.id),
    ["1"]
  );
  assert.deepEqual(
    filterOrdersByKey(sample, "delivered").map((o) => o.id),
    ["2", "3"]
  );
  assert.deepEqual(
    filterOrdersByKey(sample, "cancelled").map((o) => o.id),
    ["4"]
  );
});
