import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getPool, hasDatabase } from "./client.mjs";
import { runMigrationsAndSeed } from "./migrate.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, "..", "data");
const STORE_PATH = path.join(DATA_DIR, "mfc-store.json");
const ORDERS_PATH = path.join(DATA_DIR, "mfc-orders.json");
const USERS_PATH = path.join(DATA_DIR, "mfc-users.json");
const SESSIONS_PATH = path.join(DATA_DIR, "mfc-sessions.json");
const AUDIT_PATH = path.join(DATA_DIR, "mfc-audit.json");

async function readJson(filePath, fallback) {
  try {
    const raw = await fs.readFile(filePath, "utf-8");
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

async function writeJson(filePath, data) {
  await fs.writeFile(filePath, JSON.stringify(data, null, 2), "utf-8");
}

const SUPABASE_PUBLIC_BUCKET =
  "https://iufrorvgbxundoxeoome.supabase.co/storage/v1/object/public/menu-images";

const DEFAULT_CATEGORY_IMAGES = {
  sweets: `${SUPABASE_PUBLIC_BUCKET}/gulab-jamun.webp`,
  namkeen: `${SUPABASE_PUBLIC_BUCKET}/snacks.webp`,
  bakery: `${SUPABASE_PUBLIC_BUCKET}/fullcake.webp`,
  "biryani-meals": `${SUPABASE_PUBLIC_BUCKET}/biryaniplate.webp`,
  "chinese-tandoor": `${SUPABASE_PUBLIC_BUCKET}/dish.webp`,
  "fast-food-beverages": `${SUPABASE_PUBLIC_BUCKET}/combo.webp`,
};

export function getDefaultCategoryImage(categoryId) {
  return DEFAULT_CATEGORY_IMAGES[categoryId] || `${SUPABASE_PUBLIC_BUCKET}/sweet.webp`;
}

function mapBranchRow(r) {
  return {
    id: r.id,
    slug: r.slug,
    name: r.name,
    shortName: r.short_name,
    badge: r.badge,
    address: r.address,
    pin: r.pin,
    primaryPhone: r.primary_phone,
    whatsappPhone: r.whatsapp_phone,
    secondaryPhones: r.secondary_phones ?? [],
    hoursSummary: r.hours_summary,
    hoursDetail: r.hours_detail,
    isHoursVerified: r.is_hours_verified,
    openHour: r.open_hour,
    openMinute: r.open_minute,
    closeHour: r.close_hour,
    closeMinute: r.close_minute,
    floors: r.floors ?? [],
    ratingsSummary: r.ratings_summary,
    googleMapsQuery: r.google_maps_query,
    ...(r.image_url ? { imageUrl: r.image_url } : {}),
    ...(r.note ? { note: r.note } : {}),
  };
}

function mapMenuRow(r) {
  return {
    id: r.id,
    name: r.name,
    category: r.category_id,
    floor: r.floor,
    dietary: r.dietary,
    rate: r.rate,
    unit: r.unit,
    rateSource: r.rate_source,
    available: r.available,
    featured: r.featured,
    imageUrl: r.image_url,
    ...(r.note ? { note: r.note } : {}),
  };
}

function mapUserRow(r) {
  return {
    id: r.id,
    name: r.name,
    email: r.email,
    passwordHash: r.password_hash,
    role: r.role,
    branchId: r.branch_id,
    active: r.active,
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at,
  };
}

export async function initRepository() {
  if (hasDatabase()) {
    await runMigrationsAndSeed();
  }
}

export async function hasAnyUser() {
  if (hasDatabase()) {
    const pool = getPool();
    const { rows } = await pool.query("SELECT COUNT(*)::int AS count FROM users");
    return rows[0].count > 0;
  }
  const users = await readJson(USERS_PATH, []);
  return users.length > 0;
}

export async function getStore() {
  if (!hasDatabase()) {
    return readJson(STORE_PATH, {});
  }

  const pool = getPool();
  const [brandRes, branchRes, catRes, menuRes] = await Promise.all([
    pool.query("SELECT data, updated_at FROM brand_settings WHERE id = 'default'"),
    pool.query("SELECT * FROM branches ORDER BY CASE id WHEN 'thagarapuvalasa' THEN 1 WHEN 'sangivalasa' THEN 2 ELSE 3 END"),
    pool.query("SELECT id, label, floor, subtitle FROM categories ORDER BY sort_order ASC"),
    pool.query("SELECT * FROM menu_items ORDER BY created_at ASC, id ASC"),
  ]);

  const settings = brandRes.rows[0]?.data ?? {};
  const updatedAt =
    brandRes.rows[0]?.updated_at instanceof Date
      ? brandRes.rows[0].updated_at.toISOString()
      : new Date().toISOString();

  return {
    brand: settings.brand,
    floorShowcase: settings.floorShowcase,
    categories: catRes.rows,
    branches: branchRes.rows.map(mapBranchRow),
    menu: menuRes.rows.map(mapMenuRow),
    updatedAt,
  };
}

export async function updateMenuItem(id, patch) {
  if (!hasDatabase()) {
    const store = await readJson(STORE_PATH, {});
    const idx = store.menu.findIndex((m) => m.id === id);
    if (idx === -1) return null;
    const current = store.menu[idx];
    const updatedRate = patch.rate !== undefined ? patch.rate : current.rate;
    store.menu[idx] = {
      ...current,
      available: patch.available !== undefined ? patch.available : current.available,
      rate: updatedRate,
      unit: patch.unit !== undefined ? patch.unit : current.unit,
      note: patch.note !== undefined ? patch.note : current.note,
      imageUrl: patch.imageUrl !== undefined ? patch.imageUrl : current.imageUrl,
      rateSource:
        updatedRate === null
          ? "unlisted"
          : patch.rate !== undefined
            ? "in-store-confirmed"
            : current.rateSource,
    };
    store.updatedAt = new Date().toISOString();
    await writeJson(STORE_PATH, store);
    return { item: store.menu[idx], updatedAt: store.updatedAt };
  }

  const pool = getPool();
  const existing = await pool.query("SELECT * FROM menu_items WHERE id = $1", [id]);
  if (existing.rows.length === 0) return null;
  const cur = existing.rows[0];
  const updatedRate = patch.rate !== undefined ? patch.rate : cur.rate;
  const updatedRateSource =
    updatedRate === null
      ? "unlisted"
      : patch.rate !== undefined
        ? "in-store-confirmed"
        : cur.rate_source;

  const { rows } = await pool.query(
    `UPDATE menu_items
     SET available = $2, rate = $3, unit = $4, note = $5, rate_source = $6, image_url = $7, updated_at = NOW()
     WHERE id = $1
     RETURNING *`,
    [
      id,
      patch.available !== undefined ? patch.available : cur.available,
      updatedRate,
      patch.unit !== undefined ? patch.unit : cur.unit,
      patch.note !== undefined ? patch.note : cur.note,
      updatedRateSource,
      patch.imageUrl !== undefined ? patch.imageUrl : cur.image_url,
    ]
  );

  return { item: mapMenuRow(rows[0]), updatedAt: new Date().toISOString() };
}

export async function createMenuItem(newItem) {
  if (!hasDatabase()) {
    const store = await readJson(STORE_PATH, {});
    store.menu.push(newItem);
    store.updatedAt = new Date().toISOString();
    await writeJson(STORE_PATH, store);
    return { item: newItem, updatedAt: store.updatedAt };
  }

  const pool = getPool();
  const { rows } = await pool.query(
    `INSERT INTO menu_items (
      id, name, category_id, floor, dietary, rate, unit, rate_source, available, featured, note, image_url
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
    RETURNING *`,
    [
      newItem.id,
      newItem.name,
      newItem.category,
      newItem.floor,
      newItem.dietary,
      newItem.rate,
      newItem.unit,
      newItem.rateSource,
      newItem.available,
      Boolean(newItem.featured),
      newItem.note ?? null,
      newItem.imageUrl ?? null,
    ]
  );
  return { item: mapMenuRow(rows[0]), updatedAt: new Date().toISOString() };
}

export async function updateBranch(id, patch) {
  if (!hasDatabase()) {
    const store = await readJson(STORE_PATH, {});
    const idx = store.branches.findIndex((b) => b.id === id);
    if (idx === -1) return null;
    store.branches[idx] = {
      ...store.branches[idx],
      ...(patch.hoursSummary !== undefined ? { hoursSummary: patch.hoursSummary } : {}),
      ...(patch.hoursDetail !== undefined ? { hoursDetail: patch.hoursDetail } : {}),
      ...(patch.isHoursVerified !== undefined
        ? { isHoursVerified: patch.isHoursVerified }
        : {}),
      ...(patch.primaryPhone !== undefined ? { primaryPhone: patch.primaryPhone } : {}),
      ...(patch.imageUrl !== undefined
        ? {
            imageUrl:
              typeof patch.imageUrl === "string" && patch.imageUrl.trim()
                ? patch.imageUrl.trim()
                : undefined,
          }
        : {}),
    };
    store.updatedAt = new Date().toISOString();
    await writeJson(STORE_PATH, store);
    return { branch: store.branches[idx], updatedAt: store.updatedAt };
  }

  const pool = getPool();
  const existing = await pool.query("SELECT * FROM branches WHERE id = $1", [id]);
  if (existing.rows.length === 0) return null;
  const cur = existing.rows[0];
  const nextImageUrl =
    patch.imageUrl !== undefined
      ? typeof patch.imageUrl === "string" && patch.imageUrl.trim()
        ? patch.imageUrl.trim()
        : null
      : cur.image_url;
  const { rows } = await pool.query(
    `UPDATE branches
     SET hours_summary = $2, hours_detail = $3, is_hours_verified = $4, primary_phone = $5, image_url = $6, updated_at = NOW()
     WHERE id = $1
     RETURNING *`,
    [
      id,
      patch.hoursSummary !== undefined ? patch.hoursSummary : cur.hours_summary,
      patch.hoursDetail !== undefined ? patch.hoursDetail : cur.hours_detail,
      patch.isHoursVerified !== undefined
        ? patch.isHoursVerified
        : cur.is_hours_verified,
      patch.primaryPhone !== undefined ? patch.primaryPhone : cur.primary_phone,
      nextImageUrl,
    ]
  );
  return { branch: mapBranchRow(rows[0]), updatedAt: new Date().toISOString() };
}

export async function createOrder(order) {
  if (!hasDatabase()) {
    const orders = await readJson(ORDERS_PATH, []);
    orders.unshift(order);
    await writeJson(ORDERS_PATH, orders);
    return order;
  }

  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(
      `INSERT INTO orders (
        id, branch_id, branch_name, branch_phone, fulfillment,
        customer_name, customer_phone, delivery_address, instructions,
        known_subtotal, has_unlisted_rates, status, customer_message, created_at, updated_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
      [
        order.id,
        order.branchId,
        order.branchName,
        order.branchPhone,
        order.fulfillment,
        order.customerName,
        order.customerPhone,
        order.deliveryAddress ?? null,
        order.instructions ?? null,
        order.knownSubtotal,
        order.hasUnlistedRates,
        order.status,
        order.customerMessage,
        order.createdAt,
        order.updatedAt,
      ]
    );

    for (const line of order.lines) {
      await client.query(
        `INSERT INTO order_items (
          order_id, product_id, name, quantity, unit_rate, unit, rate_label, line_subtotal
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [
          order.id,
          line.productId,
          line.name,
          line.quantity,
          line.unitRate,
          line.unit,
          line.rateLabel,
          line.lineSubtotal,
        ]
      );
    }

    for (const ev of order.events) {
      await client.query(
        `INSERT INTO order_status_events (order_id, status, message, created_at)
         VALUES ($1,$2,$3,$4)`,
        [order.id, ev.status, ev.message, ev.timestamp]
      );
    }
    await client.query("COMMIT");
    return order;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

async function hydrateOrderRows(pool, orderRows) {
  if (orderRows.length === 0) return [];
  const ids = orderRows.map((o) => o.id);
  const [itemsRes, eventsRes] = await Promise.all([
    pool.query("SELECT * FROM order_items WHERE order_id = ANY($1) ORDER BY id ASC", [ids]),
    pool.query("SELECT * FROM order_status_events WHERE order_id = ANY($1) ORDER BY id ASC", [ids]),
  ]);

  return orderRows.map((o) => ({
    id: o.id,
    branchId: o.branch_id,
    branchName: o.branch_name,
    branchPhone: o.branch_phone,
    fulfillment: o.fulfillment,
    customerName: o.customer_name,
    customerPhone: o.customer_phone,
    ...(o.delivery_address ? { deliveryAddress: o.delivery_address } : {}),
    ...(o.instructions ? { instructions: o.instructions } : {}),
    lines: itemsRes.rows
      .filter((i) => i.order_id === o.id)
      .map((i) => ({
        productId: i.product_id,
        name: i.name,
        quantity: i.quantity,
        unitRate: i.unit_rate,
        unit: i.unit,
        rateLabel: i.rate_label,
        lineSubtotal: i.line_subtotal,
      })),
    knownSubtotal: o.known_subtotal,
    hasUnlistedRates: o.has_unlisted_rates,
    status: o.status,
    customerMessage: o.customer_message,
    events: eventsRes.rows
      .filter((e) => e.order_id === o.id)
      .map((e) => ({
        status: e.status,
        message: e.message,
        timestamp:
          e.created_at instanceof Date ? e.created_at.toISOString() : e.created_at,
      })),
    createdAt: o.created_at instanceof Date ? o.created_at.toISOString() : o.created_at,
    updatedAt: o.updated_at instanceof Date ? o.updated_at.toISOString() : o.updated_at,
  }));
}

export async function getOrderById(orderId) {
  if (!hasDatabase()) {
    const orders = await readJson(ORDERS_PATH, []);
    return orders.find((o) => o.id === orderId) ?? null;
  }
  const pool = getPool();
  const { rows } = await pool.query("SELECT * FROM orders WHERE id = $1", [orderId]);
  const hydrated = await hydrateOrderRows(pool, rows);
  return hydrated[0] ?? null;
}

export async function listOrders(branchId = null) {
  if (!hasDatabase()) {
    const orders = await readJson(ORDERS_PATH, []);
    return branchId ? orders.filter((o) => o.branchId === branchId) : orders;
  }
  const pool = getPool();
  const { rows } = branchId
    ? await pool.query(
        "SELECT * FROM orders WHERE branch_id = $1 ORDER BY created_at DESC LIMIT 200",
        [branchId]
      )
    : await pool.query("SELECT * FROM orders ORDER BY created_at DESC LIMIT 200");
  return hydrateOrderRows(pool, rows);
}

export async function updateOrderStatus(orderId, nextStatus, customerMessage) {
  if (!hasDatabase()) {
    const orders = await readJson(ORDERS_PATH, []);
    const idx = orders.findIndex((o) => o.id === orderId);
    if (idx === -1) return null;
    const now = new Date().toISOString();
    orders[idx] = {
      ...orders[idx],
      status: nextStatus,
      customerMessage,
      updatedAt: now,
      events: [
        ...orders[idx].events,
        { status: nextStatus, message: customerMessage, timestamp: now },
      ],
    };
    await writeJson(ORDERS_PATH, orders);
    return orders[idx];
  }

  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query(
      `UPDATE orders
       SET status = $2, customer_message = $3, updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [orderId, nextStatus, customerMessage]
    );
    if (rows.length === 0) {
      await client.query("ROLLBACK");
      return null;
    }
    await client.query(
      `INSERT INTO order_status_events (order_id, status, message)
       VALUES ($1, $2, $3)`,
      [orderId, nextStatus, customerMessage]
    );
    await client.query("COMMIT");
    return getOrderById(orderId);
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function findUserByEmail(email) {
  if (!hasDatabase()) {
    const users = await readJson(USERS_PATH, []);
    return users.find((u) => u.email === email && u.active) ?? null;
  }
  const pool = getPool();
  const { rows } = await pool.query(
    "SELECT * FROM users WHERE email = $1 AND active = TRUE LIMIT 1",
    [email]
  );
  return rows[0] ? mapUserRow(rows[0]) : null;
}

export async function createSession({ userId, tokenHash, expiresAt }) {
  const id = `ses_${crypto.randomBytes(6).toString("hex")}`;
  if (!hasDatabase()) {
    const now = Date.now();
    const sessions = (await readJson(SESSIONS_PATH, [])).filter(
      (s) => new Date(s.expiresAt).getTime() > now
    );
    sessions.push({
      id,
      userId,
      tokenHash,
      createdAt: new Date(now).toISOString(),
      expiresAt,
    });
    await writeJson(SESSIONS_PATH, sessions);
    return;
  }
  const pool = getPool();
  await pool.query("DELETE FROM sessions WHERE expires_at <= NOW()");
  await pool.query(
    "INSERT INTO sessions (id, user_id, token_hash, expires_at) VALUES ($1, $2, $3, $4)",
    [id, userId, tokenHash, expiresAt]
  );
}

export async function findActiveSessionUser(tokenHash) {
  if (!hasDatabase()) {
    const sessions = await readJson(SESSIONS_PATH, []);
    const now = Date.now();
    const session = sessions.find(
      (s) => s.tokenHash === tokenHash && new Date(s.expiresAt).getTime() > now
    );
    if (!session) return null;
    const users = await readJson(USERS_PATH, []);
    const user = users.find((u) => u.id === session.userId && u.active);
    if (!user) return null;
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      branchId: user.branchId,
    };
  }

  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT u.id, u.name, u.email, u.role, u.branch_id
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.expires_at > NOW() AND u.active = TRUE
     LIMIT 1`,
    [tokenHash]
  );
  if (!rows[0]) return null;
  return {
    id: rows[0].id,
    name: rows[0].name,
    email: rows[0].email,
    role: rows[0].role,
    branchId: rows[0].branch_id,
  };
}

export async function deleteSessionByHash(tokenHash) {
  if (!hasDatabase()) {
    const sessions = await readJson(SESSIONS_PATH, []);
    await writeJson(
      SESSIONS_PATH,
      sessions.filter((s) => s.tokenHash !== tokenHash)
    );
    return;
  }
  const pool = getPool();
  await pool.query("DELETE FROM sessions WHERE token_hash = $1", [tokenHash]);
}

export async function listStaff() {
  if (!hasDatabase()) {
    return readJson(USERS_PATH, []);
  }
  const pool = getPool();
  const { rows } = await pool.query("SELECT * FROM users ORDER BY created_at ASC");
  return rows.map(mapUserRow);
}

export async function createStaffUser(newUser) {
  if (!hasDatabase()) {
    const users = await readJson(USERS_PATH, []);
    if (users.some((u) => u.email === newUser.email)) return null;
    users.push(newUser);
    await writeJson(USERS_PATH, users);
    return newUser;
  }
  const pool = getPool();
  const existing = await pool.query("SELECT id FROM users WHERE email = $1", [
    newUser.email,
  ]);
  if (existing.rows.length > 0) return null;
  const { rows } = await pool.query(
    `INSERT INTO users (id, name, email, password_hash, role, branch_id, active)
     VALUES ($1, $2, $3, $4, $5, $6, TRUE)
     RETURNING *`,
    [
      newUser.id,
      newUser.name,
      newUser.email,
      newUser.passwordHash,
      newUser.role,
      newUser.branchId,
    ]
  );
  return mapUserRow(rows[0]);
}

export async function setStaffActive(staffId, active) {
  if (!hasDatabase()) {
    const users = await readJson(USERS_PATH, []);
    const idx = users.findIndex((u) => u.id === staffId);
    if (idx === -1) return null;
    users[idx] = { ...users[idx], active };
    await writeJson(USERS_PATH, users);
    if (!active) {
      const sessions = await readJson(SESSIONS_PATH, []);
      await writeJson(
        SESSIONS_PATH,
        sessions.filter((s) => s.userId !== staffId)
      );
    }
    return users[idx];
  }

  const pool = getPool();
  const { rows } = await pool.query(
    "UPDATE users SET active = $2 WHERE id = $1 RETURNING *",
    [staffId, active]
  );
  if (rows.length === 0) return null;
  if (!active) {
    await pool.query("DELETE FROM sessions WHERE user_id = $1", [staffId]);
  }
  return mapUserRow(rows[0]);
}

export async function updateUserProfile(userId, name) {
  if (!hasDatabase()) {
    const users = await readJson(USERS_PATH, []);
    const idx = users.findIndex((u) => u.id === userId && u.active);
    if (idx === -1) return null;
    users[idx] = { ...users[idx], name };
    await writeJson(USERS_PATH, users);
    return users[idx];
  }
  const pool = getPool();
  const { rows } = await pool.query(
    "UPDATE users SET name = $2 WHERE id = $1 AND active = TRUE RETURNING *",
    [userId, name]
  );
  return rows[0] ? mapUserRow(rows[0]) : null;
}

export async function updateUserPassword(userId, passwordHash) {
  if (!hasDatabase()) {
    const users = await readJson(USERS_PATH, []);
    const idx = users.findIndex((u) => u.id === userId && u.active);
    if (idx === -1) return false;
    users[idx] = { ...users[idx], passwordHash };
    await writeJson(USERS_PATH, users);
    return true;
  }
  const pool = getPool();
  const { rowCount } = await pool.query(
    "UPDATE users SET password_hash = $2 WHERE id = $1 AND active = TRUE",
    [userId, passwordHash]
  );
  return rowCount > 0;
}

export async function deleteOtherUserSessions(userId, keepTokenHash) {
  if (!hasDatabase()) {
    const sessions = await readJson(SESSIONS_PATH, []);
    await writeJson(
      SESSIONS_PATH,
      sessions.filter((s) => s.userId !== userId || s.tokenHash === keepTokenHash)
    );
    return;
  }
  const pool = getPool();
  await pool.query(
    "DELETE FROM sessions WHERE user_id = $1 AND token_hash <> $2",
    [userId, keepTokenHash]
  );
}

export async function listUserSessions(userId, currentTokenHash) {
  if (!hasDatabase()) {
    const now = Date.now();
    const sessions = (await readJson(SESSIONS_PATH, []))
      .filter((s) => s.userId === userId && new Date(s.expiresAt).getTime() > now)
      .map((s) => ({
        id: s.id,
        createdAt: s.createdAt,
        expiresAt: s.expiresAt,
        current: s.tokenHash === currentTokenHash,
      }));
    return sessions;
  }
  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT id, created_at, expires_at, token_hash
     FROM sessions
     WHERE user_id = $1 AND expires_at > NOW()
     ORDER BY created_at DESC`,
    [userId]
  );
  return rows.map((r) => ({
    id: r.id,
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at,
    expiresAt: r.expires_at instanceof Date ? r.expires_at.toISOString() : r.expires_at,
    current: r.token_hash === currentTokenHash,
  }));
}

export async function listUserActivity(userId, email) {
  if (!hasDatabase()) {
    const logs = await readJson(AUDIT_PATH, []);
    return logs.filter((l) => l.actorEmail === email).slice(0, 20);
  }
  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT id, actor_email, actor_role, action, target_id, details, created_at
     FROM audit_logs
     WHERE actor_id = $1 OR actor_email = $2
     ORDER BY created_at DESC
     LIMIT 20`,
    [userId, email]
  );
  return rows.map((r) => ({
    id: r.id,
    timestamp: r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at,
    actorEmail: r.actor_email,
    actorRole: r.actor_role,
    action: r.action,
    targetId: r.target_id,
    details: r.details,
  }));
}

export async function updateBrandSettings(patch) {
  const allowedKeys = ["shortName", "headerSubtitle", "email", "fssai", "gstin"];
  const cleanPatch = {};
  for (const key of allowedKeys) {
    if (typeof patch[key] === "string") {
      cleanPatch[key] = patch[key].trim();
    }
  }

  if (!hasDatabase()) {
    const store = await readJson(STORE_PATH, {});
    const updatedBrand = { ...(store.brand || {}), ...cleanPatch };
    const updatedAt = new Date().toISOString();
    await writeJson(STORE_PATH, { ...store, brand: updatedBrand, updatedAt });
    return { brand: updatedBrand, updatedAt };
  }

  const pool = getPool();
  const { rows } = await pool.query(
    "SELECT data FROM brand_settings WHERE id = 'default' LIMIT 1"
  );
  const currentData = rows[0]?.data ?? {};
  const updatedBrand = { ...(currentData.brand || {}), ...cleanPatch };
  const updatedData = { ...currentData, brand: updatedBrand };
  const { rows: upserted } = await pool.query(
    `INSERT INTO brand_settings (id, data, updated_at)
     VALUES ('default', $1::jsonb, NOW())
     ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()
     RETURNING updated_at`,
    [JSON.stringify(updatedData)]
  );
  const updatedAt =
    upserted[0]?.updated_at instanceof Date
      ? upserted[0].updated_at.toISOString()
      : new Date().toISOString();
  return { brand: updatedBrand, updatedAt };
}

export async function appendAuditLog({ actor, action, targetId, details }) {
  const id = `aud_${Date.now().toString(36)}_${crypto.randomBytes(3).toString("hex")}`;
  if (!hasDatabase()) {
    const logs = await readJson(AUDIT_PATH, []);
    logs.unshift({
      id,
      timestamp: new Date().toISOString(),
      actorId: actor?.id ?? null,
      actorEmail: actor?.email ?? "anonymous",
      actorRole: actor?.role ?? "none",
      action,
      targetId: targetId ?? null,
      details: details ?? null,
    });
    await writeJson(AUDIT_PATH, logs.slice(0, 500));
    return;
  }

  const pool = getPool();
  await pool.query(
    `INSERT INTO audit_logs (id, actor_id, actor_email, actor_role, action, target_id, details)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      id,
      actor?.id ?? null,
      actor?.email ?? "anonymous",
      actor?.role ?? "none",
      action,
      targetId ?? null,
      details ?? null,
    ]
  );
}

export async function listAuditLogs() {
  if (!hasDatabase()) {
    return readJson(AUDIT_PATH, []);
  }
  const pool = getPool();
  const { rows } = await pool.query(
    "SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 200"
  );
  return rows.map((r) => ({
    id: r.id,
    timestamp: r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at,
    actorId: r.actor_id,
    actorEmail: r.actor_email,
    actorRole: r.actor_role,
    action: r.action,
    targetId: r.target_id,
    details: r.details,
  }));
}
