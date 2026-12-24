import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_PAYMENT_STATUS,
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
  evaluatePaymentCollection,
  resolveOrderPayment,
} from "../lib/orderLifecycle.mjs";
import { computeMigrationChecksum, loadVersionedMigrations } from "../db/migrate.mjs";

test("DB-GAP-001: payment_method and payment_status are strictly separated with fulfillment validation", () => {
  assert.deepEqual([...PAYMENT_METHODS], ["cod", "pay_at_counter"]);
  assert.equal(PAYMENT_METHODS.includes("online_pending"), false);
  assert.deepEqual([...PAYMENT_STATUSES], ["unpaid", "pending", "paid", "refunded", "failed"]);
  assert.equal(DEFAULT_PAYMENT_STATUS, "unpaid");

  // Defaults
  assert.deepEqual(resolveOrderPayment({ fulfillment: "delivery" }), {
    ok: true,
    paymentMethod: "cod",
    paymentStatus: "unpaid",
  });
  assert.deepEqual(resolveOrderPayment({ fulfillment: "pickup" }), {
    ok: true,
    paymentMethod: "pay_at_counter",
    paymentStatus: "unpaid",
  });
  assert.deepEqual(resolveOrderPayment({ fulfillment: "dine_in" }), {
    ok: true,
    paymentMethod: "pay_at_counter",
    paymentStatus: "unpaid",
  });

  // Explicit valid combinations
  assert.equal(resolveOrderPayment({ fulfillment: "delivery", requestedPaymentMethod: "COD" }).ok, true);
  assert.equal(resolveOrderPayment({ fulfillment: "pickup", requestedPaymentMethod: "pay_at_counter" }).ok, true);

  // Reject combined/unimplemented methods
  for (const bad of ["online_pending", "online", "upi", "card", "cash"]) {
    const r = resolveOrderPayment({ fulfillment: "delivery", requestedPaymentMethod: bad });
    assert.equal(r.ok, false, `'${bad}' must be rejected`);
    assert.equal(r.status, 400);
    assert.equal(r.code, "INVALID_PAYMENT_METHOD");
  }

  // Reject incompatible method/fulfillment pairs
  const codPickup = resolveOrderPayment({ fulfillment: "pickup", requestedPaymentMethod: "cod" });
  assert.equal(codPickup.ok, false);
  assert.equal(codPickup.code, "INCOMPATIBLE_PAYMENT_METHOD");

  const codDineIn = resolveOrderPayment({ fulfillment: "dine_in", requestedPaymentMethod: "cod" });
  assert.equal(codDineIn.ok, false);
  assert.equal(codDineIn.code, "INCOMPATIBLE_PAYMENT_METHOD");

  const counterDelivery = resolveOrderPayment({
    fulfillment: "delivery",
    requestedPaymentMethod: "pay_at_counter",
  });
  assert.equal(counterDelivery.ok, false);
  assert.equal(counterDelivery.code, "INCOMPATIBLE_PAYMENT_METHOD");
});

test("DB-GAP-013: migration loader discovers ordered 004..018 files and normalizes CRLF/LF checksums", async () => {
  const migrations = await loadVersionedMigrations();
  const versions = migrations.map((m) => m.version);
  assert.ok(versions.includes("015"));
  assert.ok(versions.includes("016"));
  assert.ok(versions.includes("017"));
  assert.ok(versions.includes("018"));
  assert.deepEqual([...versions], [...versions].sort());
  for (const m of migrations) {
    assert.match(m.checksum, /^[0-9a-f]{64}$/);
  }
  assert.equal(
    computeMigrationChecksum("SELECT 1;\r\nSELECT 2;\r\n"),
    computeMigrationChecksum("SELECT 1;\nSELECT 2;\n")
  );
});

test("Batch 22B: evaluatePaymentCollection enforces role separation, lifecycle, amount, and duplicate guards", () => {
  // Valid staff pay_at_counter
  assert.deepEqual(
    evaluatePaymentCollection({
      orderStatus: "ACCEPTED",
      paymentMethod: "pay_at_counter",
      currentPaymentStatus: "unpaid",
      actorType: "staff",
      knownSubtotal: 350,
    }),
    { ok: true, fromStatus: "unpaid", toStatus: "paid", amountInr: 350 }
  );

  // Valid rider COD when PICKED_UP or DELIVERED
  assert.equal(
    evaluatePaymentCollection({
      orderStatus: "ACCEPTED",
      paymentMethod: "cod",
      currentPaymentStatus: "unpaid",
      actorType: "rider",
      deliveryStatus: "PICKED_UP",
      knownSubtotal: 500,
    }).ok,
    true
  );
  assert.equal(
    evaluatePaymentCollection({
      orderStatus: "ACCEPTED",
      paymentMethod: "cod",
      currentPaymentStatus: "unpaid",
      actorType: "rider",
      deliveryStatus: "DELIVERED",
      knownSubtotal: 500,
    }).ok,
    true
  );

  // Order not accepted
  assert.equal(
    evaluatePaymentCollection({
      orderStatus: "SUBMITTED",
      paymentMethod: "pay_at_counter",
      currentPaymentStatus: "unpaid",
      actorType: "staff",
      knownSubtotal: 100,
    }).code,
    "ORDER_NOT_ACCEPTED"
  );

  // Duplicate paid guard
  assert.equal(
    evaluatePaymentCollection({
      orderStatus: "ACCEPTED",
      paymentMethod: "cod",
      currentPaymentStatus: "paid",
      actorType: "rider",
      deliveryStatus: "DELIVERED",
      knownSubtotal: 100,
    }).code,
    "PAYMENT_ALREADY_COLLECTED"
  );

  // Role-to-method separation
  assert.equal(
    evaluatePaymentCollection({
      orderStatus: "ACCEPTED",
      paymentMethod: "cod",
      currentPaymentStatus: "unpaid",
      actorType: "staff",
      knownSubtotal: 100,
    }).code,
    "PAYMENT_METHOD_ROLE_MISMATCH"
  );
  assert.equal(
    evaluatePaymentCollection({
      orderStatus: "ACCEPTED",
      paymentMethod: "pay_at_counter",
      currentPaymentStatus: "unpaid",
      actorType: "rider",
      deliveryStatus: "PICKED_UP",
      knownSubtotal: 100,
    }).code,
    "PAYMENT_METHOD_ROLE_MISMATCH"
  );

  // Rider cannot collect before pickup
  assert.equal(
    evaluatePaymentCollection({
      orderStatus: "ACCEPTED",
      paymentMethod: "cod",
      currentPaymentStatus: "unpaid",
      actorType: "rider",
      deliveryStatus: "ACCEPTED",
      knownSubtotal: 100,
    }).code,
    "DELIVERY_NOT_READY_FOR_COLLECTION"
  );

  // Invalid amounts rejected
  assert.equal(
    evaluatePaymentCollection({
      orderStatus: "ACCEPTED",
      paymentMethod: "pay_at_counter",
      currentPaymentStatus: "unpaid",
      actorType: "staff",
      knownSubtotal: 100,
      amountInr: -5,
    }).code,
    "INVALID_COLLECTION_AMOUNT"
  );
  assert.equal(
    evaluatePaymentCollection({
      orderStatus: "ACCEPTED",
      paymentMethod: "pay_at_counter",
      currentPaymentStatus: "unpaid",
      actorType: "staff",
      knownSubtotal: 100,
      amountInr: 12.5,
    }).code,
    "INVALID_COLLECTION_AMOUNT"
  );

  // Authoritative payable total enforcement (P1 payment integrity fix)
  assert.equal(
    evaluatePaymentCollection({
      orderStatus: "ACCEPTED",
      paymentMethod: "pay_at_counter",
      currentPaymentStatus: "unpaid",
      actorType: "staff",
      payableAmountInr: 300,
      hasUnlistedRates: true,
      amountInr: 300,
    }).code,
    "UNRESOLVED_ORDER_PRICING"
  );
  assert.equal(
    evaluatePaymentCollection({
      orderStatus: "ACCEPTED",
      paymentMethod: "cod",
      currentPaymentStatus: "unpaid",
      actorType: "rider",
      deliveryStatus: "PICKED_UP",
      payableAmountInr: 300,
      hasNullLineSubtotal: true,
    }).code,
    "UNRESOLVED_ORDER_PRICING"
  );
  assert.equal(
    evaluatePaymentCollection({
      orderStatus: "ACCEPTED",
      paymentMethod: "pay_at_counter",
      currentPaymentStatus: "unpaid",
      actorType: "staff",
      payableAmountInr: 0,
    }).code,
    "INVALID_PAYABLE_TOTAL"
  );
  assert.equal(
    evaluatePaymentCollection({
      orderStatus: "ACCEPTED",
      paymentMethod: "pay_at_counter",
      currentPaymentStatus: "unpaid",
      actorType: "staff",
      payableAmountInr: 350,
      amountInr: 300,
    }).code,
    "UNDERPAYMENT_NOT_ALLOWED"
  );
  assert.equal(
    evaluatePaymentCollection({
      orderStatus: "ACCEPTED",
      paymentMethod: "cod",
      currentPaymentStatus: "unpaid",
      actorType: "rider",
      deliveryStatus: "PICKED_UP",
      payableAmountInr: 350,
      amountInr: 400,
    }).code,
    "OVERPAYMENT_NOT_ALLOWED"
  );
  assert.deepEqual(
    evaluatePaymentCollection({
      orderStatus: "ACCEPTED",
      paymentMethod: "pay_at_counter",
      currentPaymentStatus: "unpaid",
      actorType: "staff",
      payableAmountInr: 350,
      amountInr: 350,
    }),
    { ok: true, fromStatus: "unpaid", toStatus: "paid", amountInr: 350 }
  );
  assert.deepEqual(
    evaluatePaymentCollection({
      orderStatus: "ACCEPTED",
      paymentMethod: "cod",
      currentPaymentStatus: "unpaid",
      actorType: "rider",
      deliveryStatus: "PICKED_UP",
      payableAmountInr: 350,
    }),
    { ok: true, fromStatus: "unpaid", toStatus: "paid", amountInr: 350 }
  );
  // AUD-008: Defense-in-depth rejects cancelled delivery even if parent order is still ACCEPTED
  assert.equal(
    evaluatePaymentCollection({
      orderStatus: "ACCEPTED",
      paymentMethod: "cod",
      currentPaymentStatus: "unpaid",
      actorType: "rider",
      deliveryStatus: "CANCELLED",
      payableAmountInr: 350,
    }).code,
    "DELIVERY_CANCELLED"
  );
});
