import assert from "node:assert/strict";
import test from "node:test";
import {
  allocateUnifiedCartLines,
  buildUnifiedCustomerMenu,
  rankParticipatingBranches,
  sanitizeOrderForCustomer,
  sanitizeQuoteForCustomer,
  sanitizeTrackingForCustomer,
} from "../lib/unifiedCatalog.mjs";
import { resolveEffectiveItem, resolveEffectiveLinePrice } from "../lib/pricingEngine.mjs";

const BRANCHES = [
  { id: "thagarapuvalasa", shortName: "Thagarapuvalasa", active: true, latitude: 17.9265, longitude: 83.4285 },
  { id: "sangivalasa", shortName: "Sangivalasa", active: true, latitude: 17.9128, longitude: 83.4045 },
  { id: "legacy-branch", shortName: "Legacy", active: false, latitude: 18.1469, longitude: 83.6352 },
];

const MENU = [
  { id: "item-a", name: "Item A", category: "curries", floor: "first", dietary: "veg", rate: 100, unit: "per plate", rateSource: "in-store-confirmed", available: true },
  { id: "item-b", name: "Item B", category: "biryani", floor: "first", dietary: "non-veg", rate: 250, unit: "per plate", rateSource: "in-store-confirmed", available: true },
  { id: "item-gone", name: "Item Gone", category: "curries", floor: "first", dietary: "veg", rate: 80, unit: "per plate", rateSource: "in-store-confirmed", available: true },
  { id: "item-hidden", name: "Item Hidden", category: "curries", floor: "first", dietary: "veg", rate: 60, unit: "per plate", rateSource: "in-store-confirmed", available: true },
];

const fmt = (it) => (it.rate !== null ? `₹${it.rate} ${it.unit}` : "Call for price");

function makeOverrides() {
  const m = new Map();
  // Branch A: Item A available; Item B unavailable; Item Gone unavailable; Item Hidden hidden
  m.set("thagarapuvalasa", {
    itemOverridesById: new Map([
      ["item-b", { available: false, visible: true }],
      ["item-gone", { available: false, visible: true }],
      ["item-hidden", { available: true, visible: false }],
    ]),
    variantOverridesById: new Map(),
  });
  // Branch B: Item A unavailable; Item B available (₹270 override); Item Gone unavailable; Item Hidden hidden
  m.set("sangivalasa", {
    itemOverridesById: new Map([
      ["item-a", { available: false, visible: true }],
      ["item-b", { available: true, visible: true, overrideRate: 270 }],
      ["item-gone", { available: false, visible: true }],
      ["item-hidden", { available: true, visible: false }],
    ]),
    variantOverridesById: new Map(),
  });
  // Excluded branch must never be used even if it had availability
  m.set("legacy-branch", {
    itemOverridesById: new Map([
      ["item-gone", { available: true, visible: true, overrideRate: 1 }],
    ]),
    variantOverridesById: new Map(),
  });
  return m;
}

test("unified customer menu combines V1 participating branches, ignores non-participating branches, and strips internal fields", () => {
  const unified = buildUnifiedCustomerMenu({
    menu: MENU,
    participatingBranches: BRANCHES,
    overridesByBranch: makeOverrides(),
    resolveEffectiveItem,
    formatMenuItemRate: fmt,
  });

  // item-hidden is hidden in all participating branches -> omitted
  assert.equal(unified.find((i) => i.id === "item-hidden"), undefined);
  // item-a available in Branch A -> available
  const a = unified.find((i) => i.id === "item-a");
  assert.equal(a.available, true);
  assert.equal(a.rate, 100);
  assert.equal(a.priceSource, undefined);
  assert.equal(a.branchId, undefined);
  // item-b available in Branch B -> available with Branch B effective override rate
  const b = unified.find((i) => i.id === "item-b");
  assert.equal(b.available, true);
  assert.equal(b.rate, 270);
  // item-gone unavailable in both participating branches (legacy-branch ignored) -> unavailable
  const g = unified.find((i) => i.id === "item-gone");
  assert.equal(g.available, false);

  // Active unapproved branch must be ignored by strict V1 allowlist
  const withUnapproved = buildUnifiedCustomerMenu({
    menu: MENU,
    participatingBranches: [
      { id: "unapproved_city", shortName: "Unapproved", active: true },
    ],
    overridesByBranch: new Map(),
    resolveEffectiveItem,
    formatMenuItemRate: fmt,
  });
  assert.deepEqual(withUnapproved, []);

  // Empty active V1 branch scope fails closed (never falls back to global menu)
  const emptyScope = buildUnifiedCustomerMenu({
    menu: MENU,
    participatingBranches: [
      { id: "thagarapuvalasa", active: false },
      { id: "sangivalasa", active: false },
    ],
    overridesByBranch: new Map(),
    resolveEffectiveItem,
    formatMenuItemRate: fmt,
  });
  assert.deepEqual(emptyScope, []);
});

test("allocateUnifiedCartLines deterministically routes items across participating branches and rejects excluded/unavailable", () => {
  const ranked = rankParticipatingBranches({
    participatingBranches: BRANCHES,
    preferredBranchId: "thagarapuvalasa",
  });
  assert.deepEqual(
    ranked.map((b) => b.id),
    ["thagarapuvalasa", "sangivalasa"]
  );

  const alloc = allocateUnifiedCartLines({
    rawItems: [
      { productId: "item-a", quantity: 2 },
      { productId: "item-b", quantity: 1 },
      { productId: "item-gone", quantity: 1 },
    ],
    storeMenu: MENU,
    rankedBranches: ranked,
    overridesByBranch: makeOverrides(),
    resolveEffectiveLinePrice,
    formatMenuItemRate: fmt,
  });

  assert.equal(alloc.ok, true);
  assert.equal(alloc.lines.length, 2);
  assert.equal(alloc.lines[0].branchId, "thagarapuvalasa");
  assert.equal(alloc.lines[0].lineSubtotal, 200);
  assert.equal(alloc.lines[1].branchId, "sangivalasa");
  assert.equal(alloc.lines[1].unitRate, 270);
  assert.equal(alloc.knownSubtotal, 470);
  assert.deepEqual(alloc.unavailableItems, ["Item Gone"]);
});

test("customer sanitizers strip branch IDs, branch names, isMultiBranch, branchGroups, and delivery stops", () => {
  const sanitizedOrder = sanitizeOrderForCustomer({
    id: "MFC-123",
    branchId: "thagarapuvalasa",
    branchName: "Thagarapuvalasa",
    branchPhone: "999",
    isMultiBranch: true,
    fulfillment: "delivery",
    lines: [{ productId: "item-a", name: "Item A", quantity: 1, branchId: "sangivalasa", priceSource: "branch_override" }],
  });
  assert.equal(sanitizedOrder.branchId, undefined);
  assert.equal(sanitizedOrder.branchName, undefined);
  assert.equal(sanitizedOrder.branchPhone, undefined);
  assert.equal(sanitizedOrder.isMultiBranch, undefined);
  assert.equal(sanitizedOrder.lines[0].branchId, undefined);
  assert.equal(sanitizedOrder.lines[0].priceSource, undefined);

  const sanitizedQuote = sanitizeQuoteForCustomer({
    valid: true,
    branchId: "thagarapuvalasa",
    branchName: "Thagarapuvalasa",
    lines: [{ productId: "item-a", branchId: "thagarapuvalasa", priceSource: "global" }],
  });
  assert.equal(sanitizedQuote.branchId, undefined);
  assert.equal(sanitizedQuote.branchName, undefined);
  assert.equal(sanitizedQuote.lines[0].branchId, undefined);
  assert.equal(sanitizedQuote.lines[0].priceSource, undefined);

  const sanitizedTracking = sanitizeTrackingForCustomer(
    {
      status: "ACCEPTED",
      branchId: "thagarapuvalasa",
      branchName: "Thagarapuvalasa",
      branchPhone: "999",
      isMultiBranch: true,
      branchGroups: [{ id: "obg_1", branchId: "thagarapuvalasa" }],
      delivery: {
        status: "PICKED_UP",
        branchId: "thagarapuvalasa",
        branchName: "Thagarapuvalasa",
        stops: [{ id: "dst_1", branchId: "sangivalasa" }],
        rider: { firstName: "Ravi" },
      },
      timeline: [{ status: "ACCEPTED", message: "Your order has been accepted and is being prepared." }],
    },
    { overallStatus: "OUT_FOR_DELIVERY", completedAt: null }
  );
  assert.equal(sanitizedTracking.branchId, undefined);
  assert.equal(sanitizedTracking.branchName, undefined);
  assert.equal(sanitizedTracking.branchPhone, undefined);
  assert.equal(sanitizedTracking.isMultiBranch, undefined);
  assert.equal(sanitizedTracking.branchGroups, undefined);
  assert.equal(sanitizedTracking.delivery.branchId, undefined);
  assert.equal(sanitizedTracking.delivery.branchName, undefined);
  assert.equal(sanitizedTracking.delivery.stops, undefined);
  assert.equal(sanitizedTracking.delivery.rider.firstName, "Ravi");
  assert.equal(sanitizedTracking.overallStatus, "OUT_FOR_DELIVERY");

  // Deterministic catalog order regardless of input branch array order
  const unifiedForward = buildUnifiedCustomerMenu({
    menu: MENU,
    participatingBranches: BRANCHES,
    overridesByBranch: makeOverrides(),
    resolveEffectiveItem,
    formatMenuItemRate: fmt,
  });
  const unifiedReversed = buildUnifiedCustomerMenu({
    menu: MENU,
    participatingBranches: [...BRANCHES].reverse(),
    overridesByBranch: makeOverrides(),
    resolveEffectiveItem,
    formatMenuItemRate: fmt,
  });
  assert.deepEqual(unifiedForward, unifiedReversed);
});
