import http from "node:http";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, "data");
const STORE_PATH = path.join(DATA_DIR, "mfc-store.json");
const ORDERS_PATH = path.join(DATA_DIR, "mfc-orders.json");
const USERS_PATH = path.join(DATA_DIR, "mfc-users.json");
const SESSIONS_PATH = path.join(DATA_DIR, "mfc-sessions.json");
const AUDIT_PATH = path.join(DATA_DIR, "mfc-audit.json");

const PORT = Number(process.env.PORT || 4000);
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const COOKIE_NAME = "mfc_session";
const IS_PROD = process.env.NODE_ENV === "production";

const OWNER_EMAIL = (
  process.env.MFC_OWNER_EMAIL || "admin@manikantafoodcourt.in"
).toLowerCase();
const OWNER_PASSWORD = process.env.MFC_OWNER_PASSWORD || "MfcOwner@1996!";

// In-memory login rate limiter: max 10 attempts per 15 min per IP
const loginAttempts = new Map();
const RATE_WINDOW_MS = 15 * 60 * 1000;
const RATE_MAX_ATTEMPTS = 10;

const ORDER_STATUS_MESSAGES = {
  ORDER_PLACED: "We've received your order.",
  CONFIRMED: "Your order is confirmed.",
  PREPARING: "We're preparing your order.",
  READY_FOR_PICKUP: "Your order is ready for pickup.",
  OUT_FOR_DELIVERY: "Your order is on its way.",
  DELIVERED: "Your order has been delivered.",
  CANCELLED: "Your order has been cancelled.",
};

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

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64, {
    N: 16384,
    r: 8,
    p: 1,
  });
  return `scrypt:${salt}:${derived.toString("hex")}`;
}

function verifyPassword(password, stored) {
  const parts = String(stored || "").split(":");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, hashHex] = parts;
  const expected = Buffer.from(hashHex, "hex");
  const actual = crypto.scryptSync(password, salt, 64, {
    N: 16384,
    r: 8,
    p: 1,
  });
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

function sha256(value) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

async function ensureBootstrapOwner() {
  const users = await readJson(USERS_PATH, []);
  if (users.length === 0) {
    const owner = {
      id: `usr_${crypto.randomBytes(6).toString("hex")}`,
      name: "MFC Owner",
      email: OWNER_EMAIL,
      passwordHash: hashPassword(OWNER_PASSWORD),
      role: "owner",
      branchId: null,
      active: true,
      createdAt: new Date().toISOString(),
    };
    await writeJson(USERS_PATH, [owner]);
  }
}

async function appendAuditLog({ actor, action, targetId, details }) {
  const logs = await readJson(AUDIT_PATH, []);
  logs.unshift({
    id: `aud_${Date.now().toString(36)}_${crypto.randomBytes(3).toString("hex")}`,
    timestamp: new Date().toISOString(),
    actorId: actor?.id ?? null,
    actorEmail: actor?.email ?? "anonymous",
    actorRole: actor?.role ?? "none",
    action,
    targetId: targetId ?? null,
    details: details ?? null,
  });
  // Keep latest 500 audit events
  await writeJson(AUDIT_PATH, logs.slice(0, 500));
}

function parseCookies(req) {
  const header = req.headers.cookie || "";
  const out = {};
  for (const pair of header.split(";")) {
    const idx = pair.indexOf("=");
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(val);
  }
  return out;
}

function buildCookieHeader(token, maxAgeSeconds) {
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    `Max-Age=${maxAgeSeconds}`,
    IS_PROD ? "SameSite=None" : "SameSite=Lax",
  ];
  if (IS_PROD) parts.push("Secure");
  return parts.join("; ");
}

function getAllowedOrigin(req) {
  const reqOrigin = req.headers.origin;
  const configured = (process.env.CORS_ORIGIN || "*").trim();
  if (configured === "*") {
    return reqOrigin || "*";
  }
  const allowlist = configured.split(",").map((s) => s.trim());
  if (reqOrigin && allowlist.includes(reqOrigin)) {
    return reqOrigin;
  }
  return allowlist[0] || "";
}

function corsHeaders(req) {
  const origin = getAllowedOrigin(req);
  const headers = {
    "Access-Control-Allow-Methods": "GET, POST, PATCH, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Credentials": "true",
    Vary: "Origin",
  };
  if (origin) {
    headers["Access-Control-Allow-Origin"] = origin;
  }
  return headers;
}

function sendJson(req, res, status, payload, extraHeaders = {}) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    ...corsHeaders(req),
    ...extraHeaders,
  });
  res.end(JSON.stringify(payload));
}

async function readBody(req) {
  const chunks = [];
  let totalBytes = 0;
  for await (const chunk of req) {
    totalBytes += chunk.length;
    if (totalBytes > 1024 * 1024) {
      throw new Error("Payload too large");
    }
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString("utf-8");
  return text ? JSON.parse(text) : {};
}

async function authenticateRequest(req) {
  const cookies = parseCookies(req);
  const rawToken = cookies[COOKIE_NAME];
  if (!rawToken) return null;

  const tokenHash = sha256(rawToken);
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
    session,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      branchId: user.branchId,
    },
  };
}

function checkRateLimit(ip) {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || now - entry.windowStart > RATE_WINDOW_MS) {
    loginAttempts.set(ip, { windowStart: now, count: 1 });
    return true;
  }
  if (entry.count >= RATE_MAX_ATTEMPTS) return false;
  entry.count += 1;
  return true;
}

function getBranchLiveStatus(branch, now = new Date()) {
  if (!branch.isHoursVerified) {
    return { isOpen: false, label: "Call to confirm hours" };
  }
  const istString = now.toLocaleString("en-US", { timeZone: "Asia/Kolkata" });
  const ist = new Date(istString);
  const day = ist.getDay();
  const currentMinutes = ist.getHours() * 60 + ist.getMinutes();

  const openHour =
    branch.id === "thagarapuvalasa" && day === 1 ? 9 : branch.openHour;
  const openMinutes = openHour * 60 + branch.openMinute;
  const closeMinutes = branch.closeHour * 60 + branch.closeMinute;

  const isOpen = currentMinutes >= openMinutes && currentMinutes < closeMinutes;
  return { isOpen, label: isOpen ? "Open Now" : "Closed Now" };
}

function formatMenuItemRate(item) {
  if (item.rate === null || item.rate === undefined) {
    return item.id === "custom-birthday-cakes"
      ? "Confirm on WhatsApp"
      : "In-store rate";
  }
  return `₹${item.rate} ${item.unit}`;
}

await ensureBootstrapOwner();

const server = http.createServer(async (req, res) => {
  if (req.method === "OPTIONS") {
    res.writeHead(204, corsHeaders(req));
    res.end();
    return;
  }

  const url = new URL(req.url || "/", `http://localhost:${PORT}`);
  const pathname = url.pathname;

  try {
    if (req.method === "GET" && pathname === "/health") {
      return sendJson(req, res, 200, { ok: true, service: "mfc-api" });
    }

    // --- Authentication ---
    if (req.method === "POST" && pathname === "/auth/login") {
      const clientIp =
        String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() ||
        req.socket.remoteAddress ||
        "unknown";

      if (!checkRateLimit(clientIp)) {
        return sendJson(req, res, 429, {
          error: "Too many sign-in attempts. Please wait 15 minutes and try again.",
        });
      }

      const body = await readBody(req);
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");

      const users = await readJson(USERS_PATH, []);
      const user = users.find((u) => u.email === email && u.active);

      if (!user || !verifyPassword(password, user.passwordHash)) {
        await appendAuditLog({
          actor: { email },
          action: "LOGIN_FAILED",
          details: `IP ${clientIp}`,
        });
        return sendJson(req, res, 401, {
          error: "Invalid email or password.",
        });
      }

      const rawToken = crypto.randomBytes(32).toString("hex");
      const tokenHash = sha256(rawToken);
      const now = Date.now();
      const sessions = (await readJson(SESSIONS_PATH, [])).filter(
        (s) => new Date(s.expiresAt).getTime() > now
      );
      sessions.push({
        id: `ses_${crypto.randomBytes(6).toString("hex")}`,
        userId: user.id,
        tokenHash,
        createdAt: new Date(now).toISOString(),
        expiresAt: new Date(now + SESSION_TTL_MS).toISOString(),
      });
      await writeJson(SESSIONS_PATH, sessions);

      const safeUser = {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        branchId: user.branchId,
      };
      await appendAuditLog({
        actor: safeUser,
        action: "LOGIN_SUCCESS",
      });

      return sendJson(
        req,
        res,
        200,
        { user: safeUser },
        { "Set-Cookie": buildCookieHeader(rawToken, SESSION_TTL_MS / 1000) }
      );
    }

    if (req.method === "POST" && pathname === "/auth/logout") {
      const cookies = parseCookies(req);
      const rawToken = cookies[COOKIE_NAME];
      if (rawToken) {
        const tokenHash = sha256(rawToken);
        const sessions = await readJson(SESSIONS_PATH, []);
        await writeJson(
          SESSIONS_PATH,
          sessions.filter((s) => s.tokenHash !== tokenHash)
        );
      }
      return sendJson(
        req,
        res,
        200,
        { ok: true },
        { "Set-Cookie": buildCookieHeader("", 0) }
      );
    }

    if (req.method === "GET" && pathname === "/auth/me") {
      const auth = await authenticateRequest(req);
      if (!auth) {
        return sendJson(req, res, 401, {
          error: "Your session has expired. Please sign in again.",
        });
      }
      return sendJson(req, res, 200, { user: auth.user });
    }

    // --- Public Storefront & Catalog ---
    if (req.method === "GET" && pathname === "/store") {
      const store = await readJson(STORE_PATH, {});
      const branches = (store.branches || []).map((b) => ({
        ...b,
        liveStatus: getBranchLiveStatus(b),
      }));
      const menu = (store.menu || []).map((item) => ({
        ...item,
        rateLabel: formatMenuItemRate(item),
      }));
      return sendJson(req, res, 200, { ...store, branches, menu });
    }

    if (req.method === "GET" && pathname === "/menu") {
      const store = await readJson(STORE_PATH, {});
      const category = url.searchParams.get("category");
      const dietary = url.searchParams.get("dietary");
      const floor = url.searchParams.get("floor");
      const availableOnly = url.searchParams.get("availableOnly") === "true";

      let items = store.menu || [];
      if (category) items = items.filter((i) => i.category === category);
      if (dietary) items = items.filter((i) => i.dietary === dietary);
      if (floor) items = items.filter((i) => i.floor === floor);
      if (availableOnly) items = items.filter((i) => i.available);

      return sendJson(req, res, 200, {
        categories: store.categories,
        items: items.map((item) => ({
          ...item,
          rateLabel: formatMenuItemRate(item),
        })),
        updatedAt: store.updatedAt,
      });
    }

    if (req.method === "GET" && pathname === "/branches") {
      const store = await readJson(STORE_PATH, {});
      const branches = (store.branches || []).map((b) => ({
        ...b,
        liveStatus: getBranchLiveStatus(b),
      }));
      return sendJson(req, res, 200, { branches, updatedAt: store.updatedAt });
    }

    // --- Public Server-Authoritative Orders ---
    if (req.method === "POST" && pathname === "/orders/quote") {
      const body = await readBody(req);
      const store = await readJson(STORE_PATH, {});
      const branch =
        store.branches.find((b) => b.id === body.branchId) ?? store.branches[0];
      const rawItems = Array.isArray(body.items) ? body.items : [];

      const lines = [];
      const unavailableItems = [];
      let knownSubtotal = 0;
      let hasUnlistedRates = false;

      for (const reqItem of rawItems) {
        const qty = Number(reqItem.quantity);
        if (!Number.isInteger(qty) || qty <= 0 || qty > 50) continue;
        const menuItem = store.menu.find((m) => m.id === reqItem.productId);
        if (!menuItem) continue;
        if (!menuItem.available) {
          unavailableItems.push(menuItem.name);
          continue;
        }
        const lineSubtotal =
          menuItem.rate !== null ? menuItem.rate * qty : null;
        if (lineSubtotal !== null) {
          knownSubtotal += lineSubtotal;
        } else {
          hasUnlistedRates = true;
        }
        lines.push({
          productId: menuItem.id,
          name: menuItem.name,
          quantity: qty,
          unitRate: menuItem.rate,
          unit: menuItem.unit,
          rateLabel: formatMenuItemRate(menuItem),
          lineSubtotal,
        });
      }

      return sendJson(req, res, 200, {
        valid: lines.length > 0 && unavailableItems.length === 0,
        branchId: branch.id,
        branchName: branch.shortName,
        fulfillment: body.fulfillment === "delivery" ? "delivery" : "pickup",
        lines,
        unavailableItems,
        knownSubtotal,
        hasUnlistedRates,
      });
    }

    if (req.method === "POST" && pathname === "/orders") {
      const body = await readBody(req);
      const customerName = String(body.customerName || "").trim();
      const customerPhone = String(body.customerPhone || "").replace(/\s+/g, "");
      const fulfillment = body.fulfillment === "delivery" ? "delivery" : "pickup";
      const deliveryAddress = String(body.deliveryAddress || "").trim();
      const instructions = String(body.instructions || "").trim();

      if (customerName.length < 2) {
        return sendJson(req, res, 400, { error: "Please enter your full name." });
      }
      if (!/^(\+91)?[6-9]\d{9}$/.test(customerPhone)) {
        return sendJson(req, res, 400, {
          error: "Enter a valid 10-digit Indian mobile number.",
        });
      }
      if (fulfillment === "delivery" && deliveryAddress.length < 6) {
        return sendJson(req, res, 400, {
          error: "Please enter your delivery address.",
        });
      }

      const store = await readJson(STORE_PATH, {});
      const branch = store.branches.find((b) => b.id === body.branchId);
      if (!branch) {
        return sendJson(req, res, 400, { error: "Please select a valid branch." });
      }

      const rawItems = Array.isArray(body.items) ? body.items : [];
      const lines = [];
      let knownSubtotal = 0;
      let hasUnlistedRates = false;

      for (const reqItem of rawItems) {
        const qty = Number(reqItem.quantity);
        if (!Number.isInteger(qty) || qty <= 0 || qty > 50) continue;
        const menuItem = store.menu.find((m) => m.id === reqItem.productId);
        if (!menuItem || !menuItem.available) {
          return sendJson(req, res, 409, {
            error: menuItem
              ? `${menuItem.name} is currently unavailable.`
              : "One or more selected items are invalid.",
          });
        }
        const lineSubtotal =
          menuItem.rate !== null ? menuItem.rate * qty : null;
        if (lineSubtotal !== null) {
          knownSubtotal += lineSubtotal;
        } else {
          hasUnlistedRates = true;
        }
        lines.push({
          productId: menuItem.id,
          name: menuItem.name,
          quantity: qty,
          unitRate: menuItem.rate,
          unit: menuItem.unit,
          rateLabel: formatMenuItemRate(menuItem),
          lineSubtotal,
        });
      }

      if (lines.length === 0) {
        return sendJson(req, res, 400, { error: "Your cart is empty." });
      }

      const now = new Date().toISOString();
      const orderId = `MFC-${Date.now().toString(36).toUpperCase()}`;
      const order = {
        id: orderId,
        branchId: branch.id,
        branchName: branch.shortName,
        branchPhone: branch.primaryPhone,
        fulfillment,
        customerName,
        customerPhone,
        deliveryAddress: fulfillment === "delivery" ? deliveryAddress : undefined,
        instructions: instructions || undefined,
        lines,
        knownSubtotal,
        hasUnlistedRates,
        status: "ORDER_PLACED",
        customerMessage: ORDER_STATUS_MESSAGES.ORDER_PLACED,
        events: [
          {
            status: "ORDER_PLACED",
            message: ORDER_STATUS_MESSAGES.ORDER_PLACED,
            timestamp: now,
          },
        ],
        createdAt: now,
        updatedAt: now,
      };

      const orders = await readJson(ORDERS_PATH, []);
      orders.unshift(order);
      await writeJson(ORDERS_PATH, orders);

      return sendJson(req, res, 201, { order });
    }

    if (req.method === "GET" && pathname.startsWith("/orders/")) {
      const orderId = decodeURIComponent(pathname.slice("/orders/".length));
      const orders = await readJson(ORDERS_PATH, []);
      const order = orders.find((o) => o.id === orderId);
      if (!order) {
        return sendJson(req, res, 404, { error: "Order not found." });
      }
      return sendJson(req, res, 200, { order });
    }

    // --- Protected Admin Endpoints (HttpOnly Session + RBAC + Branch Scope) ---
    if (req.method === "PATCH" && pathname === "/menu") {
      const auth = await authenticateRequest(req);
      if (!auth) return sendJson(req, res, 401, { error: "Authentication required." });

      const body = await readBody(req);
      if (!body.id) return sendJson(req, res, 400, { error: "Item id is required." });

      const store = await readJson(STORE_PATH, {});
      const idx = store.menu.findIndex((m) => m.id === body.id);
      if (idx === -1) return sendJson(req, res, 404, { error: "Menu item not found." });

      const current = store.menu[idx];
      const updatedRate = body.rate !== undefined ? body.rate : current.rate;

      store.menu[idx] = {
        ...current,
        available: body.available !== undefined ? body.available : current.available,
        rate: updatedRate,
        unit: body.unit !== undefined ? body.unit : current.unit,
        note: body.note !== undefined ? body.note : current.note,
        rateSource:
          updatedRate === null
            ? "unlisted"
            : body.rate !== undefined
              ? "in-store-confirmed"
              : current.rateSource,
      };
      store.updatedAt = new Date().toISOString();
      await writeJson(STORE_PATH, store);

      await appendAuditLog({
        actor: auth.user,
        action: "MENU_ITEM_UPDATED",
        targetId: body.id,
        details: `available=${store.menu[idx].available}, rate=${store.menu[idx].rate}`,
      });

      return sendJson(req, res, 200, {
        item: { ...store.menu[idx], rateLabel: formatMenuItemRate(store.menu[idx]) },
        updatedAt: store.updatedAt,
      });
    }

    if (req.method === "POST" && pathname === "/menu") {
      const auth = await authenticateRequest(req);
      if (!auth) return sendJson(req, res, 401, { error: "Authentication required." });

      const body = await readBody(req);
      if (!body.name || !body.category || !body.floor || !body.dietary) {
        return sendJson(req, res, 400, {
          error: "Name, category, floor, and dietary type are required.",
        });
      }

      const store = await readJson(STORE_PATH, {});
      const slug = String(body.name)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "");

      const newItem = {
        id: `${slug}-${Date.now().toString(36)}`,
        name: String(body.name).trim(),
        category: body.category,
        floor: body.floor,
        dietary: body.dietary,
        rate: body.rate ?? null,
        unit: body.unit || "in-store",
        rateSource:
          body.rate !== null && body.rate !== undefined
            ? "in-store-confirmed"
            : "unlisted",
        available: body.available ?? true,
        featured: body.featured ?? false,
        note: body.note ? String(body.note).trim() : undefined,
      };

      store.menu.push(newItem);
      store.updatedAt = new Date().toISOString();
      await writeJson(STORE_PATH, store);

      await appendAuditLog({
        actor: auth.user,
        action: "MENU_ITEM_CREATED",
        targetId: newItem.id,
        details: newItem.name,
      });

      return sendJson(req, res, 201, {
        item: { ...newItem, rateLabel: formatMenuItemRate(newItem) },
        updatedAt: store.updatedAt,
      });
    }

    if (req.method === "PATCH" && pathname === "/branches") {
      const auth = await authenticateRequest(req);
      if (!auth) return sendJson(req, res, 401, { error: "Authentication required." });

      const body = await readBody(req);
      if (
        auth.user.role === "manager" &&
        auth.user.branchId &&
        auth.user.branchId !== body.id
      ) {
        return sendJson(req, res, 403, {
          error: "Access restricted to your assigned branch.",
        });
      }

      const store = await readJson(STORE_PATH, {});
      const idx = store.branches.findIndex((b) => b.id === body.id);
      if (idx === -1) return sendJson(req, res, 404, { error: "Branch not found." });

      store.branches[idx] = {
        ...store.branches[idx],
        ...(body.hoursSummary !== undefined ? { hoursSummary: body.hoursSummary } : {}),
        ...(body.hoursDetail !== undefined ? { hoursDetail: body.hoursDetail } : {}),
        ...(body.isHoursVerified !== undefined
          ? { isHoursVerified: body.isHoursVerified }
          : {}),
        ...(body.primaryPhone !== undefined ? { primaryPhone: body.primaryPhone } : {}),
      };
      store.updatedAt = new Date().toISOString();
      await writeJson(STORE_PATH, store);

      await appendAuditLog({
        actor: auth.user,
        action: "BRANCH_UPDATED",
        targetId: body.id,
        details: `verified=${store.branches[idx].isHoursVerified}`,
      });

      return sendJson(req, res, 200, {
        branch: {
          ...store.branches[idx],
          liveStatus: getBranchLiveStatus(store.branches[idx]),
        },
        updatedAt: store.updatedAt,
      });
    }

    if (req.method === "GET" && pathname === "/admin/orders") {
      const auth = await authenticateRequest(req);
      if (!auth) return sendJson(req, res, 401, { error: "Authentication required." });

      let orders = await readJson(ORDERS_PATH, []);
      if (auth.user.role === "manager" && auth.user.branchId) {
        orders = orders.filter((o) => o.branchId === auth.user.branchId);
      }
      return sendJson(req, res, 200, { orders });
    }

    if (
      req.method === "PATCH" &&
      pathname.startsWith("/admin/orders/") &&
      pathname.endsWith("/status")
    ) {
      const auth = await authenticateRequest(req);
      if (!auth) return sendJson(req, res, 401, { error: "Authentication required." });

      const orderId = decodeURIComponent(
        pathname.slice("/admin/orders/".length, -"/status".length)
      );
      const body = await readBody(req);
      const nextStatus = String(body.status || "");
      if (!ORDER_STATUS_MESSAGES[nextStatus]) {
        return sendJson(req, res, 400, { error: "Invalid order status." });
      }

      const orders = await readJson(ORDERS_PATH, []);
      const idx = orders.findIndex((o) => o.id === orderId);
      if (idx === -1) return sendJson(req, res, 404, { error: "Order not found." });

      if (
        auth.user.role === "manager" &&
        auth.user.branchId &&
        orders[idx].branchId !== auth.user.branchId
      ) {
        return sendJson(req, res, 403, {
          error: "Access restricted to your assigned branch.",
        });
      }

      const now = new Date().toISOString();
      orders[idx] = {
        ...orders[idx],
        status: nextStatus,
        customerMessage: ORDER_STATUS_MESSAGES[nextStatus],
        updatedAt: now,
        events: [
          ...orders[idx].events,
          {
            status: nextStatus,
            message: ORDER_STATUS_MESSAGES[nextStatus],
            timestamp: now,
          },
        ],
      };
      await writeJson(ORDERS_PATH, orders);

      await appendAuditLog({
        actor: auth.user,
        action: "ORDER_STATUS_UPDATED",
        targetId: orderId,
        details: nextStatus,
      });

      return sendJson(req, res, 200, { order: orders[idx] });
    }

    // --- Owner-Only Staff & Audit Endpoints ---
    if (req.method === "GET" && pathname === "/admin/staff") {
      const auth = await authenticateRequest(req);
      if (!auth) return sendJson(req, res, 401, { error: "Authentication required." });
      if (auth.user.role !== "owner") {
        return sendJson(req, res, 403, { error: "Owner permission required." });
      }
      const users = await readJson(USERS_PATH, []);
      return sendJson(req, res, 200, {
        staff: users.map((u) => ({
          id: u.id,
          name: u.name,
          email: u.email,
          role: u.role,
          branchId: u.branchId,
          active: u.active,
          createdAt: u.createdAt,
        })),
      });
    }

    if (req.method === "POST" && pathname === "/admin/staff") {
      const auth = await authenticateRequest(req);
      if (!auth) return sendJson(req, res, 401, { error: "Authentication required." });
      if (auth.user.role !== "owner") {
        return sendJson(req, res, 403, { error: "Owner permission required." });
      }

      const body = await readBody(req);
      const name = String(body.name || "").trim();
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      const role = body.role === "owner" ? "owner" : "manager";
      const branchId = role === "manager" ? String(body.branchId || "") : null;

      if (!name || !email.includes("@") || password.length < 8) {
        return sendJson(req, res, 400, {
          error: "Name, valid email, and password (8+ characters) are required.",
        });
      }

      const users = await readJson(USERS_PATH, []);
      if (users.some((u) => u.email === email)) {
        return sendJson(req, res, 409, { error: "Staff email already exists." });
      }

      const newUser = {
        id: `usr_${crypto.randomBytes(6).toString("hex")}`,
        name,
        email,
        passwordHash: hashPassword(password),
        role,
        branchId,
        active: true,
        createdAt: new Date().toISOString(),
      };
      users.push(newUser);
      await writeJson(USERS_PATH, users);

      await appendAuditLog({
        actor: auth.user,
        action: "STAFF_CREATED",
        targetId: newUser.id,
        details: `${email} (${role}${branchId ? ` · ${branchId}` : ""})`,
      });

      return sendJson(req, res, 201, {
        staff: {
          id: newUser.id,
          name: newUser.name,
          email: newUser.email,
          role: newUser.role,
          branchId: newUser.branchId,
          active: newUser.active,
          createdAt: newUser.createdAt,
        },
      });
    }

    if (req.method === "PATCH" && pathname.startsWith("/admin/staff/")) {
      const auth = await authenticateRequest(req);
      if (!auth) return sendJson(req, res, 401, { error: "Authentication required." });
      if (auth.user.role !== "owner") {
        return sendJson(req, res, 403, { error: "Owner permission required." });
      }

      const staffId = decodeURIComponent(pathname.slice("/admin/staff/".length));
      if (staffId === auth.user.id) {
        return sendJson(req, res, 400, {
          error: "You cannot deactivate your own active account.",
        });
      }

      const body = await readBody(req);
      const users = await readJson(USERS_PATH, []);
      const idx = users.findIndex((u) => u.id === staffId);
      if (idx === -1) return sendJson(req, res, 404, { error: "Staff member not found." });

      users[idx] = {
        ...users[idx],
        active: body.active !== undefined ? Boolean(body.active) : users[idx].active,
      };
      await writeJson(USERS_PATH, users);

      // Revoke active sessions if deactivated
      if (!users[idx].active) {
        const sessions = await readJson(SESSIONS_PATH, []);
        await writeJson(
          SESSIONS_PATH,
          sessions.filter((s) => s.userId !== staffId)
        );
      }

      await appendAuditLog({
        actor: auth.user,
        action: users[idx].active ? "STAFF_REACTIVATED" : "STAFF_DEACTIVATED",
        targetId: staffId,
        details: users[idx].email,
      });

      return sendJson(req, res, 200, {
        staff: {
          id: users[idx].id,
          name: users[idx].name,
          email: users[idx].email,
          role: users[idx].role,
          branchId: users[idx].branchId,
          active: users[idx].active,
          createdAt: users[idx].createdAt,
        },
      });
    }

    if (req.method === "GET" && pathname === "/admin/audit-logs") {
      const auth = await authenticateRequest(req);
      if (!auth) return sendJson(req, res, 401, { error: "Authentication required." });
      if (auth.user.role !== "owner") {
        return sendJson(req, res, 403, { error: "Owner permission required." });
      }
      const logs = await readJson(AUDIT_PATH, []);
      return sendJson(req, res, 200, { logs });
    }

    sendJson(req, res, 404, { error: "Not found" });
  } catch (err) {
    sendJson(req, res, 500, {
      error: err instanceof Error ? err.message : "Server error",
    });
  }
});

server.listen(PORT, () => {
  console.log(`MFC standalone API listening on http://localhost:${PORT}`);
});
