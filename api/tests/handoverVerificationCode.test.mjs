import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  deriveOrderVerificationCode,
  hashVerificationCode,
  verifySecretCodeConstantTime,
} from "../lib/deliveryWorkflow.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..", "..");

test("deriveOrderVerificationCode produces one deterministic 6-digit code per order", () => {
  const secretA = "test-secret-a";
  const secretB = "test-secret-b";

  const code1 = deriveOrderVerificationCode("MFCORD1", secretA);
  const code1Again = deriveOrderVerificationCode("MFCORD1", secretA);
  const code2 = deriveOrderVerificationCode("MFCORD2", secretA);
  const codeOtherSecret = deriveOrderVerificationCode("MFCORD1", secretB);

  assert.match(code1, /^\d{6}$/);
  assert.equal(code1, code1Again);
  assert.notEqual(code1, code2);
  assert.notEqual(code1, codeOtherSecret);

  const hash = hashVerificationCode(code1);
  assert.equal(verifySecretCodeConstantTime(code1, hash), true);
  assert.equal(verifySecretCodeConstantTime(code2, hash), false);
});

test("handover code is auto-created once on acceptance, blocked after delivery, and hidden from staff/UI generate buttons", async () => {
  const [repoSrc, serverSrc, trackingUi] = await Promise.all([
    fs.readFile(path.join(ROOT, "api/db/pickupDeliveryRepository.mjs"), "utf8"),
    fs.readFile(path.join(ROOT, "api/server.mjs"), "utf8"),
    fs.readFile(
      path.join(ROOT, "web/src/app/orders/[orderId]/OrderTrackingClient.tsx"),
      "utf8"
    ),
  ]);

  // Auto-seeded on fulfillment creation and idempotent (never rotated)
  assert.match(repoSrc, /COALESCE\(verification_code_hash, \$2\)/);
  assert.match(repoSrc, /status <> 'DELIVERED' AND status <> 'CANCELLED' AND verified_at IS NULL/);
  assert.match(repoSrc, /status = 'PENDING' AND handed_over_at IS NULL/);

  // Tracking only exposes verificationCode to authorizedCustomer while non-terminal
  assert.match(serverSrc, /authorizedCustomer &&[\s\S]{0,120}!isTerminal/);
  assert.match(serverSrc, /safeTracking\.verificationCode = issued\.code/);

  // Customer UI removes Generate/Regenerate button and hides card when terminal
  assert.equal(trackingUi.includes("Generate Code"), false);
  assert.equal(trackingUi.includes("Regenerate Code"), false);
  assert.match(trackingUi, /isTerminalStatus\(/);
  assert.match(trackingUi, /!isTerminal &&[\s\S]{0,120}verifyCode/);
});
