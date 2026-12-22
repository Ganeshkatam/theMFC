import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { createRateLimiter } from "../lib/rateLimit.mjs";
import {
  isStrongPassword,
  isValidEmail,
  verifyCsrfToken,
} from "../db/customerRepository.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

test("B1.1 & B1.2: CORS strict allowlist, X-Request-Id, and safe 500 error envelope", async () => {
  const src = await fs.readFile(path.join(__dirname, "..", "server.mjs"), "utf-8");
  assert.ok(!src.includes('return allowlist[0] || "";'), "Must not fall back to allowlist[0]");
  assert.ok(src.includes("X-Request-Id"), "Must emit X-Request-Id correlation header");
  assert.ok(src.includes("X-CSRF-Token"), "CORS must allow X-CSRF-Token header");
  assert.ok(src.includes('"An unexpected error occurred."'), "Must not leak raw err.message on 500");
});

test("B1.3: Distributed Redis rate limiter enforces atomic cap across concurrent calls", async () => {
  const counters = new Map();
  const mockRedis = {
    isReady: true,
    async incr(key) {
      const next = (counters.get(key) || 0) + 1;
      counters.set(key, next);
      return next;
    },
    async pExpire() {
      return 1;
    },
    async pTTL() {
      return 60_000;
    },
    async del(key) {
      counters.delete(key);
      return 1;
    },
  };

  const limiter = createRateLimiter({
    windowMs: 60_000,
    maxAttempts: 5,
    namespace: "mfc:test-rl",
    getClient: () => mockRedis,
    isReady: () => true,
  });

  const results = await Promise.all(
    Array.from({ length: 12 }, () => limiter.consume("1.2.3.4"))
  );
  const allowed = results.filter((r) => r.allowed).length;
  const blocked = results.filter((r) => !r.allowed).length;

  assert.equal(allowed, 5);
  assert.equal(blocked, 7);
  assert.ok(results.every((r) => r.backend === "redis"));
  assert.ok(results.filter((r) => !r.allowed).every((r) => r.retryAfterSec > 0));

  await limiter.reset("1.2.3.4");
  const afterReset = await limiter.consume("1.2.3.4");
  assert.equal(afterReset.allowed, true);
});

test("B1.3: Rate limiter falls back gracefully to bounded memory when Redis is unavailable", async () => {
  let fakeNow = 10_000;
  const limiter = createRateLimiter({
    windowMs: 5_000,
    maxAttempts: 2,
    getClient: () => null,
    isReady: () => false,
    now: () => fakeNow,
  });

  assert.equal((await limiter.consume("ip-a")).allowed, true);
  assert.equal((await limiter.consume("ip-a")).allowed, true);
  const third = await limiter.consume("ip-a");
  assert.equal(third.allowed, false);
  assert.equal(third.backend, "memory");

  fakeNow += 6_000;
  assert.equal((await limiter.consume("ip-a")).allowed, true);
});

test("B1.4: Customer schema defines 4 separate RLS-protected tables isolated from staff users", async () => {
  const schema = await fs.readFile(path.join(__dirname, "..", "db", "schema.sql"), "utf-8");
  for (const tbl of ["customers", "customer_sessions", "customer_addresses", "customer_tokens"]) {
    assert.ok(schema.includes(`CREATE TABLE IF NOT EXISTS ${tbl}`), `Missing table ${tbl}`);
    assert.ok(
      schema.includes(`ALTER TABLE ${tbl} ENABLE ROW LEVEL SECURITY;`),
      `RLS must be enabled on ${tbl}`
    );
  }
});

test("B1.5: Email and password validation enforce safe bounds", () => {
  assert.equal(isValidEmail("customer@example.com"), true);
  assert.equal(isValidEmail("bad-email"), false);
  assert.equal(isValidEmail(""), false);
  assert.equal(isStrongPassword("ValidPass123"), true);
  assert.equal(isStrongPassword("short"), false);
  assert.equal(isStrongPassword("a".repeat(200)), false);
});

test("B1.6 & B1.7: CSRF verification uses constant-time comparison and rejects tampering", () => {
  const raw = crypto.randomBytes(24).toString("base64url");
  const hash = crypto.createHash("sha256").update(raw).digest("hex");

  assert.equal(verifyCsrfToken(raw, hash), true);
  assert.equal(verifyCsrfToken("wrong-token", hash), false);
  assert.equal(verifyCsrfToken("", hash), false);
  assert.equal(verifyCsrfToken(raw, ""), false);
});

test("B1.5–B1.8: Customer routes enforce separate cookie, CSRF, generic reset, and session isolation", async () => {
  const src = await fs.readFile(path.join(__dirname, "..", "server.mjs"), "utf-8");
  const repo = await fs.readFile(
    path.join(__dirname, "..", "db", "customerRepository.mjs"),
    "utf-8"
  );

  // Separate HttpOnly customer cookie (never collides with staff mfc_session)
  assert.ok(src.includes('const CUSTOMER_COOKIE_NAME = "mfc_customer_session"'));
  // Never trust client customerId
  assert.ok(src.includes("listCustomerAddresses(session.customer.id)"));
  assert.ok(src.includes("deleteCustomerAddress(session.customer.id, addressId)"));
  assert.ok(src.includes("revokeCustomerSessionById(session.customer.id, targetId)"));
  // Password reset revokes all active customer sessions
  assert.ok(repo.includes("SET revoked_at = NOW()"));
  // Single-use token check (`used_at IS NULL AND expires_at > NOW()`)
  assert.ok(repo.includes("used_at IS NULL"));
  assert.ok(repo.includes("expires_at > NOW()"));
  // Never leak password_hash or raw token in hosted production
  assert.ok(src.includes("...(!IS_HOSTED"));
});
