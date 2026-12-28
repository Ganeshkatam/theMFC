import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const API_ROOT = path.resolve(__dirname, "..");
const ADMIN_ROOT = path.resolve(__dirname, "..", "..", "admin", "src");

test("staffAuthzRepository auto-revokes stale pending invites and invalidates sessions on account/security edits", () => {
  const repo = fs.readFileSync(path.join(API_ROOT, "db/staffAuthzRepository.mjs"), "utf8");
  assert.match(repo, /UPDATE staff_invitations\s+SET revoked_at = NOW\(\)\s+WHERE user_id = \$1 AND branch_id = \$2/s);
  assert.match(repo, /At least one active owner account is required\./);
  assert.match(repo, /You cannot deactivate your own active account\./);
  assert.match(repo, /You cannot change your own role\./);
  assert.match(repo, /export async function forceRevokeUserSessions\(/);
  assert.match(repo, /export async function revokeStaffInvitation\(/);
  assert.match(repo, /export async function listStaffWithDetails\(/);
  assert.match(repo, /export async function listStaffInvitations\(/);
  assert.match(repo, /export async function listAllBranchMemberships\(/);
  assert.match(repo, /export async function listAllAuthzAuditLogs\(/);
});

test("server.mjs wires owner-only unified staff lifecycle routes", () => {
  const server = fs.readFileSync(path.join(API_ROOT, "server.mjs"), "utf8");
  assert.match(server, /pathname === "\/admin\/v1\/staff-memberships"/);
  assert.match(server, /pathname === "\/admin\/v1\/staff-invitations"/);
  assert.match(server, /pathname === "\/admin\/v1\/authz-audit-logs"/);
  assert.match(server, /staff-invitations\\\/\(\[\^\/\]\+\)/);
  assert.match(server, /revoke-sessions/);
  assert.match(server, /listStaffWithDetails\(\)/);
  assert.match(server, /updateStaffAccount\(/);
});

test("Admin Staff & Access UI uses unified modals, CustomSelect, and confirmation dialogs without native select", () => {
  const view = fs.readFileSync(path.join(ADMIN_ROOT, "components/views/StaffView.tsx"), "utf8");
  const createView = fs.readFileSync(path.join(ADMIN_ROOT, "components/views/StaffCreateView.tsx"), "utf8");
  const addModal = fs.readFileSync(path.join(ADMIN_ROOT, "features/staff/AddOrInviteStaffModal.tsx"), "utf8");
  const editModal = fs.readFileSync(path.join(ADMIN_ROOT, "features/staff/EditStaffModal.tsx"), "utf8");

  for (const [name, src] of [
    ["StaffView", view],
    ["StaffCreateView", createView],
    ["AddOrInviteStaffModal", addModal],
    ["EditStaffModal", editModal],
  ]) {
    assert.doesNotMatch(src, /<select\b/, `${name} must use CustomSelect instead of native <select>`);
  }

  assert.match(view, /AddOrInviteStaffModal/);
  assert.match(view, /EditStaffModal/);
  assert.match(view, /ConfirmActionModal/);
  assert.match(view, /All Branches/);
  assert.match(view, /Access Log/);
});
