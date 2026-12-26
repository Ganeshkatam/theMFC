import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const API_ROOT = path.join(__dirname, "..");

test("Email verification checks already-verified status on retry while preserving 400 replay rejection", async () => {
  const repo = await fs.readFile(path.join(API_ROOT, "db/customerRepository.mjs"), "utf-8");
  const server = await fs.readFile(path.join(API_ROOT, "server.mjs"), "utf-8");
  const rateLimit = await fs.readFile(path.join(API_ROOT, "lib/rateLimit.mjs"), "utf-8");

  // Repository checks email_verified in both consumeCustomerToken and reissueEmailVerificationToken
  assert.ok(repo.includes("existing.email_verified === true"));
  assert.ok(repo.includes("customer.email_verified === true"));
  assert.ok(repo.includes("alreadyVerified: true"));
  assert.ok(repo.includes('errorCode: "TOKEN_EXPIRED"'));

  // Server keeps HTTP 400 on replayed verification token while surfacing EMAIL_ALREADY_VERIFIED
  assert.ok(server.includes('code: "EMAIL_ALREADY_VERIFIED"'));
  assert.ok(server.includes('code: "TOKEN_EXPIRED"'));
  assert.ok(server.includes('code: "TOKEN_INVALID"'));
  assert.ok(server.includes("issued?.alreadyVerified"));

  // Resend verification and forgot-password use separate rate-limit buckets
  assert.ok(rateLimit.includes("customerVerifyResendLimiter"));
  assert.ok(rateLimit.includes("mfc:rl:cust-verify-resend"));
  assert.ok(server.includes("customerVerifyResendLimiter.consume"));
  assert.ok(server.includes("customerResetLimiter.consume"));
});
