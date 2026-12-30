import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const API_DIR = path.join(__dirname, "..");

test("P2: adminResetRiderPassword enforces branch scope, revokes sessions, and never exposes passwords", async () => {
  const repo = await fs.readFile(path.join(API_DIR, "db", "riderAuthRepository.mjs"), "utf-8");
  const start = repo.indexOf("export async function adminResetRiderPassword(");
  assert.ok(start >= 0);
  const body = repo.slice(start, start + 2200);

  assert.match(body, /FROM rider_branch_memberships m/);
  assert.match(body, /WHERE m\.rider_id = \$1 AND m\.branch_id = \$2/);
  assert.match(body, /UPDATE rider_sessions SET revoked_at = NOW\(\)/);
  assert.match(body, /UPDATE rider_device_tokens SET active = FALSE/);
  assert.match(body, /invalidateAllRiderSessions\(riderId\)/);
  assert.ok(!body.includes("password_hash,"), "Must never select or return existing password_hash");
  assert.ok(!/\bnewPassword\b/.test(body), "Must only accept hashed password in repository");

  const srv = await fs.readFile(path.join(API_DIR, "server.mjs"), "utf-8");
  assert.match(srv, /reset-password/);
  assert.match(srv, /authorizeBranch\(branchId, "deliveries\.manage"\)/);
  assert.match(srv, /RIDER_PASSWORD_RESET/);
});

test("P2: changeRiderPassword verifies current password and revokes other sessions only", async () => {
  const repo = await fs.readFile(path.join(API_DIR, "db", "riderAuthRepository.mjs"), "utf-8");
  const start = repo.indexOf("export async function changeRiderPassword(");
  assert.ok(start >= 0);
  const body = repo.slice(start, start + 2200);

  assert.match(body, /verifyPasswordFn\(currentPassword, rider\.password_hash\)/);
  assert.match(body, /INVALID_CURRENT_PASSWORD/);
  assert.match(body, /WHERE rider_id = \$1 AND id <> \$2 AND revoked_at IS NULL/);
  assert.match(body, /invalidateAllRiderSessions\(riderId\)/);
});
