import crypto from "node:crypto";
import { getPool } from "./client.mjs";
import { enqueueOutboxEventTx } from "./outboxRepository.mjs";
import {
  deriveOrderVerificationCode,
  hashVerificationCode,
} from "../lib/deliveryWorkflow.mjs";

const ALLOWED_NOTIFICATION_CATEGORIES = new Set(["orders", "updates", "branch"]);
const ALLOWED_ISSUE_CATEGORIES = new Set(["delivery", "payment", "app", "branch", "other"]);
const VERIFICATION_CODE_TTL_MS = 24 * 60 * 60 * 1000;

function todayIstDateString(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const y = parts.find((p) => p.type === "year")?.value || "2026";
  const m = parts.find((p) => p.type === "month")?.value || "01";
  const d = parts.find((p) => p.type === "day")?.value || "01";
  return `${y}-${m}-${d}`;
}

export async function appendRiderNotificationTx(
  client,
  { riderId, category = "orders", title, body, orderId = null }
) {
  if (!riderId || !title) return null;
  const safeCat = ALLOWED_NOTIFICATION_CATEGORIES.has(category) ? category : "orders";
  const id = `rntf_${crypto.randomBytes(8).toString("hex")}`;
  const { rows } = await client.query(
    `INSERT INTO rider_notifications (id, rider_id, category, title, body, order_id)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id, rider_id, category, title, body, order_id, read_at, created_at`,
    [
      id,
      riderId,
      safeCat,
      String(title).trim().slice(0, 120),
      String(body || "").trim().slice(0, 500),
      orderId ?? null,
    ]
  );
  return rows[0] ? mapNotificationRow(rows[0]) : null;
}

function mapNotificationRow(r) {
  return {
    id: r.id,
    riderId: r.rider_id,
    category: r.category,
    title: r.title,
    body: r.body,
    orderId: r.order_id ?? null,
    readAt: r.read_at instanceof Date ? r.read_at.toISOString() : r.read_at ?? null,
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at,
  };
}

function mapHandoverRow(r) {
  return {
    id: r.id,
    riderId: r.rider_id,
    branchId: r.branch_id,
    branchName: r.branch_name || r.branch_id,
    handoverDate:
      r.handover_date instanceof Date
        ? r.handover_date.toISOString().slice(0, 10)
        : String(r.handover_date).slice(0, 10),
    totalAmountInr: Number(r.total_amount_inr || 0),
    orderCount: Number(r.order_count || 0),
    status: r.status,
    note: r.note ?? null,
    confirmedAt:
      r.confirmed_at instanceof Date ? r.confirmed_at.toISOString() : r.confirmed_at ?? null,
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at,
  };
}

function mapIssueRow(r) {
  return {
    id: r.id,
    riderId: r.rider_id,
    branchId: r.branch_id ?? null,
    orderId: r.order_id ?? null,
    category: r.category,
    description: r.description,
    status: r.status,
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at,
    resolvedAt:
      r.resolved_at instanceof Date ? r.resolved_at.toISOString() : r.resolved_at ?? null,
  };
}

export async function getRiderPaymentSummary(riderId) {
  const pool = getPool();
  const [dailyRes, pendingRes, handoversRes] = await Promise.all([
    pool.query(
      `SELECT to_char(o.paid_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS collection_date,
              COUNT(*)::int AS order_count,
              COALESCE(SUM(o.payment_collected_amount_inr), 0)::int AS total_amount_inr,
              COUNT(ho.order_id)::int AS handed_over_count
       FROM orders o
       LEFT JOIN rider_cash_handover_orders ho ON ho.order_id = o.id
       WHERE o.payment_collected_by_type = 'rider'
         AND o.payment_collected_by_id = $1
         AND o.payment_method = 'cod'
         AND o.payment_status = 'paid'
         AND o.payment_collected_amount_inr IS NOT NULL
         AND o.paid_at IS NOT NULL
       GROUP BY 1
       ORDER BY 1 DESC
       LIMIT 60`,
      [riderId]
    ),
    pool.query(
      `SELECT o.id AS order_id,
              o.branch_id,
              b.short_name AS branch_name,
              o.payment_collected_amount_inr AS amount_inr,
              o.paid_at
       FROM orders o
       LEFT JOIN rider_cash_handover_orders ho ON ho.order_id = o.id
       LEFT JOIN branches b ON b.id = o.branch_id
       WHERE o.payment_collected_by_type = 'rider'
         AND o.payment_collected_by_id = $1
         AND o.payment_method = 'cod'
         AND o.payment_status = 'paid'
         AND o.payment_collected_amount_inr > 0
         AND ho.order_id IS NULL
       ORDER BY o.paid_at ASC`,
      [riderId]
    ),
    pool.query(
      `SELECT h.*, b.short_name AS branch_name
       FROM rider_cash_handovers h
       LEFT JOIN branches b ON b.id = h.branch_id
       WHERE h.rider_id = $1
       ORDER BY h.created_at DESC
       LIMIT 50`,
      [riderId]
    ),
  ]);

  const pendingOrders = pendingRes.rows.map((r) => ({
    orderId: r.order_id,
    branchId: r.branch_id,
    branchName: r.branch_name || r.branch_id,
    amountInr: Number(r.amount_inr || 0),
    paidAt: r.paid_at instanceof Date ? r.paid_at.toISOString() : r.paid_at ?? null,
  }));
  const handoverDate = todayIstDateString();
  const branchGroupsMap = new Map();
  for (const ord of pendingOrders) {
    const existing = branchGroupsMap.get(ord.branchId);
    if (existing) {
      existing.totalAmountInr += ord.amountInr;
      existing.orderCount += 1;
      existing.orderIds.push(ord.orderId);
    } else {
      branchGroupsMap.set(ord.branchId, {
        handoverDate,
        branchId: ord.branchId,
        branchName: ord.branchName,
        totalAmountInr: ord.amountInr,
        orderCount: 1,
        orderIds: [ord.orderId],
      });
    }
  }
  const pendingHandoversByBranch = [...branchGroupsMap.values()];
  const pendingTotalAllBranchesInr = pendingOrders.reduce((sum, o) => sum + o.amountInr, 0);
  // Legacy single-object field matches the first branch group so UI/callers never
  // show a combined cross-branch total that differs from what submitCashHandover writes.
  const primaryPending = pendingHandoversByBranch[0] ?? {
    handoverDate,
    branchId: null,
    branchName: null,
    totalAmountInr: 0,
    orderCount: 0,
    orderIds: [],
  };

  return {
    pendingHandover: primaryPending,
    pendingHandoversByBranch,
    pendingTotalAllBranchesInr,
    pendingOrderCountAllBranches: pendingOrders.length,
    dailyCollections: dailyRes.rows.map((r) => ({
      date: r.collection_date,
      orderCount: Number(r.order_count || 0),
      totalAmountInr: Number(r.total_amount_inr || 0),
      handedOverCount: Number(r.handed_over_count || 0),
      allHandedOver: Number(r.order_count || 0) > 0 && Number(r.handed_over_count || 0) >= Number(r.order_count || 0),
    })),
    handovers: handoversRes.rows.map(mapHandoverRow),
  };
}

export async function submitRiderCashHandover({ riderId, branchId = null, note = null }) {
  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const params = [riderId];
    let branchFilter = "";
    if (branchId) {
      params.push(branchId);
      branchFilter = "AND o.branch_id = $2";
    }

    const pendingRes = await client.query(
      `SELECT o.id, o.branch_id, b.short_name AS branch_name, o.payment_collected_amount_inr AS amount_inr
       FROM orders o
       LEFT JOIN branches b ON b.id = o.branch_id
       WHERE o.payment_collected_by_type = 'rider'
         AND o.payment_collected_by_id = $1
         AND o.payment_method = 'cod'
         AND o.payment_status = 'paid'
         AND o.payment_collected_amount_inr > 0
         ${branchFilter}
         AND NOT EXISTS (
           SELECT 1 FROM rider_cash_handover_orders ho WHERE ho.order_id = o.id
         )
       ORDER BY o.id ASC
       FOR UPDATE OF o`,
      params
    );

    if (pendingRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 409,
        code: "NO_PENDING_COD",
        error: "There are no unsubmitted COD collections to hand over.",
      };
    }

    // Group cleanly by branch if caller didn't specify one (hand over first branch with orders)
    const targetBranchId = branchId || pendingRes.rows[0].branch_id;
    const rowsForBranch = pendingRes.rows.filter((r) => r.branch_id === targetBranchId);
    const branchName = rowsForBranch[0]?.branch_name || targetBranchId;
    const totalAmountInr = rowsForBranch.reduce((sum, r) => sum + Number(r.amount_inr || 0), 0);
    const orderCount = rowsForBranch.length;
    const handoverDate = todayIstDateString();
    const handoverId = `rhnd_${crypto.randomBytes(8).toString("hex")}`;
    const cleanNote = typeof note === "string" && note.trim() ? note.trim().slice(0, 500) : null;

    const { rows } = await client.query(
      `INSERT INTO rider_cash_handovers (id, rider_id, branch_id, handover_date, total_amount_inr, order_count, status, note)
       VALUES ($1, $2, $3, $4::date, $5, $6, 'submitted', $7)
       RETURNING *`,
      [handoverId, riderId, targetBranchId, handoverDate, totalAmountInr, orderCount, cleanNote]
    );

    for (const ord of rowsForBranch) {
      await client.query(
        `INSERT INTO rider_cash_handover_orders (handover_id, order_id, amount_inr)
         VALUES ($1, $2, $3)`,
        [handoverId, ord.id, Number(ord.amount_inr)]
      );
    }

    await appendRiderNotificationTx(client, {
      riderId,
      category: "branch",
      title: "Cash handover submitted",
      body: `₹${totalAmountInr} (${orderCount} ${orderCount === 1 ? "delivery" : "deliveries"}) submitted to ${branchName}.`,
    });

    await client.query("COMMIT");
    return {
      ok: true,
      handover: mapHandoverRow({ ...rows[0], branch_name: branchName }),
    };
  } catch (err) {
    await client.query("ROLLBACK");
    if (err?.code === "23505") {
      return {
        ok: false,
        status: 409,
        code: "HANDOVER_CONFLICT",
        error: "One or more orders were already included in a handover. Please refresh.",
      };
    }
    throw err;
  } finally {
    client.release();
  }
}

export async function listRiderNotifications(riderId, { category = "all", limit = 50 } = {}) {
  const pool = getPool();
  const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 100);
  const filterCat =
    category && category !== "all" && ALLOWED_NOTIFICATION_CATEGORIES.has(category)
      ? category
      : null;

  const [listRes, unreadRes] = await Promise.all([
    filterCat
      ? pool.query(
          `SELECT id, rider_id, category, title, body, order_id, read_at, created_at
           FROM rider_notifications
           WHERE rider_id = $1 AND category = $2
           ORDER BY created_at DESC
           LIMIT $3`,
          [riderId, filterCat, safeLimit]
        )
      : pool.query(
          `SELECT id, rider_id, category, title, body, order_id, read_at, created_at
           FROM rider_notifications
           WHERE rider_id = $1
           ORDER BY created_at DESC
           LIMIT $2`,
          [riderId, safeLimit]
        ),
    pool.query(
      `SELECT COUNT(*)::int AS unread_count
       FROM rider_notifications
       WHERE rider_id = $1 AND read_at IS NULL`,
      [riderId]
    ),
  ]);

  return {
    notifications: listRes.rows.map(mapNotificationRow),
    unreadCount: Number(unreadRes.rows[0]?.unread_count || 0),
  };
}

export async function markRiderNotificationRead(riderId, notificationId) {
  const pool = getPool();
  const { rows } = await pool.query(
    `UPDATE rider_notifications
     SET read_at = COALESCE(read_at, NOW())
     WHERE id = $1 AND rider_id = $2
     RETURNING id, rider_id, category, title, body, order_id, read_at, created_at`,
    [notificationId, riderId]
  );
  return rows[0] ? mapNotificationRow(rows[0]) : null;
}

export async function markAllRiderNotificationsRead(riderId) {
  const pool = getPool();
  const res = await pool.query(
    `UPDATE rider_notifications
     SET read_at = NOW()
     WHERE rider_id = $1 AND read_at IS NULL`,
    [riderId]
  );
  return Number(res.rowCount || 0);
}

export async function createRiderIssueReport({
  riderId,
  branchId = null,
  orderId = null,
  category = "delivery",
  description,
}) {
  const cleanDesc = String(description || "").trim();
  if (cleanDesc.length < 5 || cleanDesc.length > 1000) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_DESCRIPTION",
      error: "Please describe the issue (5 to 1000 characters).",
    };
  }
  const safeCat = ALLOWED_ISSUE_CATEGORIES.has(String(category || "").toLowerCase())
    ? String(category).toLowerCase()
    : "other";
  const pool = getPool();
  const id = `riss_${crypto.randomBytes(8).toString("hex")}`;
  const safeBranch = branchId && String(branchId).trim() ? String(branchId).trim() : null;
  const safeOrder = orderId && String(orderId).trim() ? String(orderId).trim() : null;
  try {
    const { rows } = await pool.query(
      `INSERT INTO rider_issue_reports (id, rider_id, branch_id, order_id, category, description, status)
       VALUES ($1, $2, $3, $4, $5, $6, 'open')
       RETURNING *`,
      [id, riderId, safeBranch, safeOrder, safeCat, cleanDesc]
    );
    return { ok: true, issue: mapIssueRow(rows[0]) };
  } catch (err) {
    if (err?.code === "23503") {
      return {
        ok: false,
        status: 400,
        code: "INVALID_REFERENCE",
        error: "Selected order or branch does not exist.",
      };
    }
    throw err;
  }
}

export async function listRiderIssueReports(riderId) {
  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT * FROM rider_issue_reports
     WHERE rider_id = $1
     ORDER BY created_at DESC
     LIMIT 30`,
    [riderId]
  );
  return rows.map(mapIssueRow);
}

/**
 * Re-sends the customer's existing deterministic delivery OTP reminder
 * via the notification outbox. Never exposes the plaintext OTP to the rider.
 */
export async function resendDeliveryOtpReminder({ rider, deliveryId }) {
  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const dRes = await client.query(
      `SELECT d.id, d.order_id, d.branch_id, d.status, d.current_rider_id, d.verified_at,
              d.verification_code_hash, d.verification_expires_at,
              o.customer_id, o.branch_name
       FROM deliveries d
       JOIN orders o ON o.id = d.order_id
       WHERE d.id = $1
       FOR UPDATE OF d`,
      [deliveryId]
    );
    if (dRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return { ok: false, status: 404, code: "DELIVERY_NOT_FOUND", error: "Delivery not found." };
    }
    const d = dRes.rows[0];
    if (d.current_rider_id !== rider?.id) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 403,
        code: "DELIVERY_NOT_ASSIGNED_TO_RIDER",
        error: "You are not assigned to this delivery.",
      };
    }
    if (d.status !== "PICKED_UP" || d.verified_at) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 409,
        code: "INVALID_DELIVERY_STATE",
        error: "OTP reminder can only be sent while the order is picked up and awaiting confirmation.",
      };
    }

    // Simple 60-second cooldown per delivery using outbox_events
    const coolRes = await client.query(
      `SELECT created_at FROM outbox_events
       WHERE aggregate_type = 'delivery'
         AND aggregate_id = $1
         AND event_type = 'DELIVERY_OTP_REMINDER'
         AND created_at > NOW() - INTERVAL '60 seconds'
       LIMIT 1`,
      [d.id]
    );
    if (coolRes.rows.length > 0) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 429,
        code: "OTP_RESEND_COOLDOWN",
        error: "Please wait a moment before resending the OTP.",
      };
    }

    const code = deriveOrderVerificationCode(d.order_id);
    const codeHash = hashVerificationCode(code);
    const expiresAt = new Date(Date.now() + VERIFICATION_CODE_TTL_MS).toISOString();
    await client.query(
      `UPDATE deliveries
       SET verification_code_hash = COALESCE(verification_code_hash, $2),
           verification_expires_at = CASE
             WHEN verification_expires_at IS NULL OR verification_expires_at <= NOW()
             THEN $3::timestamptz
             ELSE verification_expires_at
           END,
           updated_at = NOW()
       WHERE id = $1`,
      [d.id, codeHash, expiresAt]
    );

    const bucket = Math.floor(Date.now() / 60_000);
    await enqueueOutboxEventTx(client, {
      eventType: "DELIVERY_OTP_REMINDER",
      aggregateType: "delivery",
      aggregateId: d.id,
      branchId: d.branch_id,
      customerId: d.customer_id ?? null,
      idempotencyKey: `delivery:${d.id}:otp_reminder:${bucket}`,
      payload: {
        orderId: d.order_id,
        deliveryId: d.id,
        branchName: d.branch_name || d.branch_id,
      },
    });

    await client.query("COMMIT");
    return {
      ok: true,
      message: "OTP reminder sent to the customer.",
    };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function listBranchCashHandovers(branchId, { status = null } = {}) {
  const pool = getPool();
  const safeStatus =
    status && ["submitted", "confirmed", "disputed"].includes(status) ? status : null;
  const params = [branchId];
  let statusFilter = "";
  if (safeStatus) {
    params.push(safeStatus);
    statusFilter = "AND h.status = $2";
  }

  const { rows } = await pool.query(
    `SELECT h.*,
            r.name AS rider_name,
            r.rider_code AS rider_code,
            r.phone AS rider_phone,
            b.short_name AS branch_name,
            u.email AS confirmed_by_email,
            COALESCE(
              (SELECT json_agg(ho.order_id ORDER BY ho.order_id ASC)
               FROM rider_cash_handover_orders ho
               WHERE ho.handover_id = h.id),
              '[]'::json
            ) AS order_ids
     FROM rider_cash_handovers h
     JOIN riders r ON r.id = h.rider_id
     LEFT JOIN branches b ON b.id = h.branch_id
     LEFT JOIN users u ON u.id = h.confirmed_by
     WHERE h.branch_id = $1
       ${statusFilter}
     ORDER BY
       CASE WHEN h.status = 'submitted' THEN 0 ELSE 1 END ASC,
       h.created_at DESC
     LIMIT 60`,
    params
  );

  return rows.map((r) => ({
    ...mapHandoverRow(r),
    riderName: r.rider_name,
    riderCode: r.rider_code ?? null,
    riderPhone: r.rider_phone ?? null,
    confirmedByEmail: r.confirmed_by_email ?? null,
    orderIds: Array.isArray(r.order_ids) ? r.order_ids : [],
  }));
}

export async function reviewBranchCashHandover({
  branchId,
  handoverId,
  actor,
  action,
  note = null,
}) {
  if (action !== "confirm" && action !== "dispute") {
    return {
      ok: false,
      status: 400,
      code: "INVALID_ACTION",
      error: "Action must be 'confirm' or 'dispute'.",
    };
  }
  const cleanNote = typeof note === "string" && note.trim() ? note.trim().slice(0, 500) : null;
  if (action === "dispute" && !cleanNote) {
    return {
      ok: false,
      status: 400,
      code: "REASON_REQUIRED",
      error: "Provide a brief reason when disputing a cash handover.",
    };
  }

  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const curRes = await client.query(
      `SELECT h.*, b.short_name AS branch_name
       FROM rider_cash_handovers h
       LEFT JOIN branches b ON b.id = h.branch_id
       WHERE h.id = $1 AND h.branch_id = $2
       FOR UPDATE OF h`,
      [handoverId, branchId]
    );
    if (curRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 404,
        code: "HANDOVER_NOT_FOUND",
        error: "Cash handover not found in this branch.",
      };
    }
    const cur = curRes.rows[0];
    if (cur.status !== "submitted") {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 409,
        code: "INVALID_HANDOVER_STATE",
        error: `This handover is already ${cur.status}.`,
      };
    }

    const nextStatus = action === "confirm" ? "confirmed" : "disputed";
    const mergedNote = cleanNote
      ? cur.note
        ? `${cur.note} | Branch: ${cleanNote}`
        : cleanNote
      : cur.note;

    const { rows } = await client.query(
      `UPDATE rider_cash_handovers
       SET status = $2,
           note = $3,
           confirmed_by = $4,
           confirmed_at = NOW(),
           updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [handoverId, nextStatus, mergedNote, actor?.id ?? null]
    );

    const branchName = cur.branch_name || branchId;
    await appendRiderNotificationTx(client, {
      riderId: cur.rider_id,
      category: "branch",
      title:
        nextStatus === "confirmed"
          ? "Cash handover accepted"
          : "Cash handover disputed",
      body:
        nextStatus === "confirmed"
          ? `₹${cur.total_amount_inr} (${cur.order_count} ${cur.order_count === 1 ? "delivery" : "deliveries"}) confirmed by ${branchName}.`
          : `₹${cur.total_amount_inr} was flagged by ${branchName}: ${cleanNote}`,
    });

    await client.query("COMMIT");
    return {
      ok: true,
      handover: {
        ...mapHandoverRow({ ...rows[0], branch_name: branchName }),
        confirmedByEmail: actor?.email ?? null,
      },
    };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function listBranchRiderIssues(branchId, { status = null } = {}) {
  const pool = getPool();
  const safeStatus = status && ["open", "resolved"].includes(status) ? status : null;
  const params = [branchId];
  let statusFilter = "";
  if (safeStatus) {
    params.push(safeStatus);
    statusFilter = "AND i.status = $2";
  }

  const { rows } = await pool.query(
    `SELECT i.*,
            r.name AS rider_name,
            r.rider_code AS rider_code,
            r.phone AS rider_phone,
            b.short_name AS branch_name
     FROM rider_issue_reports i
     JOIN riders r ON r.id = i.rider_id
     LEFT JOIN branches b ON b.id = i.branch_id
     WHERE (
       i.branch_id = $1
       OR (
         i.branch_id IS NULL
         AND EXISTS (
           SELECT 1 FROM rider_branch_memberships m
           WHERE m.rider_id = i.rider_id AND m.branch_id = $1
         )
       )
     )
       ${statusFilter}
     ORDER BY
       CASE WHEN i.status = 'open' THEN 0 ELSE 1 END ASC,
       i.created_at DESC
     LIMIT 60`,
    params
  );

  return rows.map((r) => ({
    ...mapIssueRow(r),
    riderName: r.rider_name,
    riderCode: r.rider_code ?? null,
    riderPhone: r.rider_phone ?? null,
    branchName: r.branch_name || r.branch_id || branchId,
  }));
}

export async function resolveBranchRiderIssue({
  branchId,
  issueId,
  actor,
  action = "resolve",
  resolutionNote = null,
}) {
  if (action !== "resolve" && action !== "reopen") {
    return {
      ok: false,
      status: 400,
      code: "INVALID_ACTION",
      error: "Action must be 'resolve' or 'reopen'.",
    };
  }
  const cleanNote =
    typeof resolutionNote === "string" && resolutionNote.trim()
      ? resolutionNote.trim().slice(0, 400)
      : null;

  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const curRes = await client.query(
      `SELECT i.*, b.short_name AS branch_name
       FROM rider_issue_reports i
       LEFT JOIN branches b ON b.id = i.branch_id
       WHERE i.id = $1
         AND (
           i.branch_id = $2
           OR (
             i.branch_id IS NULL
             AND EXISTS (
               SELECT 1 FROM rider_branch_memberships m
               WHERE m.rider_id = i.rider_id AND m.branch_id = $2
             )
           )
         )
       FOR UPDATE OF i`,
      [issueId, branchId]
    );
    if (curRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 404,
        code: "ISSUE_NOT_FOUND",
        error: "Issue report not found in this branch.",
      };
    }

    const cur = curRes.rows[0];
    const nextStatus = action === "resolve" ? "resolved" : "open";
    const { rows } = await client.query(
      `UPDATE rider_issue_reports
       SET status = $2,
           resolved_at = CASE WHEN $2 = 'resolved' THEN NOW() ELSE NULL END
       WHERE id = $1
       RETURNING *`,
      [issueId, nextStatus]
    );

    const branchName = cur.branch_name || branchId;
    await appendRiderNotificationTx(client, {
      riderId: cur.rider_id,
      category: "branch",
      title: nextStatus === "resolved" ? "Issue report resolved" : "Issue report reopened",
      body:
        nextStatus === "resolved"
          ? `${branchName} marked your ${cur.category} issue resolved.${cleanNote ? ` Note: ${cleanNote}` : ""}`
          : `${branchName} reopened your ${cur.category} issue for follow-up.${cleanNote ? ` Note: ${cleanNote}` : ""}`,
      orderId: cur.order_id ?? null,
    });

    await client.query("COMMIT");
    return {
      ok: true,
      issue: {
        ...mapIssueRow(rows[0]),
        branchName,
        resolvedByEmail: actor?.email ?? null,
      },
    };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}
