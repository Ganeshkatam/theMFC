import assert from "node:assert/strict";
import test from "node:test";
import {
  V1_EXCLUDED_BRANCH_IDS,
  V1_PARTICIPATING_BRANCH_IDS,
  deriveOverallOrderStatus,
  filterV1ParticipatingBranches,
  isV1ExcludedBranch,
  isV1ParticipatingBranch,
} from "../lib/v1BranchScope.mjs";
import { resolveFulfillment } from "../lib/fulfillmentRouter.mjs";
import { evaluateKitchenTransition } from "../lib/kitchenWorkflow.mjs";
import { evaluateDeliveryTransition } from "../lib/deliveryWorkflow.mjs";

test("V1 branch scope excludes pydibhimavaram and allows only thagarapuvalasa and sangivalasa", () => {
  assert.deepEqual([...V1_PARTICIPATING_BRANCH_IDS], ["thagarapuvalasa", "sangivalasa"]);
  assert.deepEqual([...V1_EXCLUDED_BRANCH_IDS], ["pydibhimavaram"]);
  assert.equal(isV1ExcludedBranch("pydibhimavaram"), true);
  assert.equal(isV1ExcludedBranch("PYDIBHIMAVARAM"), true);
  assert.equal(isV1ExcludedBranch("thagarapuvalasa"), false);
  assert.equal(isV1ParticipatingBranch("thagarapuvalasa"), true);
  assert.equal(isV1ParticipatingBranch("sangivalasa"), true);
  assert.equal(isV1ParticipatingBranch("pydibhimavaram"), false);

  const filtered = filterV1ParticipatingBranches([
    { id: "thagarapuvalasa", active: true },
    { id: "sangivalasa", active: true },
    { id: "pydibhimavaram", active: true }, // excluded even if flag were true
    { id: "unapproved_city", active: true }, // strict allowlist excludes ANY unapproved branch
  ]);
  assert.deepEqual(
    filtered.map((b) => b.id),
    ["thagarapuvalasa", "sangivalasa"]
  );
  assert.equal(isV1ParticipatingBranch("unapproved_city"), false);

  // Fulfillment router never selects unapproved or excluded branches even when active: true
  const routed = resolveFulfillment({
    branches: [
      {
        id: "pydibhimavaram",
        active: true,
        pin: "532409",
        latitude: 18.1469,
        longitude: 83.6352,
        floors: ["Ground Floor", "First Floor"],
      },
      {
        id: "unapproved_city",
        active: true,
        pin: "531162",
        latitude: 17.9265,
        longitude: 83.4285,
        floors: ["Ground Floor", "First Floor"],
      },
    ],
    menu: [{ id: "item1", name: "Item 1", available: true }],
    location: { lat: 18.1469, lng: 83.6352, source: "geolocation" },
    fulfillmentMode: "delivery",
    items: [{ productId: "item1", quantity: 1 }],
    rules: { maxDeliveryRadiusKm: 10, maxCodRadiusKm: 5 },
  });
  assert.equal(routed.serviceable, false);
  assert.equal(routed.assignedBranch, null);
});

test("deriveOverallOrderStatus reflects multi-branch group and delivery progression", () => {
  assert.equal(
    deriveOverallOrderStatus({
      order: { status: "SUBMITTED" },
      groups: [{ status: "SUBMITTED" }, { status: "SUBMITTED" }],
    }),
    "SUBMITTED"
  );
  assert.equal(
    deriveOverallOrderStatus({
      order: { status: "ACCEPTED" },
      groups: [{ status: "ACCEPTED" }, { status: "SUBMITTED" }],
    }),
    "PARTIALLY_ACCEPTED"
  );
  assert.equal(
    deriveOverallOrderStatus({
      order: { status: "ACCEPTED" },
      groups: [{ status: "ACCEPTED" }, { status: "READY" }],
    }),
    "IN_PREPARATION"
  );
  assert.equal(
    deriveOverallOrderStatus({
      order: { status: "ACCEPTED" },
      groups: [{ status: "READY" }, { status: "READY" }],
      delivery: { status: "ASSIGNED" },
    }),
    "READY_FOR_PICKUP"
  );
  assert.equal(
    deriveOverallOrderStatus({
      order: { status: "ACCEPTED" },
      groups: [{ status: "READY" }, { status: "READY" }],
      delivery: { status: "PICKED_UP" },
    }),
    "OUT_FOR_DELIVERY"
  );
  assert.equal(
    deriveOverallOrderStatus({
      order: { status: "ACCEPTED", completedAt: "2026-12-24T00:00:00.000Z" },
      groups: [{ status: "READY" }, { status: "READY" }],
      delivery: { status: "DELIVERED" },
    }),
    "COMPLETED"
  );
  assert.equal(
    deriveOverallOrderStatus({
      order: { status: "REJECTED" },
      groups: [{ status: "REJECTED" }, { status: "CANCELLED" }],
    }),
    "REJECTED"
  );
});

test("CANCELLED is terminal for both kitchen tickets and deliveries", () => {
  assert.equal(
    evaluateKitchenTransition({ currentStatus: "CANCELLED", nextStatus: "IN_PREPARATION" }).allowed,
    false
  );
  assert.equal(
    evaluateKitchenTransition({ currentStatus: "CANCELLED", nextStatus: "READY" }).allowed,
    false
  );
  assert.equal(
    evaluateDeliveryTransition({ currentStatus: "CANCELLED", nextStatus: "ASSIGNED" }).allowed,
    false
  );
  assert.equal(
    evaluateDeliveryTransition({ currentStatus: "CANCELLED", nextStatus: "PICKED_UP" }).allowed,
    false
  );
});
