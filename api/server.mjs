import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const STORE_PATH = path.join(__dirname, "data", "mfc-store.json");
const ORDERS_PATH = path.join(__dirname, "data", "mfc-orders.json");
const PORT = Number(process.env.PORT || 4000);
const MANAGER_PIN = process.env.MFC_MANAGER_PIN || "1996";
const ALLOWED_ORIGIN = process.env.CORS_ORIGIN || "*";

const ORDER_STATUS_MESSAGES = {
  ORDER_PLACED: "We've received your order.",
  CONFIRMED: "Your order is confirmed.",
  PREPARING: "We're preparing your order.",
  READY_FOR_PICKUP: "Your order is ready for pickup.",
  OUT_FOR_DELIVERY: "Your order is on its way.",
  DELIVERED: "Your order has been delivered.",
  CANCELLED: "Your order has been cancelled.",
};

async function readOrders() {
  try {
    const raw = await fs.readFile(ORDERS_PATH, "utf-8");
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

async function writeOrders(orders) {
  await fs.writeFile(ORDERS_PATH, JSON.stringify(orders, null, 2), "utf-8");
}

async function readStore() {
  const raw = await fs.readFile(STORE_PATH, "utf-8");
  return JSON.parse(raw);
}

async function writeStore(data) {
  const nextData = {
    ...data,
    updatedAt: new Date().toISOString(),
  };
  await fs.writeFile(STORE_PATH, JSON.stringify(nextData, null, 2), "utf-8");
  return nextData;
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

function sendJson(res, status, payload) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
    "Access-Control-Allow-Methods": "GET, POST, PATCH, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, x-manager-pin",
  });
  res.end(JSON.stringify(payload));
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString("utf-8");
  return text ? JSON.parse(text) : {};
}

function isAuthorized(req) {
  return req.headers["x-manager-pin"] === MANAGER_PIN;
}

const server = http.createServer(async (req, res) => {
  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
      "Access-Control-Allow-Methods": "GET, POST, PATCH, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, x-manager-pin",
    });
    res.end();
    return;
  }

  const url = new URL(req.url || "/", `http://localhost:${PORT}`);
  const pathname = url.pathname;

  try {
    if (req.method === "GET" && pathname === "/health") {
      return sendJson(res, 200, { ok: true, service: "mfc-api" });
    }

    if (req.method === "GET" && pathname === "/store") {
      const store = await readStore();
      const branches = store.branches.map((b) => ({
        ...b,
        liveStatus: getBranchLiveStatus(b),
      }));
      const menu = store.menu.map((item) => ({
        ...item,
        rateLabel: formatMenuItemRate(item),
      }));
      return sendJson(res, 200, { ...store, branches, menu });
    }

    if (req.method === "GET" && pathname === "/menu") {
      const store = await readStore();
      const category = url.searchParams.get("category");
      const dietary = url.searchParams.get("dietary");
      const floor = url.searchParams.get("floor");
      const availableOnly = url.searchParams.get("availableOnly") === "true";

      let items = store.menu;
      if (category) items = items.filter((i) => i.category === category);
      if (dietary) items = items.filter((i) => i.dietary === dietary);
      if (floor) items = items.filter((i) => i.floor === floor);
      if (availableOnly) items = items.filter((i) => i.available);

      return sendJson(res, 200, {
        categories: store.categories,
        items: items.map((item) => ({
          ...item,
          rateLabel: formatMenuItemRate(item),
        })),
        updatedAt: store.updatedAt,
      });
    }

    if (req.method === "PATCH" && pathname === "/menu") {
      if (!isAuthorized(req)) {
        return sendJson(res, 401, { error: "Invalid manager passcode." });
      }
      const body = await readBody(req);
      if (!body.id) {
        return sendJson(res, 400, { error: "Item id is required." });
      }
      const store = await readStore();
      const idx = store.menu.findIndex((m) => m.id === body.id);
      if (idx === -1) {
        return sendJson(res, 404, { error: "Menu item not found." });
      }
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
      const saved = await writeStore(store);
      return sendJson(res, 200, { item: saved.menu[idx], updatedAt: saved.updatedAt });
    }

    if (req.method === "POST" && pathname === "/menu") {
      if (!isAuthorized(req)) {
        return sendJson(res, 401, { error: "Invalid manager passcode." });
      }
      const body = await readBody(req);
      if (!body.name || !body.category || !body.floor || !body.dietary) {
        return sendJson(res, 400, {
          error: "Name, category, floor, and dietary type are required.",
        });
      }
      const store = await readStore();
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
      const saved = await writeStore(store);
      return sendJson(res, 201, { item: newItem, updatedAt: saved.updatedAt });
    }

    if (req.method === "GET" && pathname === "/branches") {
      const store = await readStore();
      const branches = store.branches.map((b) => ({
        ...b,
        liveStatus: getBranchLiveStatus(b),
      }));
      return sendJson(res, 200, { branches, updatedAt: store.updatedAt });
    }

    if (req.method === "PATCH" && pathname === "/branches") {
      if (!isAuthorized(req)) {
        return sendJson(res, 401, { error: "Invalid manager passcode." });
      }
      const body = await readBody(req);
      const store = await readStore();
      const idx = store.branches.findIndex((b) => b.id === body.id);
      if (idx === -1) {
        return sendJson(res, 404, { error: "Branch not found." });
      }
      store.branches[idx] = {
        ...store.branches[idx],
        ...(body.hoursSummary !== undefined ? { hoursSummary: body.hoursSummary } : {}),
        ...(body.hoursDetail !== undefined ? { hoursDetail: body.hoursDetail } : {}),
        ...(body.isHoursVerified !== undefined
          ? { isHoursVerified: body.isHoursVerified }
          : {}),
        ...(body.primaryPhone !== undefined ? { primaryPhone: body.primaryPhone } : {}),
      };
      const saved = await writeStore(store);
      return sendJson(res, 200, {
        branch: {
          ...saved.branches[idx],
          liveStatus: getBranchLiveStatus(saved.branches[idx]),
        },
        updatedAt: saved.updatedAt,
      });
    }

    if (req.method === "POST" && pathname === "/orders/quote") {
      const body = await readBody(req);
      const store = await readStore();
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

      return sendJson(res, 200, {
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
        return sendJson(res, 400, { error: "Please enter your full name." });
      }
      if (!/^(\+91)?[6-9]\d{9}$/.test(customerPhone)) {
        return sendJson(res, 400, {
          error: "Enter a valid 10-digit Indian mobile number.",
        });
      }
      if (fulfillment === "delivery" && deliveryAddress.length < 6) {
        return sendJson(res, 400, {
          error: "Please enter your delivery address.",
        });
      }

      const store = await readStore();
      const branch = store.branches.find((b) => b.id === body.branchId);
      if (!branch) {
        return sendJson(res, 400, { error: "Please select a valid branch." });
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
          return sendJson(res, 409, {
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
        return sendJson(res, 400, {
          error: "Your cart is empty.",
        });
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

      const orders = await readOrders();
      orders.unshift(order);
      await writeOrders(orders);

      return sendJson(res, 201, { order });
    }

    if (req.method === "GET" && pathname.startsWith("/orders/")) {
      const orderId = decodeURIComponent(pathname.slice("/orders/".length));
      const orders = await readOrders();
      const order = orders.find((o) => o.id === orderId);
      if (!order) {
        return sendJson(res, 404, { error: "Order not found." });
      }
      return sendJson(res, 200, { order });
    }

    if (req.method === "GET" && pathname === "/admin/orders") {
      if (!isAuthorized(req)) {
        return sendJson(res, 401, { error: "Invalid manager passcode." });
      }
      const orders = await readOrders();
      return sendJson(res, 200, { orders });
    }

    if (
      req.method === "PATCH" &&
      pathname.startsWith("/admin/orders/") &&
      pathname.endsWith("/status")
    ) {
      if (!isAuthorized(req)) {
        return sendJson(res, 401, { error: "Invalid manager passcode." });
      }
      const orderId = decodeURIComponent(
        pathname.slice("/admin/orders/".length, -"/status".length)
      );
      const body = await readBody(req);
      const nextStatus = String(body.status || "");
      if (!ORDER_STATUS_MESSAGES[nextStatus]) {
        return sendJson(res, 400, { error: "Invalid order status." });
      }
      const orders = await readOrders();
      const idx = orders.findIndex((o) => o.id === orderId);
      if (idx === -1) {
        return sendJson(res, 404, { error: "Order not found." });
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
      await writeOrders(orders);
      return sendJson(res, 200, { order: orders[idx] });
    }

    sendJson(res, 404, { error: "Not found" });
  } catch (err) {
    sendJson(res, 500, { error: err instanceof Error ? err.message : "Server error" });
  }
});

server.listen(PORT, () => {
  console.log(`MFC standalone API listening on http://localhost:${PORT}`);
});
