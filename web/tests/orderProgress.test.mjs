import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  buildOrderCallout,
  buildOrderProgressSteps,
  formatLastUpdatedLabel,
  formatOrderDisplayId,
  formatPaymentMethodLabel,
  getDisplayStatusCode,
  getOrderFilterGroup,
  isTerminalStatus,
  ORDER_POLL_FAST_MS,
  ORDER_POLL_MAX_BACKOFF_MS,
  ORDER_POLL_NORMAL_MS,
  resolveOrderPollDelayMs,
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

test("resolveOrderPollDelayMs uses adaptive intervals, error backoff, and stops on terminal states", () => {
  assert.equal(resolveOrderPollDelayMs({ status: "COMPLETED" }), null);
  assert.equal(resolveOrderPollDelayMs({ status: "DELIVERED" }), null);
  assert.equal(resolveOrderPollDelayMs({ status: "HANDED_OVER" }), null);
  assert.equal(resolveOrderPollDelayMs({ status: "REJECTED" }), null);
  assert.equal(resolveOrderPollDelayMs({ status: "CANCELLED" }), null);
  assert.equal(
    resolveOrderPollDelayMs({
      status: "ACCEPTED",
      tracking: {
        overallStatus: "ACCEPTED",
        kitchen: { status: "READY", ready: true, updatedAt: null },
        pickup: null,
        delivery: {
          status: "DELIVERED",
          pickedUpAt: null,
          deliveredAt: "2026-12-28T15:12:00.000Z",
          isVerified: true,
        },
        timeline: [],
      },
    }),
    null
  );

  // Active waiting vs actively moving cadence
  assert.equal(resolveOrderPollDelayMs({ status: "SUBMITTED" }), ORDER_POLL_NORMAL_MS);
  assert.equal(resolveOrderPollDelayMs({ status: "ACCEPTED" }), ORDER_POLL_NORMAL_MS);
  assert.equal(resolveOrderPollDelayMs({ status: "READY_FOR_PICKUP" }), ORDER_POLL_NORMAL_MS);
  assert.equal(resolveOrderPollDelayMs({ status: "PREPARING" }), ORDER_POLL_FAST_MS);
  assert.equal(
    resolveOrderPollDelayMs({
      status: "ACCEPTED",
      tracking: {
        overallStatus: "ACCEPTED",
        kitchen: null,
        pickup: null,
        delivery: {
          status: "PICKED_UP",
          pickedUpAt: "2026-12-28T15:00:00.000Z",
          deliveredAt: null,
          isVerified: false,
        },
        timeline: [],
      },
    }),
    ORDER_POLL_FAST_MS
  );

  // Exponential backoff capped at 45s
  assert.equal(resolveOrderPollDelayMs({ status: "SUBMITTED", errorCount: 1 }), 24_000);
  assert.equal(resolveOrderPollDelayMs({ status: "SUBMITTED", errorCount: 2 }), ORDER_POLL_MAX_BACKOFF_MS);
  assert.equal(resolveOrderPollDelayMs({ status: "PREPARING", errorCount: 1 }), 16_000);
  assert.equal(resolveOrderPollDelayMs({ status: "PREPARING", errorCount: 2 }), 32_000);
  assert.equal(resolveOrderPollDelayMs({ status: "PREPARING", errorCount: 3 }), ORDER_POLL_MAX_BACKOFF_MS);

  // Relative updated timestamp label
  const base = Date.parse("2026-12-29T12:00:00.000Z");
  assert.equal(formatLastUpdatedLabel(null, base), "");
  assert.equal(formatLastUpdatedLabel(base - 2_000, base), "Just now");
  assert.equal(formatLastUpdatedLabel(base - 18_000, base), "18s ago");
  assert.equal(formatLastUpdatedLabel(base - 125_000, base), "2m ago");
});

test("order tracking clients implement smart live polling without Timeline or code generation", async () => {
  const trackingSrc = await fs.readFile(
    path.join(WEB_SRC, "app", "orders", "[orderId]", "OrderTrackingClient.tsx"),
    "utf8"
  );
  const ordersSrc = await fs.readFile(
    path.join(WEB_SRC, "app", "orders", "OrdersClient.tsx"),
    "utf8"
  );

  // Smart adaptive polling invariants on /orders/[orderId]
  assert.match(trackingSrc, /resolveOrderPollDelayMs/);
  assert.match(trackingSrc, /new AbortController/);
  assert.match(trackingSrc, /visibilitychange/);
  assert.match(trackingSrc, /window\.addEventListener\("online"/);
  assert.match(trackingSrc, /window\.addEventListener\("focus"/);
  assert.doesNotMatch(trackingSrc, /order\.customerMessage/);
  assert.doesNotMatch(trackingSrc, />\s*Timeline\s*</);
  assert.doesNotMatch(trackingSrc, /Generate Code|Regenerate Code/);

  // Smart polling invariants on /orders detail view
  assert.match(ordersSrc, /resolveOrderPollDelayMs/);
  assert.match(ordersSrc, /new AbortController/);
  assert.match(ordersSrc, /visibilitychange/);
  assert.match(ordersSrc, /window\.addEventListener\("online"/);
  assert.doesNotMatch(ordersSrc, /window\.setInterval/);

  // Handover callout text no longer tells users to generate codes
  const acceptedCallout = buildOrderCallout({
    id: "MFC500",
    fulfillment: "delivery",
    knownSubtotal: 299,
    status: "ACCEPTED",
    createdAt: "2026-12-29T10:00:00.000Z",
  });
  assert.doesNotMatch(acceptedCallout.subtitle, /generate/i);

  // Live delivery map component invariants
  const mapSrc = await fs.readFile(
    path.join(WEB_SRC, "app", "orders", "[orderId]", "LiveDeliveryMap.tsx"),
    "utf8"
  );
  assert.match(mapSrc, /import\("leaflet"\)/);
  assert.match(mapSrc, /escapeHtml/);
  assert.match(mapSrc, /motion-reduce:animate-none/);
  assert.match(mapSrc, /Waiting for rider GPS update/);
  assert.match(trackingSrc, /<LiveDeliveryMap/);
  assert.match(trackingSrc, /!redacted &&[\s\S]{0,120}order\.fulfillment === "delivery" &&[\s\S]{0,60}!isTerminal/);
});
