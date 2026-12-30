import crypto from "node:crypto";
import { getPool } from "./client.mjs";
import { authSessionCache } from "../lib/authSessionCache.mjs";
import {
  clearRiderPresence,
  getRiderPresenceBatch,
  recordRiderHeartbeat,
  resolveRiderPresence,
} from "../lib/riderPresence.mjs";
import { isValidRiderStatus } from "../lib/deliveryWorkflow.mjs";
import { appendRiderNotificationTx } from "./riderOpsRepository.mjs";

const RIDER_SESSION_TTL_MS = 12 * 60 * 60 * 1000;

function sha256(value) {
  return crypto.createHash("sha256").update(String(value)).digest("hex");
}

function mapRiderRow(r) {
  return {
    id: r.id,
    riderCode: r.rider_code ?? null,
    name: r.name,
    email: r.email,
    phone: r.phone,
    gender: r.gender ?? null,
    avatarUrl: r.avatar_url ?? null,
    status: r.status,
    available: Boolean(r.available),
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at,
    updatedAt: r.updated_at instanceof Date ? r.updated_at.toISOString() : r.updated_at,
  };
}

const RIDER_CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

function formatRiderBranchCode(branchId) {
  const slug = String(branchId || "").trim().toLowerCase();
  if (slug === "thagarapuvalasa") return "THG";
  if (slug === "sangivalasa") return "SNG";
  const letters = slug.replace(/[^a-z]/g, "").toUpperCase();
  return (letters.slice(0, 3) || "GEN").padEnd(3, "X");
}

function getIstTwoDigitYear(now = new Date()) {
  const yearStr = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    year: "2-digit",
  }).format(now);
  return yearStr.padStart(2, "0").slice(-2);
}

export function generateRiderCode(branchId, now = new Date()) {
  const branchCode = formatRiderBranchCode(branchId);
  const yy = getIstTwoDigitYear(now);
  let suffix = "";
  for (let i = 0; i < 4; i += 1) {
    suffix += RIDER_CODE_ALPHABET[crypto.randomInt(RIDER_CODE_ALPHABET.length)];
  }
  return `MFC-${branchCode}-${yy}-${suffix}`;
}

export async function createRider({ name, email, phone, gender = null, passwordHash, branchId }) {
  const normalizedEmail = String(email || "").trim().toLowerCase();
  const normalizedPhone = String(phone || "").replace(/\s+/g, "");
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    const branchRes = await client.query("SELECT id FROM branches WHERE id = $1 LIMIT 1", [
      branchId,
    ]);
    if (branchRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return { notFound: "branch" };
    }

    const riderId = `rdr_${crypto.randomBytes(8).toString("hex")}`;
    let rows = null;
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const riderCode = generateRiderCode(branchId);
      await client.query("SAVEPOINT sp_rider_insert");
      try {
        const res = await client.query(
          `INSERT INTO riders (id, rider_code, name, email, phone, gender, password_hash, status, available)
           VALUES ($1, $2, $3, $4, $5, $6, $7, 'active', FALSE)
           RETURNING *`,
          [riderId, riderCode, String(name).trim(), normalizedEmail, normalizedPhone, gender ?? null, passwordHash]
        );
        await client.query("RELEASE SAVEPOINT sp_rider_insert");
        rows = res.rows;
        break;
      } catch (insertErr) {
        await client.query("ROLLBACK TO SAVEPOINT sp_rider_insert");
        await client.query("RELEASE SAVEPOINT sp_rider_insert");
        const isCodeCollision =
          insertErr?.code === "23505" &&
          String(insertErr?.constraint || "").includes("rider_code");
        if (isCodeCollision && attempt < 9) {
          continue;
        }
        throw insertErr;
      }
    }
    if (!rows) {
      throw new Error("Could not generate a unique rider code.");
    }

    const memId = `rmem_${crypto.randomBytes(8).toString("hex")}`;
    await client.query(
      `INSERT INTO rider_branch_memberships (id, rider_id, branch_id, status)
       VALUES ($1, $2, $3, 'active')`,
      [memId, riderId, branchId]
    );

    await client.query("COMMIT");
    return { rider: mapRiderRow(rows[0]), branchId };
  } catch (err) {
    await client.query("ROLLBACK");
    if (err?.code === "23505") {
      return { conflict: true };
    }
    throw err;
  } finally {
    client.release();
  }
}

export async function listBranchRiders(branchId) {
  const pool = getPool();
  const [ridersRes, activeRes] = await Promise.all([
    pool.query(
      `SELECT r.*, m.status AS membership_status, m.branch_id
       FROM rider_branch_memberships m
       JOIN riders r ON r.id = m.rider_id
       WHERE m.branch_id = $1
       ORDER BY r.name ASC`,
      [branchId]
    ),
    pool.query(
      `SELECT current_rider_id, COUNT(*)::int AS active_count
       FROM deliveries
       WHERE branch_id = $1
         AND current_rider_id IS NOT NULL
         AND status IN ('ASSIGNED', 'ACCEPTED', 'PICKED_UP')
       GROUP BY current_rider_id`,
      [branchId]
    ),
  ]);

  const activeByRider = new Map(
    activeRes.rows.map((r) => [r.current_rider_id, Number(r.active_count) || 0])
  );
  const presenceMap = await getRiderPresenceBatch(ridersRes.rows.map((r) => r.id));
  const nowMs = Date.now();

  return ridersRes.rows.map((r) => {
    const mapped = mapRiderRow(r);
    const activeDeliveryCount = activeByRider.get(r.id) || 0;
    const presence = resolveRiderPresence({
      rider: mapped,
      presenceRecord: presenceMap.get(r.id) ?? null,
      activeDeliveryCount,
      nowMs,
    });
    return {
      ...mapped,
      branchId: r.branch_id,
      membershipStatus: r.membership_status,
      presence,
    };
  });
}

export async function updateRiderAccountStatus({
  branchId,
  riderId,
  status = undefined,
  gender = undefined,
  name = undefined,
  phone = undefined,
}) {
  if (status !== undefined && !isValidRiderStatus(status)) {
    return { invalid: true, error: "status must be active, suspended, or revoked." };
  }
  const hasName = name !== undefined;
  const cleanName = hasName ? String(name || "").trim() : null;
  if (hasName && (cleanName.length < 2 || cleanName.length > 80)) {
    return { invalid: true, error: "Name must be between 2 and 80 characters." };
  }
  const hasPhone = phone !== undefined;
  const cleanPhone = hasPhone ? String(phone || "").replace(/\s+/g, "") : null;
  if (hasPhone && (cleanPhone.length < 7 || cleanPhone.length > 20 || !/^\+?[0-9-]+$/.test(cleanPhone))) {
    return { invalid: true, error: "Enter a valid mobile number (7 to 20 digits)." };
  }

  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const memRes = await client.query(
      `SELECT * FROM rider_branch_memberships
       WHERE rider_id = $1 AND branch_id = $2
       FOR UPDATE`,
      [riderId, branchId]
    );
    if (memRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return null;
    }

    const nextStatus = status !== undefined ? status : memRes.rows[0].status;
    if (status !== undefined) {
      await client.query(
        `UPDATE rider_branch_memberships
         SET status = $3, updated_at = NOW()
         WHERE rider_id = $1 AND branch_id = $2`,
        [riderId, branchId, nextStatus]
      );
    }

    const riderRes = await client.query(
      `UPDATE riders
       SET status = CASE WHEN $2::text IS NULL THEN status ELSE $2::text END,
           available = CASE WHEN $2::text IS NULL OR $2::text = 'active' THEN available ELSE FALSE END,
           gender = CASE WHEN $3::boolean THEN $4::text ELSE gender END,
           name = CASE WHEN $5::boolean THEN $6::text ELSE name END,
           phone = CASE WHEN $7::boolean THEN $8::text ELSE phone END,
           updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [
        riderId,
        status ?? null,
        gender !== undefined,
        gender ?? null,
        hasName,
        cleanName,
        hasPhone,
        cleanPhone,
      ]
    );

    // Immediately revoke all rider sessions and deactivate push tokens on suspend/revoke
    let sessionsRevoked = false;
    if (status !== undefined && status !== "active") {
      await client.query(
        `UPDATE rider_sessions SET revoked_at = NOW() WHERE rider_id = $1 AND revoked_at IS NULL`,
        [riderId]
      );
      await client.query(
        `UPDATE rider_device_tokens SET active = FALSE, updated_at = NOW() WHERE rider_id = $1 AND active = TRUE`,
        [riderId]
      );
      sessionsRevoked = true;
    }

    await client.query("COMMIT");
    if (sessionsRevoked) {
      await Promise.all([
        authSessionCache.invalidateAllRiderSessions(riderId),
        clearRiderPresence(riderId),
      ]);
    } else if (gender !== undefined || hasName || hasPhone) {
      await authSessionCache.invalidateAllRiderSessions(riderId);
    }
    return {
      rider: mapRiderRow(riderRes.rows[0]),
      membershipStatus: nextStatus,
      sessionsRevoked,
    };
  } catch (err) {
    await client.query("ROLLBACK");
    if (err?.code === "23505") {
      return { conflict: true, error: "Another rider already uses this mobile number." };
    }
    throw err;
  } finally {
    client.release();
  }
}

export async function adminResetRiderPassword({ branchId, riderId, newPasswordHash }) {
  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const memRes = await client.query(
      `SELECT m.rider_id, b.short_name AS branch_name
       FROM rider_branch_memberships m
       LEFT JOIN branches b ON b.id = m.branch_id
       WHERE m.rider_id = $1 AND m.branch_id = $2
       FOR UPDATE OF m`,
      [riderId, branchId]
    );
    if (memRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return { ok: false, status: 404, code: "RIDER_NOT_FOUND", error: "Rider not found in this branch." };
    }

    const upd = await client.query(
      `UPDATE riders
       SET password_hash = $2, updated_at = NOW()
       WHERE id = $1
       RETURNING id`,
      [riderId, newPasswordHash]
    );
    if (upd.rowCount !== 1) {
      await client.query("ROLLBACK");
      return { ok: false, status: 404, code: "RIDER_NOT_FOUND", error: "Rider not found." };
    }

    // Revoke every active session & push token immediately so old credentials cannot persist
    await client.query(
      `UPDATE rider_sessions SET revoked_at = NOW() WHERE rider_id = $1 AND revoked_at IS NULL`,
      [riderId]
    );
    await client.query(
      `UPDATE rider_device_tokens SET active = FALSE, updated_at = NOW() WHERE rider_id = $1 AND active = TRUE`,
      [riderId]
    );

    const branchName = memRes.rows[0]?.branch_name || branchId;
    await appendRiderNotificationTx(client, {
      riderId,
      category: "branch",
      title: "Password reset by branch",
      body: `Your password was reset by ${branchName}. Please sign in with your new temporary password.`,
    });

    await client.query("COMMIT");
    await Promise.all([
      authSessionCache.invalidateAllRiderSessions(riderId),
      clearRiderPresence(riderId),
    ]);
    return { ok: true, sessionsRevoked: true };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function changeRiderPassword({
  riderId,
  currentSessionId = null,
  currentPassword,
  newPasswordHash,
  verifyPasswordFn,
}) {
  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const curRes = await client.query(
      `SELECT id, status, password_hash FROM riders WHERE id = $1 FOR UPDATE`,
      [riderId]
    );
    const rider = curRes.rows[0];
    if (!rider || rider.status !== "active") {
      await client.query("ROLLBACK");
      return { ok: false, status: 403, code: "ACCOUNT_REVOKED", error: "Rider account is not active." };
    }
    if (!verifyPasswordFn(currentPassword, rider.password_hash)) {
      await client.query("ROLLBACK");
      return { ok: false, status: 403, code: "INVALID_CURRENT_PASSWORD", error: "Current password is incorrect." };
    }

    await client.query(
      `UPDATE riders SET password_hash = $2, updated_at = NOW() WHERE id = $1`,
      [riderId, newPasswordHash]
    );

    // Revoke all other sessions while preserving the current authenticated session
    if (currentSessionId) {
      await client.query(
        `UPDATE rider_sessions
         SET revoked_at = NOW()
         WHERE rider_id = $1 AND id <> $2 AND revoked_at IS NULL`,
        [riderId, currentSessionId]
      );
    } else {
      await client.query(
        `UPDATE rider_sessions SET revoked_at = NOW() WHERE rider_id = $1 AND revoked_at IS NULL`,
        [riderId]
      );
    }

    await client.query("COMMIT");
    await authSessionCache.invalidateAllRiderSessions(riderId);
    return { ok: true };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function findRiderByEmail(email) {
  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT * FROM riders WHERE email = $1 LIMIT 1`,
    [String(email || "").trim().toLowerCase()]
  );
  if (!rows[0]) return null;
  return {
    ...mapRiderRow(rows[0]),
    passwordHash: rows[0].password_hash,
  };
}

export async function createRiderSession({ riderId, userAgent = "", ipAddress = "" }) {
  const rawToken = crypto.randomBytes(32).toString("base64url");
  const tokenHash = sha256(rawToken);
  const id = `rses_${crypto.randomBytes(8).toString("hex")}`;
  const expiresAt = new Date(Date.now() + RIDER_SESSION_TTL_MS).toISOString();
  const pool = getPool();

  await pool.query(
    `DELETE FROM rider_sessions WHERE expires_at <= NOW() OR revoked_at IS NOT NULL`
  );
  await pool.query(
    `INSERT INTO rider_sessions (id, rider_id, token_hash, user_agent, ip_address, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6::timestamptz)`,
    [
      id,
      riderId,
      tokenHash,
      String(userAgent).slice(0, 200),
      String(ipAddress).slice(0, 80),
      expiresAt,
    ]
  );

  return {
    sessionId: id,
    rawToken,
    maxAgeSeconds: Math.floor(RIDER_SESSION_TTL_MS / 1000),
    expiresAt,
  };
}

export async function findActiveRiderSession(rawToken) {
  if (!rawToken) return null;
  const tokenHash = sha256(rawToken);
  const cached = await authSessionCache.getRiderSession(tokenHash);
  if (cached) return cached;

  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT s.id AS session_id, s.expires_at, r.*
     FROM rider_sessions s
     JOIN riders r ON r.id = s.rider_id
     WHERE s.token_hash = $1
       AND s.revoked_at IS NULL
       AND s.expires_at > NOW()
       AND r.status = 'active'
     LIMIT 1`,
    [tokenHash]
  );
  if (!rows[0]) return null;

  const memRes = await pool.query(
    `SELECT branch_id, status FROM rider_branch_memberships WHERE rider_id = $1 AND status = 'active'`,
    [rows[0].id]
  );

  const expiresAt =
    rows[0].expires_at instanceof Date
      ? rows[0].expires_at.toISOString()
      : rows[0].expires_at;
  const session = {
    sessionId: rows[0].session_id,
    rider: mapRiderRow(rows[0]),
    activeBranches: memRes.rows.map((m) => m.branch_id),
  };
  await authSessionCache.setRiderSession(tokenHash, session.rider.id, session, expiresAt);
  return session;
}

export async function revokeRiderSessionByToken(rawToken) {
  if (!rawToken) return;
  const pool = getPool();
  const tokenHash = sha256(rawToken);
  await pool.query(
    `UPDATE rider_sessions SET revoked_at = NOW() WHERE token_hash = $1 AND revoked_at IS NULL`,
    [tokenHash]
  );
  await authSessionCache.invalidateRiderSession(tokenHash);
}

export async function setRiderAvailability(riderId, available) {
  const pool = getPool();
  const { rows } = await pool.query(
    `UPDATE riders
     SET available = $2, updated_at = NOW()
     WHERE id = $1 AND status = 'active'
     RETURNING *`,
    [riderId, Boolean(available)]
  );
  if (rows[0]) {
    await Promise.all([
      authSessionCache.invalidateAllRiderSessions(riderId),
      Boolean(available) ? recordRiderHeartbeat({ riderId }) : clearRiderPresence(riderId),
    ]);
  }
  return rows[0] ? mapRiderRow(rows[0]) : null;
}

export async function updateRiderProfile(riderId, { name }) {
  const cleanName = String(name || "").trim();
  if (cleanName.length < 2 || cleanName.length > 80) {
    return { invalid: true };
  }
  const pool = getPool();
  const { rows } = await pool.query(
    `UPDATE riders
     SET name = $2, updated_at = NOW()
     WHERE id = $1 AND status = 'active'
     RETURNING *`,
    [riderId, cleanName]
  );
  if (!rows[0]) return null;
  await authSessionCache.invalidateAllRiderSessions(riderId);
  return mapRiderRow(rows[0]);
}

export async function updateRiderAvatar(riderId, avatarUrl) {
  const pool = getPool();
  const curRes = await pool.query(
    `SELECT avatar_url FROM riders WHERE id = $1 AND status = 'active' LIMIT 1`,
    [riderId]
  );
  if (curRes.rows.length === 0) return null;
  const previousAvatarUrl = curRes.rows[0].avatar_url ?? null;

  const { rows } = await pool.query(
    `UPDATE riders
     SET avatar_url = $2, updated_at = NOW()
     WHERE id = $1 AND status = 'active'
     RETURNING *`,
    [riderId, avatarUrl ?? null]
  );
  if (!rows[0]) return null;
  await authSessionCache.invalidateAllRiderSessions(riderId);
  return {
    rider: mapRiderRow(rows[0]),
    previousAvatarUrl,
  };
}

export async function upsertRiderDeviceToken({ riderId, token, platform = "android" }) {
  const safePlatform = ["android", "ios", "web"].includes(platform) ? platform : "android";
  const pool = getPool();
  const id = `rdt_${crypto.randomBytes(8).toString("hex")}`;
  const { rows } = await pool.query(
    `INSERT INTO rider_device_tokens (id, rider_id, platform, token, active, last_seen_at, updated_at)
     VALUES ($1, $2, $3, $4, TRUE, NOW(), NOW())
     ON CONFLICT (token)
     DO UPDATE SET
       rider_id = EXCLUDED.rider_id,
       platform = EXCLUDED.platform,
       active = TRUE,
       last_seen_at = NOW(),
       updated_at = NOW()
     RETURNING id, platform, active, last_seen_at`,
    [id, riderId, safePlatform, String(token).trim()]
  );
  return rows[0];
}

export async function deactivateRiderDeviceToken({ riderId, token }) {
  const pool = getPool();
  const res = await pool.query(
    `UPDATE rider_device_tokens
     SET active = FALSE, updated_at = NOW()
     WHERE rider_id = $1 AND token = $2`,
    [riderId, String(token).trim()]
  );
  return res.rowCount > 0;
}

export async function deactivatePushTokenValue(token) {
  const pool = getPool();
  await pool.query(
    `UPDATE rider_device_tokens
     SET active = FALSE, updated_at = NOW()
     WHERE token = $1`,
    [String(token).trim()]
  );
}

export async function listActiveRiderDeviceTokens(riderId, branchId = null) {
  const pool = getPool();
  if (branchId) {
    const { rows } = await pool.query(
      `SELECT t.token, t.platform
       FROM rider_device_tokens t
       JOIN riders r ON r.id = t.rider_id
       JOIN rider_branch_memberships m
         ON m.rider_id = r.id AND m.branch_id = $2 AND m.status = 'active'
       WHERE t.rider_id = $1 AND t.active = TRUE AND r.status = 'active'`,
      [riderId, branchId]
    );
    return rows;
  }
  const { rows } = await pool.query(
    `SELECT t.token, t.platform
     FROM rider_device_tokens t
     JOIN riders r ON r.id = t.rider_id
     WHERE t.rider_id = $1 AND t.active = TRUE AND r.status = 'active'`,
    [riderId]
  );
  return rows;
}
