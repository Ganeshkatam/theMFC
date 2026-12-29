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
  gender = null,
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
        `INSERT INTO users (id, name, email, password_hash, role, branch_id, gender, active)
         VALUES ($1, $2, $3, $4, 'manager', $5, $6, FALSE)`,
        [userId, String(name || normalizedEmail).trim(), normalizedEmail, tempPasswordHash, branchId, gender ?? null]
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

    // Revoke any prior unaccepted invitations for the same user + branch so stale links cannot be reused
    await client.query(
      `UPDATE staff_invitations
       SET revoked_at = NOW()
       WHERE user_id = $1 AND branch_id = $2
         AND accepted_at IS NULL
         AND revoked_at IS NULL`,
      [userId, branchId]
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
    `SELECT l.*, b.short_name AS branch_name, u.email AS target_email, u.name AS target_name
     FROM authorization_audit_logs l
     LEFT JOIN branches b ON b.id = l.branch_id
     LEFT JOIN users u ON u.id = l.target_user_id
     WHERE l.branch_id = $1
     ORDER BY l.created_at DESC
     LIMIT $2`,
    [branchId, safeLimit]
  );
  return rows.map((r) => ({
    id: r.id,
    actorId: r.actor_id,
    actorEmail: r.actor_email,
    targetUserId: r.target_user_id,
    targetEmail: r.target_email ?? null,
    targetName: r.target_name ?? null,
    branchId: r.branch_id,
    branchName: r.branch_name ?? r.branch_id,
    action: r.action,
    previousState: r.previous_state,
    newState: r.new_state,
    reason: r.reason,
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at,
  }));
}

export async function listAllAuthzAuditLogs({ branchId = null, limit = 120 } = {}) {
  const safeLimit = Math.max(1, Math.min(250, Number(limit) || 120));
  const pool = getPool();
  const params = [];
  let where = "";
  if (branchId) {
    params.push(branchId);
    where = `WHERE l.branch_id = $${params.length}`;
  }
  params.push(safeLimit);
  const { rows } = await pool.query(
    `SELECT l.*, b.short_name AS branch_name, u.email AS target_email, u.name AS target_name
     FROM authorization_audit_logs l
     LEFT JOIN branches b ON b.id = l.branch_id
     LEFT JOIN users u ON u.id = l.target_user_id
     ${where}
     ORDER BY l.created_at DESC
     LIMIT $${params.length}`,
    params
  );
  return rows.map((r) => ({
    id: r.id,
    actorId: r.actor_id,
    actorEmail: r.actor_email,
    targetUserId: r.target_user_id,
    targetEmail: r.target_email ?? null,
    targetName: r.target_name ?? null,
    branchId: r.branch_id,
    branchName: r.branch_name ?? r.branch_id ?? "Global",
    action: r.action,
    previousState: r.previous_state,
    newState: r.new_state,
    reason: r.reason,
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at,
  }));
}

export async function listStaffWithDetails() {
  const pool = getPool();
  const [usersRes, membershipsRes, sessionsRes] = await Promise.all([
    pool.query(
      `SELECT id, name, email, role, branch_id, gender, active, created_at
       FROM users
       ORDER BY created_at ASC`
    ),
    pool.query(
      `SELECT m.*, b.short_name AS branch_name
       FROM staff_branch_memberships m
       LEFT JOIN branches b ON b.id = m.branch_id
       ORDER BY m.branch_id ASC`
    ),
    pool.query(
      `SELECT user_id, COUNT(*)::int AS active_sessions, MAX(expires_at) AS max_expires_at, MAX(created_at) AS last_login_at
       FROM sessions
       WHERE expires_at > NOW()
       GROUP BY user_id`
    ),
  ]);

  const memByUser = new Map();
  for (const m of membershipsRes.rows) {
    const list = memByUser.get(m.user_id) || [];
    list.push({
      ...mapMembershipRow(m),
      branchName: m.branch_name ?? m.branch_id,
    });
    memByUser.set(m.user_id, list);
  }
  const sessByUser = new Map(
    sessionsRes.rows.map((s) => [
      s.user_id,
      {
        activeSessionCount: Number(s.active_sessions || 0),
        lastLoginAt:
          s.last_login_at instanceof Date ? s.last_login_at.toISOString() : s.last_login_at ?? null,
      },
    ])
  );

  return usersRes.rows.map((u) => {
    const sess = sessByUser.get(u.id) || { activeSessionCount: 0, lastLoginAt: null };
    return {
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      branchId: u.branch_id,
      gender: u.gender ?? null,
      active: Boolean(u.active),
      createdAt: u.created_at instanceof Date ? u.created_at.toISOString() : u.created_at,
      activeSessionCount: sess.activeSessionCount,
      lastLoginAt: sess.lastLoginAt,
      memberships: memByUser.get(u.id) || [],
    };
  });
}

export async function listAllBranchMemberships({ branchId = null } = {}) {
  const pool = getPool();
  const params = [];
  let where = "";
  if (branchId) {
    params.push(branchId);
    where = `WHERE m.branch_id = $1`;
  }
  const { rows } = await pool.query(
    `SELECT m.*, u.name AS user_name, u.email AS user_email, u.active AS user_active,
            b.short_name AS branch_name
     FROM staff_branch_memberships m
     JOIN users u ON u.id = m.user_id
     LEFT JOIN branches b ON b.id = m.branch_id
     ${where}
     ORDER BY m.branch_id ASC, m.created_at DESC`,
    params
  );
  return rows.map((r) => ({
    ...mapMembershipRow(r),
    branchName: r.branch_name ?? r.branch_id,
    userActive: Boolean(r.user_active),
  }));
}

export async function listStaffInvitations({ branchId = null, status = "all" } = {}) {
  const pool = getPool();
  const params = [];
  const clauses = [];
  if (branchId) {
    params.push(branchId);
    clauses.push(`i.branch_id = $${params.length}`);
  }
  if (status === "pending") {
    clauses.push("i.accepted_at IS NULL AND i.revoked_at IS NULL AND i.expires_at > NOW()");
  } else if (status === "accepted") {
    clauses.push("i.accepted_at IS NOT NULL");
  } else if (status === "revoked") {
    clauses.push("i.revoked_at IS NOT NULL");
  } else if (status === "expired") {
    clauses.push("i.accepted_at IS NULL AND i.revoked_at IS NULL AND i.expires_at <= NOW()");
  }
  const where = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";

  const { rows } = await pool.query(
    `SELECT i.id, i.user_id, i.branch_id, i.role, i.invited_by,
            i.expires_at, i.accepted_at, i.revoked_at, i.created_at,
            u.name AS user_name, u.email AS user_email,
            b.short_name AS branch_name,
            inv.email AS invited_by_email
     FROM staff_invitations i
     JOIN users u ON u.id = i.user_id
     LEFT JOIN branches b ON b.id = i.branch_id
     LEFT JOIN users inv ON inv.id = i.invited_by
     ${where}
     ORDER BY i.created_at DESC
     LIMIT 150`,
    params
  );

  return rows.map((r) => {
    const expiresMs = r.expires_at ? new Date(r.expires_at).getTime() : 0;
    const derivedStatus = r.accepted_at
      ? "accepted"
      : r.revoked_at
        ? "revoked"
        : expiresMs <= Date.now()
          ? "expired"
          : "pending";
    return {
      id: r.id,
      userId: r.user_id,
      userName: r.user_name,
      userEmail: r.user_email,
      branchId: r.branch_id,
      branchName: r.branch_name ?? r.branch_id,
      role: r.role,
      status: derivedStatus,
      invitedByEmail: r.invited_by_email ?? "system",
      expiresAt: r.expires_at instanceof Date ? r.expires_at.toISOString() : r.expires_at,
      acceptedAt: r.accepted_at instanceof Date ? r.accepted_at.toISOString() : r.accepted_at ?? null,
      revokedAt: r.revoked_at instanceof Date ? r.revoked_at.toISOString() : r.revoked_at ?? null,
      createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at,
    };
  });
}

export async function revokeStaffInvitation({
  actor,
  branchId,
  invitationId,
  reason = "Invitation cancelled by admin",
}) {
  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const curRes = await client.query(
      `SELECT id, user_id, branch_id, role, accepted_at, revoked_at
       FROM staff_invitations
       WHERE id = $1 AND branch_id = $2
       FOR UPDATE`,
      [invitationId, branchId]
    );
    if (curRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return { notFound: true };
    }
    const cur = curRes.rows[0];
    if (cur.accepted_at) {
      await client.query("ROLLBACK");
      return { conflict: "already_accepted", error: "Accepted invitations cannot be cancelled." };
    }
    if (cur.revoked_at) {
      await client.query("ROLLBACK");
      return { conflict: "already_revoked", error: "Invitation is already revoked." };
    }

    const { rows } = await client.query(
      `UPDATE staff_invitations
       SET revoked_at = NOW()
       WHERE id = $1
       RETURNING id, revoked_at`,
      [invitationId]
    );

    await appendAuthzAuditTx(client, {
      actor,
      targetUserId: cur.user_id,
      branchId,
      action: "STAFF_INVITATION_REVOKED",
      previousState: { invitationId, role: cur.role, status: "pending" },
      newState: { invitationId, role: cur.role, status: "revoked" },
      reason,
    });

    await client.query("COMMIT");
    return {
      ok: true,
      invitationId: rows[0].id,
      revokedAt:
        rows[0].revoked_at instanceof Date ? rows[0].revoked_at.toISOString() : rows[0].revoked_at,
    };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function updateStaffAccount({
  actor,
  targetUserId,
  name,
  role,
  branchId,
  gender = undefined,
  active,
  reason = null,
}) {
  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const curRes = await client.query(
      "SELECT id, name, email, role, branch_id, gender, active FROM users WHERE id = $1 FOR UPDATE",
      [targetUserId]
    );
    if (curRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return { notFound: true };
    }
    const cur = curRes.rows[0];

    if (actor?.id === targetUserId) {
      if (active === false) {
        await client.query("ROLLBACK");
        return { badRequest: "You cannot deactivate your own active account." };
      }
      if (role !== undefined && role !== cur.role) {
        await client.query("ROLLBACK");
        return { badRequest: "You cannot change your own role." };
      }
    }

    const nextName = name !== undefined ? String(name).trim() : cur.name;
    if (!nextName || nextName.length < 2) {
      await client.query("ROLLBACK");
      return { badRequest: "Name must be at least 2 characters." };
    }
    const nextRole = role !== undefined ? role : cur.role;
    if (nextRole !== "owner" && nextRole !== "manager") {
      await client.query("ROLLBACK");
      return { badRequest: "Role must be owner or manager." };
    }
    const nextBranchId =
      nextRole === "owner"
        ? null
        : branchId !== undefined
          ? branchId
          : cur.branch_id;
    const nextActive = active !== undefined ? Boolean(active) : Boolean(cur.active);
    const nextGender = gender !== undefined ? gender : (cur.gender ?? null);

    if (nextRole === "manager" && nextBranchId) {
      const bCheck = await client.query("SELECT id FROM branches WHERE id = $1 LIMIT 1", [
        nextBranchId,
      ]);
      if (bCheck.rows.length === 0) {
        await client.query("ROLLBACK");
        return { badRequest: "Selected branch does not exist." };
      }
    }

    // Prevent removing the last active owner
    if (cur.role === "owner" && cur.active && (nextRole !== "owner" || !nextActive)) {
      const ownersRes = await client.query(
        "SELECT COUNT(*)::int AS cnt FROM users WHERE role = 'owner' AND active = TRUE AND id <> $1",
        [targetUserId]
      );
      if (Number(ownersRes.rows[0]?.cnt || 0) === 0) {
        await client.query("ROLLBACK");
        return { badRequest: "At least one active owner account is required." };
      }
    }

    const { rows } = await client.query(
      `UPDATE users
       SET name = $2, role = $3, branch_id = $4, gender = $5, active = $6
       WHERE id = $1
       RETURNING id, name, email, role, branch_id, gender, active, created_at`,
      [targetUserId, nextName, nextRole, nextBranchId, nextGender, nextActive]
    );

    const securityChanged =
      nextRole !== cur.role ||
      nextBranchId !== cur.branch_id ||
      nextActive !== Boolean(cur.active);

    let revokedSessions = 0;
    if (securityChanged) {
      const delRes = await client.query("DELETE FROM sessions WHERE user_id = $1", [targetUserId]);
      revokedSessions = Number(delRes.rowCount || 0);
    }

    await appendAuthzAuditTx(client, {
      actor,
      targetUserId,
      branchId: nextBranchId ?? cur.branch_id ?? null,
      action:
        nextActive !== Boolean(cur.active)
          ? nextActive
            ? "STAFF_REACTIVATED"
            : "STAFF_DEACTIVATED"
          : "STAFF_ACCOUNT_UPDATED",
      previousState: {
        name: cur.name,
        role: cur.role,
        branchId: cur.branch_id,
        gender: cur.gender ?? null,
        active: Boolean(cur.active),
      },
      newState: {
        name: nextName,
        role: nextRole,
        branchId: nextBranchId,
        gender: nextGender,
        active: nextActive,
      },
      reason,
    });

    await client.query("COMMIT");
    await authSessionCache.invalidateAllStaffSessions(targetUserId);

    const u = rows[0];
    return {
      ok: true,
      staff: {
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        branchId: u.branch_id,
        gender: u.gender ?? null,
        active: Boolean(u.active),
        createdAt: u.created_at instanceof Date ? u.created_at.toISOString() : u.created_at,
      },
      sessionsInvalidated: securityChanged,
      revokedSessions,
    };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function forceRevokeUserSessions({
  actor,
  targetUserId,
  reason = "Force sign-out by owner",
}) {
  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const uRes = await client.query(
      "SELECT id, email, role, branch_id FROM users WHERE id = $1 LIMIT 1",
      [targetUserId]
    );
    if (uRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return { notFound: true };
    }
    const target = uRes.rows[0];
    const delRes = await client.query("DELETE FROM sessions WHERE user_id = $1", [targetUserId]);
    const count = Number(delRes.rowCount || 0);

    await appendAuthzAuditTx(client, {
      actor,
      targetUserId,
      branchId: target.branch_id ?? null,
      action: "STAFF_SESSIONS_REVOKED",
      newState: { revokedSessions: count },
      reason,
    });

    await client.query("COMMIT");
    await authSessionCache.invalidateAllStaffSessions(targetUserId);
    return { ok: true, revokedSessions: count, targetEmail: target.email };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}
