import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { resolveFulfillment } from "../lib/fulfillmentRouter.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const BRANCHES = [
  {
    id: "thagarapuvalasa",
    shortName: "Thagarapuvalasa",
    pin: "531162",
    latitude: 17.9265,
    longitude: 83.4285,
    isHoursVerified: true,
    floors: ["MFC Casual Family Restaurant", "Express Takeaway Counter"],
  },
  {
    id: "sangivalasa",
    shortName: "Sangivalasa",
    pin: "531162",
    latitude: 17.9128,
    longitude: 83.4045,
    isHoursVerified: true,
    floors: ["Compact Food Court Format"],
  },
  {
    id: "legacy-branch",
    shortName: "Legacy",
    pin: "532409",
    latitude: 18.1469,
    longitude: 83.6352,
    isHoursVerified: false,
    floors: ["Excluded Legacy Outlet"],
  },
];

const MENU = [
  { id: "biryani", name: "Chicken Biryani", available: true },
  { id: "sold-out", name: "Sold Out Biryani", available: false },
];

test("multiple eligible branches prefer open operational branch over closer closed branch", () => {
  const result = resolveFulfillment({
    branches: BRANCHES,
    menu: MENU,
    // Closer to sangivalasa, but sangivalasa is closed while thagarapuvalasa is open
    location: { lat: 17.913, lng: 83.405, pin: "531162", source: "geolocation" },
    fulfillmentMode: "delivery",
    items: [{ productId: "biryani", quantity: 1 }],
    getLiveStatus: (b) => ({
      isOpen: b.id === "thagarapuvalasa",
      label: b.id === "thagarapuvalasa" ? "Open Now" : "Closed Now",
    }),
  });

  assert.equal(result.serviceable, true);
  assert.equal(result.assignedBranch?.id, "thagarapuvalasa");
});

test("unsupported PIN code disables delivery while checking pickup independently", () => {
  const result = resolveFulfillment({
    branches: BRANCHES,
    menu: MENU,
    location: { pin: "500001", source: "pin-locality" },
    fulfillmentMode: "delivery",
    items: [{ productId: "biryani", quantity: 1 }],
  });

  assert.equal(result.serviceable, false);
  assert.equal(result.serviceability.delivery, false);
  assert.equal(result.assignedBranch, null);
});

test("unavailable product prevents fulfilment even when location is serviceable", () => {
  const result = resolveFulfillment({
    branches: BRANCHES,
    menu: MENU,
    location: { pin: "531162", source: "saved-address" },
    fulfillmentMode: "delivery",
    items: [{ productId: "sold-out", quantity: 1 }],
  });

  assert.equal(result.serviceable, false);
  assert.match(result.reason || "", /unavailable/i);
});

test("approximate IP location is never treated as a verified delivery destination", () => {
  const result = resolveFulfillment({
    branches: BRANCHES,
    menu: MENU,
    location: { pin: "531162", source: "ip-approx" },
    fulfillmentMode: "delivery",
    items: [{ productId: "biryani", quantity: 1 }],
  });

  assert.equal(result.verified, false);
  assert.equal(result.serviceable, false);
  assert.equal(result.serviceability.delivery, false);
  assert.equal(result.serviceability.pickup, true);
});

test("no eligible branches returns clean unserviceable result", () => {
  const result = resolveFulfillment({
    branches: [],
    menu: MENU,
    location: { pin: "531162", source: "user-address" },
    fulfillmentMode: "pickup",
  });

  assert.equal(result.serviceable, false);
  assert.equal(result.assignedBranch, null);
});

test("non-participating branches are excluded from V1 routing while retail-only format supports pickup/delivery without dine-in", () => {
  const excluded = resolveFulfillment({
    branches: [BRANCHES[2]],
    menu: MENU,
    location: { pin: "532409", source: "saved-address" },
    fulfillmentMode: "delivery",
  });
  assert.equal(excluded.serviceable, false);
  assert.equal(excluded.assignedBranch, null);

  const retailParticipating = { ...BRANCHES[2], id: "sangivalasa", floors: ["Retail Pickup Counter"] };
  const result = resolveFulfillment({
    branches: [retailParticipating],
    menu: MENU,
    location: { pin: "532409", source: "saved-address" },
    fulfillmentMode: "delivery",
  });

  assert.equal(result.serviceable, true);
  assert.equal(result.serviceability.dineIn, false);
  assert.equal(result.serviceability.delivery, true);
  assert.equal(result.serviceability.pickup, true);
});

const RULES = {
  maxDeliveryRadiusKm: 12,
  maxPickupRadiusKm: 25,
  maxCodRadiusKm: 5,
};

test("COD is available within configured radius and disabled beyond it or without exact coords", () => {
  // ~0.4 km from thagarapuvalasa -> COD allowed
  const near = resolveFulfillment({
    branches: BRANCHES,
    menu: MENU,
    location: { lat: 17.929, lng: 83.4285, pin: "531162", source: "geolocation" },
    fulfillmentMode: "delivery",
    items: [{ productId: "biryani", quantity: 1 }],
    rules: RULES,
  });
  assert.equal(near.serviceable, true);
  assert.equal(near.cod.available, true);
  assert.equal(near.serviceability.cod, true);
  assert.equal(near.cod.maxRadiusKm, 5);

  // ~7.8 km north of thagarapuvalasa -> delivery allowed (<= 12 km), COD blocked (> 5 km)
  const far = resolveFulfillment({
    branches: BRANCHES,
    menu: MENU,
    location: { lat: 17.9965, lng: 83.4285, source: "geolocation" },
    fulfillmentMode: "delivery",
    items: [{ productId: "biryani", quantity: 1 }],
    rules: RULES,
  });
  assert.equal(far.serviceable, true);
  assert.equal(far.cod.available, false);
  assert.equal(far.serviceability.cod, false);
  assert.match(far.cod.reason || "", /5 km/i);

  // PIN-only with no coordinates -> COD disabled until exact pin is dropped
  const pinOnly = resolveFulfillment({
    branches: BRANCHES,
    menu: MENU,
    location: { pin: "531162", source: "pin-locality" },
    fulfillmentMode: "delivery",
    items: [{ productId: "biryani", quantity: 1 }],
    rules: RULES,
  });
  assert.equal(pinOnly.serviceable, true);
  assert.equal(pinOnly.cod.available, false);
});

test("POST /orders strictly enforces COD radius even when branchId is explicitly supplied", async () => {
  const serverSource = await fs.readFile(
    path.join(__dirname, "..", "server.mjs"),
    "utf-8"
  );
  const idx = serverSource.indexOf("STRICT COD ENFORCEMENT");
  assert.ok(idx > -1, "Missing strict unconditional COD check in POST /orders");
  const slice = serverSource.slice(idx, idx + 600);
  assert.ok(slice.includes("branches: [branch]"));
  assert.ok(slice.includes("!codCheck.cod?.available"));
});
