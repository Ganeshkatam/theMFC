/**
 * Behavioral fingerprint test (DEF-007) + lightweight structural checks (DEF-008..015).
 * NOTE (DEF-024): Live HTTP assertions for DEF-007..009 execute in `api/tests/e2e/workflows.e2e.mjs`.
 */
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { computeOrderFingerprint } from "../db/repository.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

test("DEF-007: computeOrderFingerprint distinguishes different packMultiplier values", () => {
  const base = {
    branchId: "thagarapuvalasa",
    fulfillment: "pickup",
    customerName: "Asha",
    customerPhone: "9876543210",
    items: [{ productId: "chicken-dum-biryani", quantity: 1 }],
  };
  const fpDefault = computeOrderFingerprint(base);
  const fpExplicit1 = computeOrderFingerprint({
    ...base,
    items: [{ productId: "chicken-dum-biryani", quantity: 1, packMultiplier: 1 }],
  });
  const fpQuarter = computeOrderFingerprint({
    ...base,
    items: [{ productId: "chicken-dum-biryani", quantity: 1, packMultiplier: 0.25 }],
  });
  assert.equal(fpDefault, fpExplicit1);
  assert.notEqual(fpDefault, fpQuarter);
});

test("DEF-008, DEF-009, DEF-011, DEF-014 & DEF-015: HTTP errors, CSRF origin guard, setup validation, env docs & cleanup", async () => {
  const server = await fs.readFile(path.join(__dirname, "..", "server.mjs"), "utf-8");
  const envEx = await fs.readFile(path.join(__dirname, "..", ".env.example"), "utf-8");

  // DEF-008
  assert.ok(server.includes("err.httpStatus = 413"));
  assert.ok(server.includes("err.httpStatus = 400"));
  assert.ok(server.includes("INVALID_JSON"));
  assert.ok(server.includes("PAYLOAD_TOO_LARGE"));

  // DEF-009
  assert.ok(server.includes("CSRF_ORIGIN_REJECTED"));
  assert.ok(server.includes("hasValidMutationOrigin(req)"));

  // DEF-011
  const setupIdx = server.indexOf('pathname === "/auth/setup-owner"');
  const setupSlice = server.slice(setupIdx, setupIdx + 900);
  assert.ok(setupSlice.includes("staffLoginLimiter.consume"));
  assert.ok(setupSlice.includes("isValidEmail(email)"));
  assert.ok(setupSlice.includes("isStrongPassword(password)"));

  // DEF-014
  for (const k of [
    "DATABASE_SSL_CA",
    "RESEND_API_KEY",
    "RESEND_WEBHOOK_SECRET",
    "OUTBOX_WORKER_ENABLED",
  ]) {
    assert.ok(envEx.includes(k), `Missing ${k} in api/.env.example`);
  }

  // DEF-015
  assert.ok(!server.includes("const loginAttempts = new Map()"));
  assert.ok(!server.includes("function checkRateLimit"));
});
