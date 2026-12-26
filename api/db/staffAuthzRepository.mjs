import crypto from "node:crypto";
import { getPool } from "./client.mjs";
import { authSessionCache } from "../lib/authSessionCache.mjs";
import {
  isValidMembershipStatus,
  isValidOperationalRole,
  sanitizeExtraPermissions,
} from "../lib/permissions.mjs";

const INVITE_TTL_MS = 48 * 60 * 60 * 1000; // 48 hours

function sha256(value) {
  return crypto.createHash("sha256").update(String(value)).digest("hex");
}

function mapMembershipRow(r) {
  return {
    id: r.id,
    userId: r.user_id,
    branchId: r.branch_id,
    role: r.role,
    status: r.status,
    extraPermissions: Array.isArray(r.extra_permissions) ? r.extra_permissions : [],
    userName: r.user_name ?? undefined,
    userEmail: r.user_email ?? undefined,
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at,
    updatedAt: r.updated_at instanceof Date ? r.updated_at.toISOString() : r.updated_at,
  };
}

async function appendAuthzAuditTx(client, {
  actor,
  targetUserId = null,
  branchId = null,
  action,
  previousState = null,
  newState = null,
  reason = null,
}) {
  const id = `aaud_${crypto.randomBytes(8).toString("hex")}`;
  await client.query(
    `INSERT INTO authorization_audit_logs (
      id, actor_id, actor_email, target_user_id, branch_id, action, previous_state, new_state, reason
    ) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb, $9)`,
    [
      id,
      actor?.id ?? null,
      String(actor?.email || "system"),
      targetUserId,
      branchId,
      action,
      previousState ? JSON.stringify(previousState) : null,
      newState ? JSON.stringify(newState) : null,
      reason ? String(reason).slice(0, 500) : null,
    ]
  );
}

export async function listUserMemberships(userId) {
  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT * FROM staff_branch_memberships WHERE user_id = $1 ORDER BY branch_id ASC`,
    [userId]
  );
  return rows.map(mapMembershipRow);
}

export async function listBranchMemberships(branchId) {
  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT m.*, u.name AS user_name, u.email AS user_email
     FROM staff_branch_memberships m
     JOIN users u ON u.id = m.user_id
     WHERE m.branch_id = $1
     ORDER BY m.created_at ASC`,
    [branchId]
  );
  return rows.map(mapMembershipRow);
}

export async function createStaffInvitation({
  actor,
  name,
  email,
  branchId,
  role,
  extraPermissions = [],
  tempPasswordHash,
}) {
  if (!isValidOperationalRole(role)) {
    throw new Error("Invalid operational role.");
  }
  // Only central owner may invite branch_manager accounts (prevents peer/vertical escalation)
  if (actor?.role !== "owner" && role === "branch_manager") {
    return {
      forbidden: "role_escalation",
      error: "Only owners can invite branch_manager accounts.",
    };
  }
  const normalizedEmail = String(email || "").trim().toLowerCase();
  const cleanExtras = sanitizeExtraPermissions(role, extraPermissions);
  const rawToken = crypto.randomBytes(32).toString("base64url");
  const tokenHash = sha256(rawToken);
  const expiresAt = new Date(Date.now() + INVITE_TTL_MS).toISOString();

  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const branchCheck = await client.query(
      "SELECT id FROM branches WHERE id = $1 LIMIT 1",
      [branchId]
    );
    if (branchCheck.rows.length === 0) {
      await client.query("ROLLBACK");
      return { notFound: "branch" };
    }

    let userId;
    const existingUser = await client.query(
      "SELECT id, role, active FROM users WHERE email = $1 LIMIT 1",
      [normalizedEmail]
    );
    if (existingUser.rows.length > 0) {
      const targetUser = existingUser.rows[0];
      if (targetUser.role === "owner") {
        await client.query("ROLLBACK");
        return {
          forbidden: "owner_target",
          error: "Owner accounts cannot be invited through branch staff invitations.",
        };
      }
      userId = targetUser.id;
    } else {
      userId = `usr_${crypto.randomBytes(8).toString("hex")}`;
      await client.query(
        `INSERT INTO users (id, name, email, password_hash, role, branch_id, active)
         VALUES ($1, $2, $3, $4, 'manager', $5, FALSE)`,
        [userId, String(name || normalizedEmail).trim(), normalizedEmail, tempPasswordHash, branchId]
      );
    }

    const memId = `smem_${crypto.randomBytes(8).toString("hex")}`;
    const { rows: memRows } = await client.query(
      `INSERT INTO staff_branch_memberships (id, user_id, branch_id, role, status, extra_permissions)
       VALUES ($1, $2, $3, $4, 'invited', $5::jsonb)
       ON CONFLICT (user_id, branch_id)
       DO UPDATE SET role = EXCLUDED.role, extra_permissions = EXCLUDED.extra_permissions,
                     status = CASE WHEN staff_branch_memberships.status = 'active' THEN 'active' ELSE 'invited' END,
                     updated_at = NOW()
       RETURNING *`,
      [memId, userId, branchId, role, JSON.stringify(cleanExtras)]
    );

    const invId = `sinv_${crypto.randomBytes(8).toString("hex")}`;
    await client.query(
      `INSERT INTO staff_invitations (id, user_id, branch_id, role, token_hash, invited_by, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7::timestamptz)`,
      [invId, userId, branchId, role, tokenHash, actor?.id ?? null, expiresAt]
    );

    await appendAuthzAuditTx(client, {
      actor,
      targetUserId: userId,
      branchId,
      action: "STAFF_INVITED",
      newState: { role, status: memRows[0].status, extraPermissions: cleanExtras },
    });

    await client.query("COMMIT");
    return {
      invitationId: invId,
      rawToken,
      expiresAt,
      membership: mapMembershipRow(memRows[0]),
    };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function acceptStaffInvitation({ rawToken, passwordHash }) {
  const tokenHash = sha256(rawToken);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    const { rows } = await client.query(
      `UPDATE staff_invitations
       SET accepted_at = NOW()
       WHERE token_hash = $1
         AND accepted_at IS NULL
         AND revoked_at IS NULL
         AND expires_at > NOW()
       RETURNING *`,
      [tokenHash]
    );
    if (rows.length === 0) {
      await client.query("ROLLBACK");
      return null;
    }

    const inv = rows[0];
    const userRes = await client.query(
      "SELECT id, role, active FROM users WHERE id = $1 FOR UPDATE",
      [inv.user_id]
    );
    if (userRes.rows.length === 0 || userRes.rows[0].role === "owner") {
      await client.query("ROLLBACK");
      return null;
    }

    // Never overwrite an already-active user's password; only initialize newly invited inactive accounts.
    if (!userRes.rows[0].active) {
      await client.query(
        `UPDATE users
         SET password_hash = $2, active = TRUE
         WHERE id = $1`,
        [inv.user_id, passwordHash]
      );
    }

    const { rows: memRows } = await client.query(
      `UPDATE staff_branch_memberships
       SET status = 'active', updated_at = NOW()
       WHERE user_id = $1 AND branch_id = $2
       RETURNING *`,
      [inv.user_id, inv.branch_id]
    );

    await appendAuthzAuditTx(client, {
      actor: { id: inv.user_id, email: "self-accept" },
      targetUserId: inv.user_id,
      branchId: inv.branch_id,
      action: "STAFF_INVITATION_ACCEPTED",
      newState: { role: inv.role, status: "active" },
    });

    await client.query("COMMIT");
    return {
      userId: inv.user_id,
      branchId: inv.branch_id,
      membership: memRows[0] ? mapMembershipRow(memRows[0]) : null,
    };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function updateBranchMembership({
  actor,
  branchId,
  targetUserId,
  role,
  status,
  extraPermissions,
  reason = null,
}) {
  if (role !== undefined && !isValidOperationalRole(role)) {
    throw new Error("Invalid operational role.");
  }
  if (status !== undefined && !isValidMembershipStatus(status)) {
    throw new Error("Invalid membership status.");
  }

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    const curRes = await client.query(
      `SELECT * FROM staff_branch_memberships
       WHERE user_id = $1 AND branch_id = $2
       FOR UPDATE`,
      [targetUserId, branchId]
    );
    if (curRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return null;
    }
    const cur = curRes.rows[0];
    const targetUserRes = await client.query(
      "SELECT id, role FROM users WHERE id = $1 LIMIT 1",
      [targetUserId]
    );
    const targetRole = targetUserRes.rows[0]?.role;
    if (actor?.role !== "owner") {
      if (targetRole === "owner") {
        await client.query("ROLLBACK");
        return {
          forbidden: "owner_target",
          error: "Only owners can modify owner memberships.",
        };
      }
      if (actor?.id && actor.id === targetUserId) {
        await client.query("ROLLBACK");
        return {
          forbidden: "self_escalation",
          error: "Staff members cannot modify their own branch membership.",
        };
      }
      if (
        (role !== undefined && role === "branch_manager") ||
        cur.role === "branch_manager"
      ) {
        await client.query("ROLLBACK");
        return {
          forbidden: "role_escalation",
          error: "Only owners can manage branch_manager memberships.",
        };
      }
    }

    const nextRole = role ?? cur.role;
    const nextStatus = status ?? cur.status;
    const nextExtras =
      extraPermissions !== undefined
        ? sanitizeExtraPermissions(nextRole, extraPermissions)
        : sanitizeExtraPermissions(nextRole, cur.extra_permissions);

    const { rows } = await client.query(
      `UPDATE staff_branch_memberships
       SET role = $3, status = $4, extra_permissions = $5::jsonb, updated_at = NOW()
       WHERE user_id = $1 AND branch_id = $2
       RETURNING *`,
      [targetUserId, branchId, nextRole, nextStatus, JSON.stringify(nextExtras)]
    );

    // B2.6: Invalidate ALL active staff sessions on any security-sensitive change
    const securityChanged =
      nextRole !== cur.role ||
      nextStatus !== cur.status ||
      JSON.stringify(nextExtras) !== JSON.stringify(cur.extra_permissions ?? []);
    if (securityChanged) {
      await client.query("DELETE FROM sessions WHERE user_id = $1", [targetUserId]);
    }

    await appendAuthzAuditTx(client, {
      actor,
      targetUserId,
      branchId,
      action:
        nextStatus === "revoked"
          ? "MEMBERSHIP_REVOKED"
          : nextStatus === "suspended"
            ? "MEMBERSHIP_SUSPENDED"
            : "MEMBERSHIP_UPDATED",
      previousState: {
        role: cur.role,
        status: cur.status,
        extraPermissions: cur.extra_permissions ?? [],
      },
      newState: {
        role: nextRole,
        status: nextStatus,
        extraPermissions: nextExtras,
      },
      reason,
    });

    await client.query("COMMIT");
    if (securityChanged) {
      await authSessionCache.invalidateAllStaffSessions(targetUserId);
    }
    return {
      membership: mapMembershipRow(rows[0]),
      sessionsInvalidated: securityChanged,
    };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function listAuthzAuditLogs(branchId, limit = 100) {
  const safeLimit = Math.max(1, Math.min(200, Number(limit) || 100));
  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT * FROM authorization_audit_logs
     WHERE branch_id = $1
     ORDER BY created_at DESC
     LIMIT $2`,
    [branchId, safeLimit]
  );
  return rows.map((r) => ({
    id: r.id,
    actorId: r.actor_id,
    actorEmail: r.actor_email,
    targetUserId: r.target_user_id,
    branchId: r.branch_id,
    action: r.action,
    previousState: r.previous_state,
    newState: r.new_state,
    reason: r.reason,
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at,
  }));
}
