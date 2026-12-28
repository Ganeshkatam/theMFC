import { getPool } from "./client.mjs";
import { ACTIVE_ORDER_STATUSES as CANONICAL_ACTIVE_STATUSES } from "../lib/orderLifecycle.mjs";

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_CUSTOM_DAYS = 366;

export const REPORTING_TIMEZONE = "Asia/Kolkata";

export const ACTIVE_ORDER_STATUSES = new Set(CANONICAL_ACTIVE_STATUSES);

function isExcludedOrderStatus(status) {
  return status === "REJECTED";
}

const VALID_PERIODS = new Set(["today", "last_7_days", "last_30_days", "custom"]);

/**
 * Format a UTC Date into YYYY-MM-DD in IST (UTC+05:30).
 */
export function toIstDateStr(date) {
  const ist = new Date(date.getTime() + IST_OFFSET_MS);
  const y = ist.getUTCFullYear();
  const m = String(ist.getUTCMonth() + 1).padStart(2, "0");
  const d = String(ist.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Format a UTC Date into YYYY-MM-DDTHH (hour bucket) in IST (UTC+05:30).
 */
export function toIstHourKey(date) {
  const ist = new Date(date.getTime() + IST_OFFSET_MS);
  const y = ist.getUTCFullYear();
  const m = String(ist.getUTCMonth() + 1).padStart(2, "0");
  const d = String(ist.getUTCDate()).padStart(2, "0");
  const h = String(ist.getUTCHours()).padStart(2, "0");
  return `${y}-${m}-${d}T${h}`;
}

/**
 * Convert an IST YYYY-MM-DD string to the UTC Date at 00:00:00.000 IST.
 */
function istDayStartUtc(dateStr) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utcMidnight = Date.UTC(year, month - 1, day, 0, 0, 0, 0);
  const check = new Date(utcMidnight);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return new Date(utcMidnight - IST_OFFSET_MS);
}

/**
 * Resolve and validate the reporting date range and equal-length previous period in IST.
 */
export function resolveDateRange(query = {}, now = new Date()) {
  const period = String(query.period || "last_7_days").trim();
  if (!VALID_PERIODS.has(period)) {
    return { error: "Invalid period. Use today, last_7_days, last_30_days, or custom.", status: 400 };
  }

  const todayStr = toIstDateStr(now);
  const todayStart = istDayStartUtc(todayStr);

  let startUtc;
  let endUtc;
  let startDateStr;
  let endDateStr;

  if (period === "today") {
    startDateStr = todayStr;
    endDateStr = todayStr;
    startUtc = todayStart;
    endUtc = new Date(todayStart.getTime() + DAY_MS - 1);
  } else if (period === "last_7_days") {
    startUtc = new Date(todayStart.getTime() - 6 * DAY_MS);
    endUtc = new Date(todayStart.getTime() + DAY_MS - 1);
    startDateStr = toIstDateStr(startUtc);
    endDateStr = todayStr;
  } else if (period === "last_30_days") {
    startUtc = new Date(todayStart.getTime() - 29 * DAY_MS);
    endUtc = new Date(todayStart.getTime() + DAY_MS - 1);
    startDateStr = toIstDateStr(startUtc);
    endDateStr = todayStr;
  } else {
    const rawStart = String(query.startDate || "").trim();
    const rawEnd = String(query.endDate || "").trim();
    const parsedStart = istDayStartUtc(rawStart);
    const parsedEnd = istDayStartUtc(rawEnd);
    if (!parsedStart || !parsedEnd) {
      return { error: "Custom period requires valid YYYY-MM-DD startDate and endDate.", status: 400 };
    }
    if (parsedStart.getTime() > parsedEnd.getTime()) {
      return { error: "startDate cannot be after endDate.", status: 400 };
    }
    const daySpan = Math.round((parsedEnd.getTime() - parsedStart.getTime()) / DAY_MS) + 1;
    if (daySpan > MAX_CUSTOM_DAYS) {
      return { error: `Date range cannot exceed ${MAX_CUSTOM_DAYS} days.`, status: 400 };
    }
    startDateStr = rawStart;
    endDateStr = rawEnd;
    startUtc = parsedStart;
    endUtc = new Date(parsedEnd.getTime() + DAY_MS - 1);
  }

  const spanMs = endUtc.getTime() - startUtc.getTime() + 1;
  const prevStartUtc = new Date(startUtc.getTime() - spanMs);
  const prevEndUtc = new Date(startUtc.getTime() - 1);

  return {
    period,
    startDate: startDateStr,
    endDate: endDateStr,
    startUtc,
    endUtc,
    prevStartUtc,
    prevEndUtc,
    dayCount: Math.round(spanMs / DAY_MS),
    timezone: REPORTING_TIMEZONE,
  };
}

/**
 * Enforce branch-level authorization on analytics requests.
 */
export function resolveBranchScope(user, requestedBranchId) {
  if (!user || !user.role) {
    return { error: "Authentication required.", status: 401 };
  }
  const reqBranch = requestedBranchId ? String(requestedBranchId).trim() : null;
  if (user.role === "owner") {
    return { branchId: reqBranch && reqBranch !== "all" ? reqBranch : null };
  }
  if (user.role === "manager") {
    if (!user.branchId) {
      return { error: "Manager account has no assigned branch.", status: 403 };
    }
    if (reqBranch && reqBranch !== "all" && reqBranch !== user.branchId) {
      return { error: "Access restricted to your assigned branch.", status: 403 };
    }
    return { branchId: user.branchId };
  }
  // Fail closed for all other roles (branch_manager, order_handover_staff, kitchen_staff, unknown)
  return { error: "Access denied for this role.", status: 403 };
}

export function computeDeltaPercent(current, previous) {
  if (!previous || previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

/**
 * Load bounded analytics dataset from Postgres.
 */
export async function loadAnalyticsDataset({ prevStartUtc, endUtc, branchId }) {
  const pool = getPool();
  const params = [prevStartUtc.toISOString(), endUtc.toISOString()];
  let branchClause = "";
  if (branchId) {
    params.push(branchId);
    branchClause = `AND branch_id = $3`;
  }

  const [ordersRes, branchesRes, categoriesRes, menuRes, overridesRes] = await Promise.all([
    pool.query(
      `SELECT id, branch_id, branch_name, fulfillment, known_subtotal, has_unlisted_rates, status, created_at
       FROM orders
       WHERE created_at >= $1 AND created_at <= $2 ${branchClause}
       ORDER BY created_at ASC`,
      params
    ),
    branchId
      ? pool.query("SELECT id, name, short_name FROM branches WHERE id = $1", [branchId])
      : pool.query("SELECT id, name, short_name FROM branches ORDER BY name ASC"),
    pool.query("SELECT id, label, sort_order FROM categories ORDER BY sort_order ASC"),
    pool.query("SELECT id, name, category_id, available FROM menu_items"),
    branchId
      ? pool.query(
          `SELECT branch_id, menu_item_id, visible, available, stock_qty, low_stock_threshold
           FROM branch_menu_item_overrides
           WHERE branch_id = $1`,
          [branchId]
        )
      : pool.query(
          `SELECT branch_id, menu_item_id, visible, available, stock_qty, low_stock_threshold
           FROM branch_menu_item_overrides`
        ),
  ]);

  const orderIds = ordersRes.rows.map((r) => r.id);
  const itemsByOrder = new Map();
  if (orderIds.length > 0) {
    const itemsRes = await pool.query(
      `SELECT order_id, product_id, name, quantity, unit_rate, line_subtotal
       FROM order_items
       WHERE order_id = ANY($1::text[])`,
      [orderIds]
    );
    for (const item of itemsRes.rows) {
      const list = itemsByOrder.get(item.order_id) || [];
      list.push({
        productId: item.product_id,
        name: item.name,
        quantity: Number(item.quantity),
        unitRate: item.unit_rate === null ? null : Number(item.unit_rate),
        lineSubtotal: item.line_subtotal === null ? null : Number(item.line_subtotal),
      });
      itemsByOrder.set(item.order_id, list);
    }
  }

  const orders = ordersRes.rows.map((o) => ({
    id: o.id,
    branchId: o.branch_id,
    branchName: o.branch_name,
    fulfillment: o.fulfillment,
    knownSubtotal: Number(o.known_subtotal || 0),
    hasUnlistedRates: Boolean(o.has_unlisted_rates),
    status: o.status,
    createdAt: o.created_at instanceof Date ? o.created_at.toISOString() : o.created_at,
    lines: itemsByOrder.get(o.id) || [],
  }));

  return {
    orders,
    branches: branchesRes.rows.map((b) => ({
      id: b.id,
      name: b.name,
      shortName: b.short_name,
    })),
    categories: categoriesRes.rows.map((c) => ({ id: c.id, label: c.label })),
    menuItems: menuRes.rows.map((m) => ({
      id: m.id,
      name: m.name,
      category: m.category_id,
      available: Boolean(m.available),
    })),
    branchOverrides: (overridesRes?.rows || []).map((ov) => ({
      branchId: ov.branch_id,
      menuItemId: ov.menu_item_id,
      visible: Boolean(ov.visible),
      available: ov.available === null || ov.available === undefined ? null : Boolean(ov.available),
      stockQty: ov.stock_qty === null || ov.stock_qty === undefined ? null : Number(ov.stock_qty),
      lowStockThreshold:
        ov.low_stock_threshold === null || ov.low_stock_threshold === undefined
          ? 5
          : Number(ov.low_stock_threshold),
    })),
  };
}

function splitOrdersByWindow(orders, range) {
  const startMs = range.startUtc.getTime();
  const endMs = range.endUtc.getTime();
  const prevStartMs = range.prevStartUtc.getTime();
  const prevEndMs = range.prevEndUtc.getTime();

  const current = [];
  const previous = [];
  for (const o of orders) {
    const t = new Date(o.createdAt).getTime();
    if (t >= startMs && t <= endMs) current.push(o);
    else if (t >= prevStartMs && t <= prevEndMs) previous.push(o);
  }
  return { current, previous };
}

export function computeOverview(dataset, range, branchScope) {
  const { current, previous } = splitOrdersByWindow(dataset.orders, range);

  const validCurrent = current.filter((o) => !isExcludedOrderStatus(o.status));
  const validPrevious = previous.filter((o) => !isExcludedOrderStatus(o.status));

  const currentSubtotal = validCurrent.reduce((sum, o) => sum + Number(o.knownSubtotal || 0), 0);
  const previousSubtotal = validPrevious.reduce((sum, o) => sum + Number(o.knownSubtotal || 0), 0);
  const unlistedOrderCount = validCurrent.filter((o) => o.hasUnlistedRates).length;
  const rejectedCount = current.filter((o) => isExcludedOrderStatus(o.status)).length;
  const activeOrders = validCurrent.filter((o) => ACTIVE_ORDER_STATUSES.has(o.status)).length;
  const overrides = Array.isArray(dataset.branchOverrides) ? dataset.branchOverrides : [];
  let soldOutItems = dataset.menuItems.filter((m) => !m.available).length;
  let notSoldAtBranchItems = 0;
  let lowStockItems = 0;

  if (branchScope && overrides.length > 0) {
    const ovByItem = new Map(overrides.map((o) => [o.menuItemId, o]));
    let branchSoldOut = 0;
    for (const m of dataset.menuItems) {
      const ov = ovByItem.get(m.id) ?? null;
      if (ov && ov.visible === false) {
        notSoldAtBranchItems += 1;
        continue;
      }
      const stockZero = ov && ov.stockQty !== null && ov.stockQty <= 0;
      const effAvail = m.available && (!ov || ov.available !== false) && !stockZero;
      if (!effAvail) branchSoldOut += 1;
      else if (ov && ov.stockQty !== null && ov.stockQty > 0 && ov.stockQty <= ov.lowStockThreshold) {
        lowStockItems += 1;
      }
    }
    soldOutItems = branchSoldOut;
  } else if (overrides.length > 0) {
    const lowStockItemIds = new Set();
    for (const ov of overrides) {
      if (ov.visible !== false && ov.stockQty !== null && ov.stockQty > 0 && ov.stockQty <= ov.lowStockThreshold) {
        lowStockItemIds.add(ov.menuItemId);
      }
    }
    lowStockItems = lowStockItemIds.size;
  }

  return {
    currency: "INR",
    timezone: range.timezone,
    period: range.period,
    startDate: range.startDate,
    endDate: range.endDate,
    branchScope,
    knownSubtotal: {
      amountInr: currentSubtotal,
      previousAmountInr: previousSubtotal,
      deltaPercent: computeDeltaPercent(currentSubtotal, previousSubtotal),
      unlistedOrderCount,
    },
    orders: {
      total: validCurrent.length,
      previousTotal: validPrevious.length,
      deltaPercent: computeDeltaPercent(validCurrent.length, validPrevious.length),
      rejectedCount,
      cancelledCount: rejectedCount,
    },
    activeOrders,
    soldOutItems,
    lowStockItems,
    notSoldAtBranchItems,
    totalMenuItems: dataset.menuItems.length,
    generatedAt: new Date().toISOString(),
  };
}

export function computeSubtotalTrend(dataset, range, branchScope) {
  const { current, previous } = splitOrdersByWindow(dataset.orders, range);
  const validCurrent = current.filter((o) => !isExcludedOrderStatus(o.status));
  const validPrevious = previous.filter((o) => !isExcludedOrderStatus(o.status));

  const isHourly = range.period === "today" || range.dayCount === 1;
  const buckets = [];

  if (isHourly) {
    for (let h = 0; h < 24; h++) {
      const hh = String(h).padStart(2, "0");
      buckets.push({
        index: h,
        bucketKey: `${range.startDate}T${hh}`,
        label: `${hh}:00`,
        currentSubtotalInr: 0,
        previousSubtotalInr: 0,
        orderCount: 0,
      });
    }
    for (const o of validCurrent) {
      const hourPart = Number(toIstHourKey(new Date(o.createdAt)).slice(-2));
      if (buckets[hourPart]) {
        buckets[hourPart].currentSubtotalInr += Number(o.knownSubtotal || 0);
        buckets[hourPart].orderCount += 1;
      }
    }
    for (const o of validPrevious) {
      const hourPart = Number(toIstHourKey(new Date(o.createdAt)).slice(-2));
      if (buckets[hourPart]) {
        buckets[hourPart].previousSubtotalInr += Number(o.knownSubtotal || 0);
      }
    }
  } else {
    const startMs = range.startUtc.getTime();
    const prevStartMs = range.prevStartUtc.getTime();
    for (let i = 0; i < range.dayCount; i++) {
      const dStr = toIstDateStr(new Date(startMs + i * DAY_MS));
      buckets.push({
        index: i,
        bucketKey: dStr,
        label: dStr.slice(5),
        currentSubtotalInr: 0,
        previousSubtotalInr: 0,
        orderCount: 0,
      });
    }
    for (const o of validCurrent) {
      const idx = Math.floor((new Date(o.createdAt).getTime() - startMs) / DAY_MS);
      if (buckets[idx]) {
        buckets[idx].currentSubtotalInr += Number(o.knownSubtotal || 0);
        buckets[idx].orderCount += 1;
      }
    }
    for (const o of validPrevious) {
      const idx = Math.floor((new Date(o.createdAt).getTime() - prevStartMs) / DAY_MS);
      if (buckets[idx]) {
        buckets[idx].previousSubtotalInr += Number(o.knownSubtotal || 0);
      }
    }
  }

  return {
    currency: "INR",
    timezone: range.timezone,
    period: range.period,
    startDate: range.startDate,
    endDate: range.endDate,
    branchScope,
    granularity: isHourly ? "hour" : "day",
    hasUnlistedRates: validCurrent.some((o) => o.hasUnlistedRates),
    series: buckets.map(({ bucketKey, label, currentSubtotalInr, previousSubtotalInr, orderCount }) => ({
      bucketKey,
      label,
      currentSubtotalInr,
      previousSubtotalInr,
      orderCount,
    })),
    generatedAt: new Date().toISOString(),
  };
}

export function computeFulfillment(dataset, range, branchScope) {
  const { current } = splitOrdersByWindow(dataset.orders, range);
  const validCurrent = current.filter((o) => !isExcludedOrderStatus(o.status));

  const counts = { pickup: 0, delivery: 0, other: 0 };
  for (const o of validCurrent) {
    if (o.fulfillment === "pickup") counts.pickup += 1;
    else if (o.fulfillment === "delivery") counts.delivery += 1;
    else counts.other += 1;
  }

  const total = validCurrent.length;
  const pct = (n) => (total > 0 ? Math.round((n / total) * 1000) / 10 : 0);

  const channels = [
    { channel: "pickup", label: "Pickup", count: counts.pickup, percentage: pct(counts.pickup) },
    { channel: "delivery", label: "Delivery", count: counts.delivery, percentage: pct(counts.delivery) },
  ];
  if (counts.other > 0) {
    channels.push({ channel: "other", label: "Other", count: counts.other, percentage: pct(counts.other) });
  }

  return {
    timezone: range.timezone,
    period: range.period,
    startDate: range.startDate,
    endDate: range.endDate,
    branchScope,
    totalOrders: total,
    channels,
    generatedAt: new Date().toISOString(),
  };
}

export function computeTopProducts(dataset, range, branchScope) {
  const { current, previous } = splitOrdersByWindow(dataset.orders, range);
  const validCurrent = current.filter((o) => !isExcludedOrderStatus(o.status));
  const validPrevious = previous.filter((o) => !isExcludedOrderStatus(o.status));

  const prevUnitsMap = new Map();
  for (const o of validPrevious) {
    for (const line of o.lines || []) {
      prevUnitsMap.set(line.productId, (prevUnitsMap.get(line.productId) || 0) + Number(line.quantity || 0));
    }
  }

  const productMap = new Map();
  for (const o of validCurrent) {
    const seenInOrder = new Set();
    for (const line of o.lines || []) {
      const prev = productMap.get(line.productId) || {
        productId: line.productId,
        name: line.name,
        unitsSold: 0,
        orderCount: 0,
        knownSalesInr: 0,
        hasUnlistedRates: false,
      };
      prev.unitsSold += Number(line.quantity || 0);
      if (!seenInOrder.has(line.productId)) {
        prev.orderCount += 1;
        seenInOrder.add(line.productId);
      }
      if (line.lineSubtotal !== null && line.lineSubtotal !== undefined) {
        prev.knownSalesInr += Number(line.lineSubtotal);
      } else {
        prev.hasUnlistedRates = true;
      }
      productMap.set(line.productId, prev);
    }
  }

  const items = Array.from(productMap.values())
    .map((p) => {
      const previousUnitsSold = prevUnitsMap.get(p.productId) || 0;
      return {
        ...p,
        previousUnitsSold,
        deltaPercent: computeDeltaPercent(p.unitsSold, previousUnitsSold),
      };
    })
    .sort((a, b) => b.unitsSold - a.unitsSold || b.knownSalesInr - a.knownSalesInr)
    .slice(0, 8);

  return {
    currency: "INR",
    rankingMetric: "units_sold",
    timezone: range.timezone,
    period: range.period,
    startDate: range.startDate,
    endDate: range.endDate,
    branchScope,
    items,
    generatedAt: new Date().toISOString(),
  };
}

export function computeCategoryPerformance(dataset, range, branchScope) {
  const { current } = splitOrdersByWindow(dataset.orders, range);
  const validCurrent = current.filter((o) => !isExcludedOrderStatus(o.status));

  const menuCatMap = new Map(dataset.menuItems.map((m) => [m.id, m.category]));
  const catLabelMap = new Map(dataset.categories.map((c) => [c.id, c.label]));
  const agg = new Map();

  for (const o of validCurrent) {
    for (const line of o.lines || []) {
      const catId = menuCatMap.get(line.productId) || "uncategorized";
      const label = catLabelMap.get(catId) || "Other";
      const entry = agg.get(catId) || {
        categoryId: catId,
        label,
        unitsSold: 0,
        knownSalesInr: 0,
      };
      entry.unitsSold += Number(line.quantity || 0);
      if (line.lineSubtotal !== null && line.lineSubtotal !== undefined) {
        entry.knownSalesInr += Number(line.lineSubtotal);
      }
      agg.set(catId, entry);
    }
  }

  const items = Array.from(agg.values()).sort(
    (a, b) => b.knownSalesInr - a.knownSalesInr || b.unitsSold - a.unitsSold
  );

  return {
    currency: "INR",
    timezone: range.timezone,
    period: range.period,
    startDate: range.startDate,
    endDate: range.endDate,
    branchScope,
    items,
    generatedAt: new Date().toISOString(),
  };
}

export function computeBranchPerformance(dataset, range, branchScope) {
  const { current, previous } = splitOrdersByWindow(dataset.orders, range);
  const validCurrent = current.filter((o) => !isExcludedOrderStatus(o.status));
  const validPrevious = previous.filter((o) => !isExcludedOrderStatus(o.status));

  const prevByBranch = new Map();
  for (const o of validPrevious) {
    prevByBranch.set(
      o.branchId,
      (prevByBranch.get(o.branchId) || 0) + Number(o.knownSubtotal || 0)
    );
  }

  const currByBranch = new Map();
  for (const o of validCurrent) {
    const entry = currByBranch.get(o.branchId) || { subtotal: 0, count: 0 };
    entry.subtotal += Number(o.knownSubtotal || 0);
    entry.count += 1;
    currByBranch.set(o.branchId, entry);
  }

  const items = dataset.branches
    .map((b) => {
      const curr = currByBranch.get(b.id) || { subtotal: 0, count: 0 };
      const prevSubtotal = prevByBranch.get(b.id) || 0;
      return {
        branchId: b.id,
        branchName: b.name,
        shortName: b.shortName,
        knownSubtotalInr: curr.subtotal,
        previousSubtotalInr: prevSubtotal,
        deltaPercent: computeDeltaPercent(curr.subtotal, prevSubtotal),
        orderCount: curr.count,
      };
    })
    .sort((a, b) => b.knownSubtotalInr - a.knownSubtotalInr || b.orderCount - a.orderCount);

  return {
    currency: "INR",
    timezone: range.timezone,
    period: range.period,
    startDate: range.startDate,
    endDate: range.endDate,
    branchScope,
    items,
    generatedAt: new Date().toISOString(),
  };
}
