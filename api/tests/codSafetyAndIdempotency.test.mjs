import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  computePaymentRequestFingerprint,
  normalizePaymentIdempotencyKey,
} from "../db/orderLifecycleRepository.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const API_DIR = path.join(__dirname, "..");

test("P0.2: normalizePaymentIdempotencyKey validates length and safe characters", () => {
  assert.deepEqual(normalizePaymentIdempotencyKey(undefined), { ok: true, key: null });
  assert.deepEqual(normalizePaymentIdempotencyKey(null), { ok: true, key: null });
  assert.deepEqual(normalizePaymentIdempotencyKey("   "), { ok: true, key: null });

  const valid = normalizePaymentIdempotencyKey("  cod-550e8400-e29b-41d4-a716-446655440000  ");
  assert.deepEqual(valid, { ok: true, key: "cod-550e8400-e29b-41d4-a716-446655440000" });

  const shortKey = normalizePaymentIdempotencyKey("abc123");
  assert.equal(shortKey.ok, false);
  assert.equal(shortKey.status, 400);
  assert.equal(shortKey.code, "INVALID_IDEMPOTENCY_KEY");

  const badChars = normalizePaymentIdempotencyKey("cod key with spaces!");
  assert.equal(badChars.ok, false);
  assert.equal(badChars.status, 400);
  assert.equal(badChars.code, "INVALID_IDEMPOTENCY_KEY");

  const tooLong = normalizePaymentIdempotencyKey("a".repeat(129));
  assert.equal(tooLong.ok, false);
  assert.equal(tooLong.status, 400);
  assert.equal(tooLong.code, "INVALID_IDEMPOTENCY_KEY");
});

test("P0.2: computePaymentRequestFingerprint is deterministic and normalizes numeric/note inputs", () => {
  const base = computePaymentRequestFingerprint({
    orderId: "MFC1001",
    deliveryId: "del_1",
    branchId: null,
    actorType: "rider",
    actorId: "rdr_1",
    amountInr: 468,
    note: "Collected by rider",
  });
  assert.equal(base.length, 64);

  const sameFloatAndWhitespace = computePaymentRequestFingerprint({
    orderId: "MFC1001",
    deliveryId: "del_1",
    branchId: null,
    actorType: "rider",
    actorId: "rdr_1",
    amountInr: 468.0,
    note: "  Collected by rider  ",
  });
  assert.equal(base, sameFloatAndWhitespace);

  const diffAmount = computePaymentRequestFingerprint({
    orderId: "MFC1001",
    deliveryId: "del_1",
    branchId: null,
    actorType: "rider",
    actorId: "rdr_1",
    amountInr: 469,
    note: "Collected by rider",
  });
  assert.notEqual(base, diffAmount);

  const diffOrder = computePaymentRequestFingerprint({
    orderId: "MFC1002",
    deliveryId: "del_1",
    branchId: null,
    actorType: "rider",
    actorId: "rdr_1",
    amountInr: 468,
    note: "Collected by rider",
  });
  assert.notEqual(base, diffOrder);

  const diffActor = computePaymentRequestFingerprint({
    orderId: "MFC1001",
    deliveryId: "del_1",
    branchId: null,
    actorType: "rider",
    actorId: "rdr_2",
    amountInr: 468,
    note: "Collected by rider",
  });
  assert.notEqual(base, diffActor);
});

test("P0.1: transitionRiderDelivery enforces unpaid-COD gate before OTP verification with FOR UPDATE lock", async () => {
  const src = await fs.readFile(path.join(API_DIR, "db", "pickupDeliveryRepository.mjs"), "utf-8");
  const fnStart = src.indexOf("export async function transitionRiderDelivery(");
  assert.ok(fnStart >= 0);
  const fnBody = src.slice(fnStart, fnStart + 5500);

  assert.match(fnBody, /nextStatus === "DELIVERED" \? "FOR UPDATE" : "FOR SHARE"/);
  assert.match(fnBody, /SELECT status, payment_method, payment_status FROM orders WHERE id = \$1/);

  const codGateIdx = fnBody.indexOf("COD_PAYMENT_REQUIRED");
  const otpUsedIdx = fnBody.indexOf("VERIFICATION_ALREADY_USED");
  const otpVerifyIdx = fnBody.indexOf("verifySecretCodeConstantTime(");
  assert.ok(codGateIdx > 0, "COD_PAYMENT_REQUIRED check missing");
  assert.ok(otpUsedIdx > codGateIdx, "COD gate must run before VERIFICATION_ALREADY_USED");
  assert.ok(otpVerifyIdx > codGateIdx, "COD gate must run before OTP verification");
});

test("P0.2: migration 040 and collectOrderPayment enforce global idempotency and 23505 replay recovery", async () => {
  const mig = await fs.readFile(
    path.join(API_DIR, "db", "migrations", "040_payment_idempotency.sql"),
    "utf-8"
  );
  assert.match(mig, /ADD COLUMN IF NOT EXISTS idempotency_key TEXT/);
  assert.match(mig, /ADD COLUMN IF NOT EXISTS request_fingerprint TEXT/);
  assert.match(mig, /CREATE UNIQUE INDEX IF NOT EXISTS idx_payment_events_idempotency_key/);
  assert.match(mig, /WHERE idempotency_key IS NOT NULL/);

  const repo = await fs.readFile(path.join(API_DIR, "db", "orderLifecycleRepository.mjs"), "utf-8");
  const assignCheckIdx = repo.indexOf("DELIVERY_NOT_ASSIGNED_TO_RIDER");
  const replayCheckIdx = repo.indexOf("WHERE idempotency_key = $1");
  assert.ok(assignCheckIdx > 0 && replayCheckIdx > assignCheckIdx, "Assignment check must precede idempotency lookup");
  assert.match(repo, /IDEMPOTENCY_KEY_REUSED/);
  assert.match(repo, /idempotentReplay:\s*true/);
  assert.match(repo, /const freshRes = await pool\.query\(/);
});
