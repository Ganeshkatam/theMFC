import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  buildOrderCallout,
  buildOrderProgressSteps,
  formatOrderDisplayId,
  formatPaymentMethodLabel,
  getDisplayStatusCode,
  getOrderFilterGroup,
  isTerminalStatus,
} from "../src/lib/orderProgress.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_SRC = path.join(__dirname, "..", "src");

test("orderProgress never guesses missing payment method or fake timestamps", () => {
  assert.equal(formatPaymentMethodLabel(undefined), "");
  assert.equal(formatPaymentMethodLabel(""), "");
  assert.equal(formatPaymentMethodLabel("cod"), "Cash on Delivery");
  assert.equal(formatPaymentMethodLabel("pay_at_counter"), "Pay at Counter");
  assert.equal(formatOrderDisplayId("MFC123"), "#MFC123");
  assert.equal(formatOrderDisplayId("#MFC123"), "#MFC123");

  const steps = buildOrderProgressSteps(
    {
      id: "MFC101",
      fulfillment: "delivery",
      knownSubtotal: 349,
      status: "ACCEPTED",
      createdAt: "2026-12-24T14:44:00.000Z",
    },
    null
  );

  assert.equal(steps.length, 5);
  assert.equal(steps[0].state, "completed");
  assert.ok(steps[0].timestamp);
  assert.equal(steps[1].state, "current");
  assert.equal(steps[1].timestamp, null);
  assert.equal(steps[2].state, "upcoming");
  assert.equal(steps[2].timestamp, null);
  assert.equal(steps[3].label, "On the Way");
  assert.equal(steps[3].timestamp, null);
  assert.equal(steps[4].label, "Delivered");
  assert.equal(steps[4].timestamp, null);
});

test("orderProgress derives live delivery and pickup stages from tracking data", () => {
  const deliveryOrder = {
    id: "MFC202",
    fulfillment: "delivery",
    knownSubtotal: 529,
    status: "ACCEPTED",
    createdAt: "2026-12-24T14:44:00.000Z",
  };
  const deliveryTracking = {
    overallStatus: "ACCEPTED",
    kitchen: {
      status: "READY",
      ready: true,
      updatedAt: "2026-12-24T14:52:00.000Z",
    },
    pickup: null,
    delivery: {
      status: "PICKED_UP",
      pickedUpAt: "2026-12-24T15:08:00.000Z",
      deliveredAt: null,
      isVerified: false,
      rider: { assigned: true, firstName: "Ravi" },
    },
    timeline: [
      {
        status: "ACCEPTED",
        message: "Order accepted",
        timestamp: "2026-12-24T14:46:00.000Z",
      },
    ],
  };

  assert.equal(getDisplayStatusCode(deliveryOrder, deliveryTracking), "OUT_FOR_DELIVERY");
  assert.equal(getOrderFilterGroup(deliveryOrder.status, deliveryTracking), "ongoing");
  assert.equal(isTerminalStatus(deliveryOrder.status, deliveryTracking), false);

  const steps = buildOrderProgressSteps(deliveryOrder, deliveryTracking);
  assert.equal(steps[0].state, "completed");
  assert.equal(steps[1].state, "completed");
  assert.ok(steps[1].timestamp);
  assert.equal(steps[2].state, "completed");
  assert.equal(steps[3].state, "current");
  assert.ok(steps[3].timestamp);
  assert.equal(steps[4].state, "upcoming");

  const callout = buildOrderCallout(deliveryOrder, deliveryTracking);
  assert.equal(callout.title, "Your order is on the way!");
  assert.match(callout.subtitle, /Ravi/);
  assert.equal(callout.actionLabel, "Live Tracking");
  assert.doesNotMatch(callout.subtitle, /\bkm\b|\bmin\b/i);

  const pickupOrder = {
    id: "MFC303",
    fulfillment: "pickup",
    knownSubtotal: 299,
    status: "ACCEPTED",
    createdAt: "2026-12-24T14:44:00.000Z",
  };
  const pickupSteps = buildOrderProgressSteps(pickupOrder, {
    overallStatus: "COMPLETED",
    completedAt: "2026-12-24T15:05:00.000Z",
    kitchen: null,
    pickup: {
      status: "HANDED_OVER",
      ready: true,
      handedOverAt: "2026-12-24T15:05:00.000Z",
    },
    delivery: null,
    timeline: [],
  });
  assert.equal(pickupSteps[3].label, "Ready");
  assert.equal(pickupSteps[4].label, "Picked Up");
  assert.ok(pickupSteps.every((s) => s.state === "completed"));
});

test("orderProgress handles cancelled and rejected orders honestly", () => {
  const cancelledSteps = buildOrderProgressSteps(
    {
      id: "MFC404",
      fulfillment: "delivery",
      knownSubtotal: 349,
      status: "REJECTED",
      rejectionReason: "Out of stock",
      createdAt: "2026-12-24T14:44:00.000Z",
    },
    null
  );
  assert.equal(cancelledSteps.length, 2);
  assert.equal(cancelledSteps[1].label, "Rejected");
  assert.equal(cancelledSteps[1].state, "cancelled");
  assert.equal(getOrderFilterGroup("REJECTED"), "cancelled");
  assert.equal(isTerminalStatus("REJECTED"), true);

  const callout = buildOrderCallout({
    id: "MFC404",
    fulfillment: "delivery",
    knownSubtotal: 349,
    status: "REJECTED",
    rejectionReason: "Out of stock",
    createdAt: "2026-12-24T14:44:00.000Z",
  });
  assert.equal(callout.subtitle, "Out of stock");
});

test("orders UI omits fabricated delivery fee, map tracking, and hardcoded branch names", async () => {
  const detailSrc = await fs.readFile(
    path.join(WEB_SRC, "app", "orders", "OrderDetailPanel.tsx"),
    "utf8"
  );
  const clientSrc = await fs.readFile(
    path.join(WEB_SRC, "app", "orders", "OrdersClient.tsx"),
    "utf8"
  );
  const combined = `${detailSrc}\n${clientSrc}`;

  assert.doesNotMatch(combined, /Delivery Fee/i);
  assert.doesNotMatch(combined, /Track on Map/i);
  assert.doesNotMatch(combined, /MFC12984|Sangivalasa|Thagarapuvalasa/);
  assert.match(detailSrc, /\{order\.branchName &&/);
  assert.match(detailSrc, /\{paymentMethod &&/);
  assert.match(detailSrc, /mfc-order-accordion/);
});
