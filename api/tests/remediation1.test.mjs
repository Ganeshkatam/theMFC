/**
 * Lightweight structural checks for Remediation 1 (DEF-001, DEF-002, DEF-004, DEF-006, DEF-010).
 * NOTE (DEF-024): These are NOT counted as behavioral certification.
 * Live behavioral HTTP assertions execute in `api/tests/e2e/workflows.e2e.mjs` under `mfc_app_role`.
 */
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

test("DEF-001: findActiveSessionUser returns active boolean so authorizeBranch succeeds", async () => {
  const repo = await fs.readFile(path.join(__dirname, "..", "db", "repository.mjs"), "utf-8");
  const start = repo.indexOf("export async function findActiveSessionUser");
  const body = repo.slice(start, start + 600);
  assert.ok(body.includes("u.active"), "Must select u.active");
  assert.ok(body.includes("active: Boolean(rows[0].active)"), "Must return active boolean");
});

test("DEF-002: authenticateRequest returns tokenHash and change-password returns clean contract", async () => {
  const server = await fs.readFile(path.join(__dirname, "..", "server.mjs"), "utf-8");
  const authIdx = server.indexOf("async function authenticateRequest(req)");
  const authBody = server.slice(authIdx, authIdx + 320);
  assert.ok(authBody.includes("return { user, tokenHash }"));

  const chgIdx = server.indexOf('pathname === "/auth/change-password"');
  const chgBody = server.slice(chgIdx, chgIdx + 1600);
  assert.ok(chgBody.includes("sessionsRevoked: revokeOthers"));
  assert.ok(!chgBody.includes("cacheStats"));
});

test("DEF-004 & DEF-006: global menu, upload, staff, and audit-logs enforce owner role", async () => {
  const server = await fs.readFile(path.join(__dirname, "..", "server.mjs"), "utf-8");
  for (const route of [
    'req.method === "PATCH" && pathname === "/menu"',
    'req.method === "POST" && pathname === "/menu"',
    'req.method === "POST" && pathname === "/admin/upload-image"',
    'req.method === "GET" && pathname === "/admin/staff"',
    'req.method === "GET" && pathname === "/admin/audit-logs"',
  ]) {
    const idx = server.indexOf(route);
    assert.ok(idx !== -1, `Route not found: ${route}`);
    const slice = server.slice(idx, idx + 400);
    assert.ok(slice.includes('auth.user.role !== "owner"'), `Owner check missing on ${route}`);
  }
});

test("DEF-010: rider logout revokes Bearer token as well as cookie token", async () => {
  const server = await fs.readFile(path.join(__dirname, "..", "server.mjs"), "utf-8");
  const idx = server.indexOf('pathname === "/rider/auth/logout"');
  const slice = server.slice(idx, idx + 600);
  assert.ok(slice.includes("bearerToken"));
  assert.ok(slice.includes("cookies[RIDER_COOKIE_NAME] || bearerToken"));
});
