import crypto from "node:crypto";
import { getPool } from "./client.mjs";
import { authSessionCache } from "../lib/authSessionCache.mjs";

const CUSTOMER_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const EMAIL_VERIFY_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const PASSWORD_RESET_TTL_MS = 30 * 60 * 1000; // 30 minutes

function sha256(value) {
  return crypto.createHash("sha256").update(String(value)).digest("hex");
}

function formatDateOnly(val) {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  const str = String(val).trim();
  return /^\d{4}-\d{2}-\d{2}/.test(str) ? str.slice(0, 10) : null;
}

function mapCustomerRow(r) {
  return {
    id: r.id,
    name: r.name,
    email: r.email,
    phone: r.phone || null,
    phoneVerified: Boolean(r.phone_verified),
    phoneVerifiedAt:
      r.phone_verified_at instanceof Date
        ? r.phone_verified_at.toISOString()
        : r.phone_verified_at ?? null,
    dateOfBirth: formatDateOnly(r.date_of_birth),
    gender: r.gender || null,
    city: r.city || null,
    emailVerified: Boolean(r.email_verified),
    emailVerifiedAt:
      r.email_verified_at instanceof Date
        ? r.email_verified_at.toISOString()
        : r.email_verified_at ?? null,
    active: Boolean(r.active),
    createdAt:
      r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at,
  };
}

function mapAddressRow(r) {
  return {
    id: r.id,
    tag: r.tag,
    recipientName: r.recipient_name || "",
    contactNumber: r.contact_number || "",
    doorNo: r.door_no,
    addressLine2: r.address_line_2 || "",
    street: r.street,
    locality: r.locality || "",
    city: r.city || "",
    state: r.state || "",
    pin: r.pin,
    deliveryInstructions: r.delivery_instructions || "",
    ...(typeof r.latitude === "number" ? { latitude: r.latitude } : {}),
    ...(typeof r.longitude === "number" ? { longitude: r.longitude } : {}),
    isDefault: Boolean(r.is_default),
    createdAt:
      r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at,
  };
}

export function isValidEmail(email) {
  const s = String(email || "").trim().toLowerCase();
  return s.length >= 5 && s.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
}

export function isStrongPassword(password) {
  const s = String(password || "");
  return s.length >= 8 && s.length <= 128;
}

export async function findCustomerByEmail(email) {
  const pool = getPool();
  const { rows } = await pool.query(
    "SELECT * FROM customers WHERE email = $1 LIMIT 1",
    [String(email || "").trim().toLowerCase()]
  );
  return rows[0] ? { ...mapCustomerRow(rows[0]), passwordHash: rows[0].password_hash } : null;
}

export async function registerCustomer({ name, email, passwordHash }) {
  const pool = getPool();
  const client = await pool.connect();
  const normalizedEmail = String(email || "").trim().toLowerCase();
  const customerId = `cust_${crypto.randomBytes(10).toString("hex")}`;
  const rawVerifyToken = crypto.randomBytes(32).toString("base64url");
  const tokenHash = sha256(rawVerifyToken);
  const expiresAt = new Date(Date.now() + EMAIL_VERIFY_TTL_MS).toISOString();

  try {
    await client.query("BEGIN");
    const { rows } = await client.query(
      `INSERT INTO customers (id, name, email, password_hash, email_verified, active)
       VALUES ($1, $2, $3, $4, FALSE, TRUE)
       RETURNING *`,
      [customerId, String(name).trim(), normalizedEmail, passwordHash]
    );

    await client.query(
      `INSERT INTO customer_tokens (id, customer_id, purpose, token_hash, expires_at)
       VALUES ($1, $2, 'email_verify', $3, $4::timestamptz)`,
      [`ctok_${crypto.randomBytes(8).toString("hex")}`, customerId, tokenHash, expiresAt]
    );

    await client.query("COMMIT");
    return {
      customer: mapCustomerRow(rows[0]),
      verificationToken: rawVerifyToken,
      verificationExpiresAt: expiresAt,
    };
  } catch (err) {
    await client.query("ROLLBACK");
    if (err && err.code === "23505") {
      return { conflict: true };
    }
    throw err;
  } finally {
    client.release();
  }
}

export async function consumeCustomerToken({ rawToken, purpose }) {
  const pool = getPool();
  const client = await pool.connect();
  const tokenHash = sha256(rawToken);

  try {
    await client.query("BEGIN");
    const { rows } = await client.query(
      `UPDATE customer_tokens
       SET used_at = NOW()
       WHERE token_hash = $1
         AND purpose = $2
         AND used_at IS NULL
         AND expires_at > NOW()
       RETURNING customer_id`,
      [tokenHash, purpose]
    );
    if (rows.length === 0) {
      // Distinguish an already-verified email account (e.g. link reopened or clicked
      // twice after Gmail/mobile browser handoff) from genuinely expired/invalid links.
      const lookup = await client.query(
        `SELECT t.customer_id, t.expires_at, t.used_at, c.email_verified
         FROM customer_tokens t
         JOIN customers c ON c.id = t.customer_id
         WHERE t.token_hash = $1 AND t.purpose = $2
         LIMIT 1`,
        [tokenHash, purpose]
      );
      await client.query("ROLLBACK");
      if (lookup.rows.length > 0) {
        const existing = lookup.rows[0];
        if (purpose === "email_verify" && existing.email_verified === true) {
          return { customerId: existing.customer_id, alreadyVerified: true };
        }
        if (new Date(existing.expires_at).getTime() <= Date.now()) {
          return { errorCode: "TOKEN_EXPIRED" };
        }
      }
      return null;
    }

    const customerId = rows[0].customer_id;
    if (purpose === "email_verify") {
      await client.query(
        `UPDATE customers
         SET email_verified = TRUE, email_verified_at = NOW(), updated_at = NOW()
         WHERE id = $1`,
        [customerId]
      );
    }

    await client.query("COMMIT");
    if (purpose === "email_verify") {
      await authSessionCache.invalidateAllCustomerSessions(customerId);
    }
    return { customerId };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function reissueEmailVerificationToken(email) {
  const pool = getPool();
  const client = await pool.connect();
  const normalizedEmail = String(email || "").trim().toLowerCase();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query(
      `SELECT id, name, email, email_verified FROM customers
       WHERE email = $1 AND active = TRUE
       LIMIT 1`,
      [normalizedEmail]
    );
    if (rows.length === 0) {
      await client.query("ROLLBACK");
      return null;
    }

    const customer = rows[0];
    if (customer.email_verified === true) {
      await client.query("ROLLBACK");
      return { customerId: customer.id, alreadyVerified: true };
    }
    const rawToken = crypto.randomBytes(32).toString("base64url");
    const tokenHash = sha256(rawToken);
    const expiresAt = new Date(Date.now() + EMAIL_VERIFY_TTL_MS).toISOString();

    await client.query(
      `UPDATE customer_tokens
       SET used_at = NOW()
       WHERE customer_id = $1 AND purpose = 'email_verify' AND used_at IS NULL`,
      [customer.id]
    );
    await client.query(
      `INSERT INTO customer_tokens (id, customer_id, purpose, token_hash, expires_at)
       VALUES ($1, $2, 'email_verify', $3, $4::timestamptz)`,
      [`ctok_${crypto.randomBytes(8).toString("hex")}`, customer.id, tokenHash, expiresAt]
    );
    await client.query("COMMIT");

    return {
      customerId: customer.id,
      name: customer.name,
      email: customer.email,
      verificationToken: rawToken,
      expiresAt,
    };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function createPasswordResetToken(email) {
  const pool = getPool();
  const normalizedEmail = String(email || "").trim().toLowerCase();
  const { rows } = await pool.query(
    "SELECT id, name, email FROM customers WHERE email = $1 AND active = TRUE LIMIT 1",
    [normalizedEmail]
  );
  if (rows.length === 0) return null;

  const customerId = rows[0].id;
  const rawToken = crypto.randomBytes(32).toString("base64url");
  const tokenHash = sha256(rawToken);
  const expiresAt = new Date(Date.now() + PASSWORD_RESET_TTL_MS).toISOString();

  await pool.query(
    `UPDATE customer_tokens
     SET used_at = NOW()
     WHERE customer_id = $1 AND purpose = 'password_reset' AND used_at IS NULL`,
    [customerId]
  );

  await pool.query(
    `INSERT INTO customer_tokens (id, customer_id, purpose, token_hash, expires_at)
     VALUES ($1, $2, 'password_reset', $3, $4::timestamptz)`,
    [`ctok_${crypto.randomBytes(8).toString("hex")}`, customerId, tokenHash, expiresAt]
  );

  return {
    customerId,
    name: rows[0].name,
    email: rows[0].email,
    resetToken: rawToken,
    expiresAt,
  };
}

export async function resetCustomerPassword({ rawToken, newPasswordHash }) {
  const pool = getPool();
  const client = await pool.connect();
  const tokenHash = sha256(rawToken);

  try {
    await client.query("BEGIN");
    const { rows } = await client.query(
      `UPDATE customer_tokens
       SET used_at = NOW()
       WHERE token_hash = $1
         AND purpose = 'password_reset'
         AND used_at IS NULL
         AND expires_at > NOW()
       RETURNING customer_id`,
      [tokenHash]
    );
    if (rows.length === 0) {
      await client.query("ROLLBACK");
      return null;
    }

    const customerId = rows[0].customer_id;
    await client.query(
      `UPDATE customers
       SET password_hash = $2, updated_at = NOW()
       WHERE id = $1`,
      [customerId, newPasswordHash]
    );
    // Revoke ALL existing customer sessions and deactivate push tokens after password reset
    await client.query(
      `UPDATE customer_sessions
       SET revoked_at = NOW()
       WHERE customer_id = $1 AND revoked_at IS NULL`,
      [customerId]
    );
    await client.query(
      `UPDATE customer_device_tokens
       SET active = FALSE, updated_at = NOW()
       WHERE customer_id = $1 AND active = TRUE`,
      [customerId]
    );

    await client.query("COMMIT");
    await authSessionCache.invalidateAllCustomerSessions(customerId);
    return { customerId };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function createCustomerSession({
  customerId,
  userAgent = "",
  ipAddress = "",
}) {
  const pool = getPool();
  const sessionId = `cses_${crypto.randomBytes(10).toString("hex")}`;
  const rawToken = crypto.randomBytes(32).toString("base64url");
  const rawCsrf = crypto.randomBytes(24).toString("base64url");
  const tokenHash = sha256(rawToken);
  const csrfTokenHash = sha256(rawCsrf);
  const expiresAt = new Date(Date.now() + CUSTOMER_SESSION_TTL_MS).toISOString();

  await pool.query(
    `DELETE FROM customer_sessions
     WHERE expires_at <= NOW() OR revoked_at IS NOT NULL AND revoked_at < NOW() - INTERVAL '7 days'`
  );

  await pool.query(
    `INSERT INTO customer_sessions (id, customer_id, token_hash, csrf_token_hash, user_agent, ip_address, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7::timestamptz)`,
    [
      sessionId,
      customerId,
      tokenHash,
      csrfTokenHash,
      String(userAgent || "").slice(0, 256) || null,
      String(ipAddress || "").slice(0, 64) || null,
      expiresAt,
    ]
  );

  return {
    sessionId,
    rawToken,
    csrfToken: rawCsrf,
    expiresAt,
    maxAgeSeconds: Math.floor(CUSTOMER_SESSION_TTL_MS / 1000),
  };
}

export async function findActiveCustomerSession(rawToken) {
  if (!rawToken) return null;
  const tokenHash = sha256(rawToken);
  const cached = await authSessionCache.getCustomerSession(tokenHash);
  if (cached) return cached;

  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT s.id AS session_id, s.csrf_token_hash, s.expires_at,
            c.*
     FROM customer_sessions s
     JOIN customers c ON c.id = s.customer_id
     WHERE s.token_hash = $1
       AND s.revoked_at IS NULL
       AND s.expires_at > NOW()
       AND c.active = TRUE
     LIMIT 1`,
    [tokenHash]
  );
  if (rows.length === 0) return null;
  const r = rows[0];
  const session = {
    sessionId: r.session_id,
    csrfTokenHash: r.csrf_token_hash,
    expiresAt: r.expires_at instanceof Date ? r.expires_at.toISOString() : r.expires_at,
    customer: mapCustomerRow(r),
  };
  await authSessionCache.setCustomerSession(
    tokenHash,
    session.customer.id,
    session,
    session.expiresAt
  );
  return session;
}

export function verifyCsrfToken(providedToken, storedHash) {
  if (!providedToken || !storedHash) return false;
  const expected = Buffer.from(storedHash, "hex");
  const actual = Buffer.from(sha256(providedToken), "hex");
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

/**
 * Rotate CSRF token for an active customer session without storing plaintext in DB.
 */
export async function rotateCustomerCsrfToken(sessionId) {
  if (!sessionId) return null;
  const pool = getPool();
  const rawCsrf = crypto.randomBytes(24).toString("base64url");
  const csrfTokenHash = sha256(rawCsrf);
  const { rows } = await pool.query(
    `UPDATE customer_sessions
     SET csrf_token_hash = $2
     WHERE id = $1
       AND revoked_at IS NULL
       AND expires_at > NOW()
     RETURNING customer_id, token_hash`,
    [sessionId, csrfTokenHash]
  );
  if (rows.length !== 1) return null;
  await authSessionCache.invalidateCustomerSession(rows[0].token_hash);
  return rawCsrf;
}

export async function listCustomerSessions(customerId, currentSessionId) {
  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT id, user_agent, created_at, last_seen_at, expires_at
     FROM customer_sessions
     WHERE customer_id = $1
       AND revoked_at IS NULL
       AND expires_at > NOW()
     ORDER BY created_at DESC`,
    [customerId]
  );
  return rows.map((r) => ({
    id: r.id,
    userAgent: r.user_agent || "Unknown device",
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at,
    lastSeenAt: r.last_seen_at instanceof Date ? r.last_seen_at.toISOString() : r.last_seen_at,
    expiresAt: r.expires_at instanceof Date ? r.expires_at.toISOString() : r.expires_at,
    current: r.id === currentSessionId,
  }));
}

export async function revokeCustomerSessionById(customerId, sessionId) {
  const pool = getPool();
  const { rowCount } = await pool.query(
    `UPDATE customer_sessions
     SET revoked_at = NOW()
     WHERE id = $1 AND customer_id = $2 AND revoked_at IS NULL`,
    [sessionId, customerId]
  );
  if (rowCount > 0) {
    await authSessionCache.invalidateAllCustomerSessions(customerId);
  }
  return rowCount > 0;
}

export async function revokeCustomerSessionByToken(rawToken) {
  if (!rawToken) return;
  const pool = getPool();
  const tokenHash = sha256(rawToken);
  await pool.query(
    `UPDATE customer_sessions
     SET revoked_at = NOW()
     WHERE token_hash = $1 AND revoked_at IS NULL`,
    [tokenHash]
  );
  await authSessionCache.invalidateCustomerSession(tokenHash);
}

export async function revokeOtherCustomerSessions(customerId, keepSessionId) {
  const pool = getPool();
  const { rowCount } = await pool.query(
    `UPDATE customer_sessions
     SET revoked_at = NOW()
     WHERE customer_id = $1 AND id <> $2 AND revoked_at IS NULL`,
    [customerId, keepSessionId]
  );
  if (rowCount > 0) {
    await authSessionCache.invalidateAllCustomerSessions(customerId);
  }
  return rowCount;
}

export async function listCustomerAddresses(customerId) {
  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT * FROM customer_addresses
     WHERE customer_id = $1
     ORDER BY is_default DESC, created_at DESC`,
    [customerId]
  );
  return rows.map(mapAddressRow);
}

export async function findCustomerByIdWithPassword(customerId) {
  const pool = getPool();
  const { rows } = await pool.query(
    "SELECT * FROM customers WHERE id = $1 AND active = TRUE LIMIT 1",
    [customerId]
  );
  return rows[0] ? { ...mapCustomerRow(rows[0]), passwordHash: rows[0].password_hash } : null;
}

export async function updateCustomerProfile(customerId, patch) {
  const pool = getPool();
  const sets = [];
  const params = [customerId];

  const add = (col, val) => {
    params.push(val);
    sets.push(`${col} = $${params.length}`);
  };

  if (patch.name !== undefined) {
    const trimmed = String(patch.name || "").trim();
    if (trimmed.length < 2 || trimmed.length > 80) {
      return {
        ok: false,
        status: 400,
        error: "Full name must be between 2 and 80 characters.",
      };
    }
    add("name", trimmed);
  }
  if (patch.phone !== undefined) {
    // Changing or clearing mobile number resets verification state honestly
    add("phone", patch.phone);
    sets.push(
      `phone_verified = CASE WHEN phone IS DISTINCT FROM $${params.length} THEN FALSE ELSE phone_verified END`
    );
    sets.push(
      `phone_verified_at = CASE WHEN phone IS DISTINCT FROM $${params.length} THEN NULL ELSE phone_verified_at END`
    );
  }
  if (patch.dateOfBirth !== undefined) {
    add("date_of_birth", patch.dateOfBirth);
  }
  if (patch.gender !== undefined) {
    add("gender", patch.gender);
  }
  if (patch.city !== undefined) {
    add("city", patch.city);
  }

  if (sets.length === 0) {
    return { ok: false, status: 400, error: "No valid profile fields provided." };
  }
  sets.push("updated_at = NOW()");

  const { rows } = await pool.query(
    `UPDATE customers
     SET ${sets.join(", ")}
     WHERE id = $1 AND active = TRUE
     RETURNING *`,
    params
  );
  if (rows.length === 0) {
    return { ok: false, status: 404, error: "Account not found." };
  }
  await authSessionCache.invalidateAllCustomerSessions(customerId);
  return { ok: true, customer: mapCustomerRow(rows[0]) };
}

export async function updateCustomerPassword(customerId, { newPasswordHash, keepSessionId = null }) {
  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rowCount } = await client.query(
      `UPDATE customers SET password_hash = $2, updated_at = NOW()
       WHERE id = $1 AND active = TRUE`,
      [customerId, newPasswordHash]
    );
    if (rowCount === 0) {
      await client.query("ROLLBACK");
      return false;
    }
    if (keepSessionId) {
      await client.query(
        `UPDATE customer_sessions
         SET revoked_at = NOW()
         WHERE customer_id = $1 AND id <> $2 AND revoked_at IS NULL`,
        [customerId, keepSessionId]
      );
    } else {
      await client.query(
        `UPDATE customer_sessions
         SET revoked_at = NOW()
         WHERE customer_id = $1 AND revoked_at IS NULL`,
        [customerId]
      );
    }
    await client.query("COMMIT");
    await authSessionCache.invalidateAllCustomerSessions(customerId);
    return true;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function deactivateCustomerAccount(customerId) {
  const pool = getPool();
  const client = await pool.connect();
  const scrubbedEmail = `deleted-${customerId}@removed.mfc.invalid`;
  const randomHash = `deleted:${crypto.randomBytes(32).toString("hex")}`;
  try {
    await client.query("BEGIN");
    const { rowCount } = await client.query(
      `UPDATE customers
       SET active = FALSE,
           name = 'Deleted Account',
           email = $2,
           password_hash = $3,
           phone = NULL,
           phone_verified = FALSE,
           phone_verified_at = NULL,
           date_of_birth = NULL,
           gender = NULL,
           city = NULL,
           email_verified = FALSE,
           email_verified_at = NULL,
           updated_at = NOW()
       WHERE id = $1 AND active = TRUE`,
      [customerId, scrubbedEmail, randomHash]
    );
    if (rowCount === 0) {
      await client.query("ROLLBACK");
      return false;
    }
    await client.query(
      `UPDATE customer_sessions SET revoked_at = NOW() WHERE customer_id = $1 AND revoked_at IS NULL`,
      [customerId]
    );
    await client.query(
      `UPDATE customer_tokens SET used_at = NOW() WHERE customer_id = $1 AND used_at IS NULL`,
      [customerId]
    );
    await client.query(
      `UPDATE customer_device_tokens SET active = FALSE, updated_at = NOW() WHERE customer_id = $1 AND active = TRUE`,
      [customerId]
    );
    await client.query(`DELETE FROM customer_addresses WHERE customer_id = $1`, [customerId]);
    await client.query(`DELETE FROM customer_preferences WHERE customer_id = $1`, [customerId]);
    await client.query("COMMIT");
    await authSessionCache.invalidateAllCustomerSessions(customerId);
    return true;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function getCustomerPreferences(customerId) {
  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT * FROM customer_preferences WHERE customer_id = $1 LIMIT 1`,
    [customerId]
  );
  if (!rows[0]) {
    return {
      customerId,
      preferredFulfillment: "delivery",
      preferredBranchId: null,
      updatedAt: null,
    };
  }
  return {
    customerId: rows[0].customer_id,
    preferredFulfillment: rows[0].preferred_fulfillment,
    preferredBranchId: rows[0].preferred_branch_id || null,
    updatedAt:
      rows[0].updated_at instanceof Date
        ? rows[0].updated_at.toISOString()
        : rows[0].updated_at,
  };
}

export async function updateCustomerPreferences(customerId, patch) {
  const current = await getCustomerPreferences(customerId);
  const nextFulfillment =
    patch.preferredFulfillment !== undefined
      ? patch.preferredFulfillment
      : current.preferredFulfillment;
  const nextBranchId =
    patch.preferredBranchId !== undefined
      ? patch.preferredBranchId
      : current.preferredBranchId;
  const pool = getPool();
  const { rows } = await pool.query(
    `INSERT INTO customer_preferences (customer_id, preferred_fulfillment, preferred_branch_id, updated_at)
     VALUES ($1, $2, $3, NOW())
     ON CONFLICT (customer_id)
     DO UPDATE SET
       preferred_fulfillment = EXCLUDED.preferred_fulfillment,
       preferred_branch_id = EXCLUDED.preferred_branch_id,
       updated_at = NOW()
     RETURNING *`,
    [customerId, nextFulfillment, nextBranchId]
  );
  return {
    customerId: rows[0].customer_id,
    preferredFulfillment: rows[0].preferred_fulfillment,
    preferredBranchId: rows[0].preferred_branch_id || null,
    updatedAt:
      rows[0].updated_at instanceof Date
        ? rows[0].updated_at.toISOString()
        : rows[0].updated_at,
  };
}

export async function createCustomerAddress(customerId, input) {
  const pool = getPool();
  const client = await pool.connect();
  const id = `caddr_${crypto.randomBytes(8).toString("hex")}`;

  try {
    await client.query("BEGIN");
    // Serialize concurrent default-address mutations per customer
    await client.query("SELECT id FROM customers WHERE id = $1 FOR UPDATE", [customerId]);
    if (input.isDefault) {
      await client.query(
        "UPDATE customer_addresses SET is_default = FALSE, updated_at = NOW() WHERE customer_id = $1 AND is_default = TRUE",
        [customerId]
      );
    }
    const { rows } = await client.query(
      `INSERT INTO customer_addresses (
        id, customer_id, tag, recipient_name, contact_number, door_no, address_line_2,
        street, locality, city, state, pin, delivery_instructions, latitude, longitude, is_default
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
      RETURNING *`,
      [
        id,
        customerId,
        input.tag,
        input.recipientName || null,
        input.contactNumber || null,
        input.doorNo,
        input.addressLine2 || null,
        input.street,
        input.locality || null,
        input.city || null,
        input.state || null,
        input.pin,
        input.deliveryInstructions || null,
        input.latitude ?? null,
        input.longitude ?? null,
        Boolean(input.isDefault),
      ]
    );
    await client.query("COMMIT");
    return mapAddressRow(rows[0]);
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function updateCustomerAddress(customerId, addressId, patch) {
  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    // Serialize concurrent default-address mutations per customer
    await client.query("SELECT id FROM customers WHERE id = $1 FOR UPDATE", [customerId]);
    const existing = await client.query(
      "SELECT id FROM customer_addresses WHERE id = $1 AND customer_id = $2 LIMIT 1",
      [addressId, customerId]
    );
    if (existing.rows.length === 0) {
      await client.query("ROLLBACK");
      return null;
    }

    if (patch.isDefault === true) {
      await client.query(
        "UPDATE customer_addresses SET is_default = FALSE, updated_at = NOW() WHERE customer_id = $1 AND id <> $2 AND is_default = TRUE",
        [customerId, addressId]
      );
    }

    const colMap = {
      tag: "tag",
      recipientName: "recipient_name",
      contactNumber: "contact_number",
      doorNo: "door_no",
      addressLine2: "address_line_2",
      street: "street",
      locality: "locality",
      city: "city",
      state: "state",
      pin: "pin",
      deliveryInstructions: "delivery_instructions",
      latitude: "latitude",
      longitude: "longitude",
      isDefault: "is_default",
    };

    const sets = [];
    const params = [addressId, customerId];
    for (const [key, col] of Object.entries(colMap)) {
      if (patch[key] !== undefined) {
        params.push(patch[key]);
        sets.push(`${col} = $${params.length}`);
      }
    }
    sets.push("updated_at = NOW()");

    const { rows } = await client.query(
      `UPDATE customer_addresses
       SET ${sets.join(", ")}
       WHERE id = $1 AND customer_id = $2
       RETURNING *`,
      params
    );
    await client.query("COMMIT");
    return rows[0] ? mapAddressRow(rows[0]) : null;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function deleteCustomerAddress(customerId, addressId) {
  const pool = getPool();
  const { rowCount } = await pool.query(
    "DELETE FROM customer_addresses WHERE id = $1 AND customer_id = $2",
    [addressId, customerId]
  );
  return rowCount > 0;
}

export async function upsertCustomerDeviceToken({ customerId, token, platform = "web" }) {
  const safePlatform = ["web", "android", "ios"].includes(platform) ? platform : "web";
  const pool = getPool();
  const id = `cdt_${crypto.randomBytes(8).toString("hex")}`;
  const { rows } = await pool.query(
    `INSERT INTO customer_device_tokens (id, customer_id, platform, token, active, last_seen_at, updated_at)
     VALUES ($1, $2, $3, $4, TRUE, NOW(), NOW())
     ON CONFLICT (token)
     DO UPDATE SET
       customer_id = EXCLUDED.customer_id,
       platform = EXCLUDED.platform,
       active = TRUE,
       last_seen_at = NOW(),
       updated_at = NOW()
     RETURNING id, platform, active, last_seen_at`,
    [id, customerId, safePlatform, String(token).trim()]
  );
  return rows[0];
}

export async function deactivateCustomerDeviceToken({ customerId, token }) {
  const pool = getPool();
  const res = await pool.query(
    `UPDATE customer_device_tokens
     SET active = FALSE, updated_at = NOW()
     WHERE customer_id = $1 AND token = $2`,
    [customerId, String(token).trim()]
  );
  return res.rowCount > 0;
}

export async function deactivateCustomerPushTokenValue(token) {
  const pool = getPool();
  await pool.query(
    `UPDATE customer_device_tokens
     SET active = FALSE, updated_at = NOW()
     WHERE token = $1`,
    [String(token).trim()]
  );
}

export async function listActiveCustomerDeviceTokens(customerId) {
  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT t.token, t.platform
     FROM customer_device_tokens t
     JOIN customers c ON c.id = t.customer_id
     WHERE t.customer_id = $1 AND t.active = TRUE AND c.active = TRUE`,
    [customerId]
  );
  return rows;
}
