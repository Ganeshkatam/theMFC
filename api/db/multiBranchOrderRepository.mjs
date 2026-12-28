import crypto from "node:crypto";
import { getPool } from "./client.mjs";
import { INITIAL_KITCHEN_STATUS } from "../lib/kitchenWorkflow.mjs";
import { INITIAL_DELIVERY_STATUS } from "../lib/deliveryWorkflow.mjs";
import { deriveOverallOrderStatus, isV1ParticipatingBranch } from "../lib/v1BranchScope.mjs";
import { enqueueOutboxEventTx } from "./outboxRepository.mjs";
import { reverseOfferRedemptionForOrderTx } from "./offersRepository.mjs";
import { restoreStockForOrderTx } from "./branchInventoryRepository.mjs";
import { publicCache } from "../lib/cache.mjs";

function iso(v) {
  if (!v) return null;
  return v instanceof Date ? v.toISOString() : String(v);
}

function mapGroupRow(r, items = [], kitchenStatus = null) {
  return {
    id: r.id,
    orderId: r.order_id,
    branchId: r.branch_id,
    branchName: r.branch_name,
    branchPhone: r.branch_phone,
    fulfillment: r.fulfillment,
    status: r.status,
    kitchenStatus: kitchenStatus ?? r.kitchen_status ?? null,
    knownSubtotal: Number(r.known_subtotal ?? 0),
    hasUnlistedRates: Boolean(r.has_unlisted_rates),
    rejectionReason: r.rejection_reason ?? null,
    reviewedBy: r.reviewed_by ?? null,
    reviewedAt: iso(r.reviewed_at),
    readyAt: iso(r.ready_at),
    items,
    createdAt: iso(r.created_at),
    updatedAt: iso(r.updated_at),
  };
}

function mapStopRow(r, items = []) {
  return {
    id: r.id,
    deliveryId: r.delivery_id,
    orderId: r.order_id,
    branchGroupId: r.branch_group_id,
    branchId: r.branch_id,
    branchName: r.branch_name ?? null,
    branchPhone: r.branch_phone ?? null,
    branchAddress: r.branch_address ?? null,
    stopSequence: Number(r.stop_sequence),
    status: r.status,
    collectedAt: iso(r.collected_at),
    collectedByRiderId: r.collected_by_rider_id ?? null,
    items,
    createdAt: iso(r.created_at),
    updatedAt: iso(r.updated_at),
  };
}

/**
 * Inside `createOrder` transaction: allocate items into branch fulfilment groups.
 * Never permits non-participating V1 branches.
 */
export async function createOrderBranchGroupsTx(
  client,
  { orderId, fulfillment, insertedItems = [], branchMetaById = new Map() }
) {
  const byBranch = new Map();
  for (const item of insertedItems) {
    const bId = String(item.branchId || "").trim();
    if (!bId || !isV1ParticipatingBranch(bId)) {
      const err = new Error("Branch is excluded from MFC V1 ordering.");
      err.code = "BRANCH_EXCLUDED_V1";
      err.status = 409;
      throw err;
    }
    if (!byBranch.has(bId)) {
      byBranch.set(bId, []);
    }
    byBranch.get(bId).push(item);
  }

  const branchIds = [...byBranch.keys()];
  const isMultiBranch = branchIds.length > 1;
  if (isMultiBranch) {
    await client.query(
      "UPDATE orders SET is_multi_branch = TRUE WHERE id = $1",
      [orderId]
    );
  }

  const createdGroups = [];
  for (const branchId of branchIds) {
    const items = byBranch.get(branchId);
    const meta = branchMetaById.get(branchId) || {};
    let groupSubtotal = 0;
    let groupHasUnlisted = false;
    for (const it of items) {
      if (it.lineSubtotal !== null && it.lineSubtotal !== undefined) {
        groupSubtotal += Number(it.lineSubtotal);
      } else {
        groupHasUnlisted = true;
      }
    }

    const groupId = `obg_${crypto.randomBytes(8).toString("hex")}`;
    await client.query(
      `INSERT INTO order_branch_groups (
        id, order_id, branch_id, branch_name, branch_phone, fulfillment,
        status, known_subtotal, has_unlisted_rates
      ) VALUES ($1,$2,$3,$4,$5,$6,'SUBMITTED',$7,$8)`,
      [
        groupId,
        orderId,
        branchId,
        meta.shortName || meta.name || branchId,
        meta.primaryPhone || "",
        fulfillment,
        groupSubtotal,
        groupHasUnlisted,
      ]
    );

    for (const it of items) {
      await client.query(
        `INSERT INTO branch_group_items (
          branch_group_id, order_id, branch_id, order_item_id, quantity
        ) VALUES ($1,$2,$3,$4,$5)`,
        [groupId, orderId, branchId, it.orderItemId, it.quantity]
      );
    }

    createdGroups.push({ id: groupId, branchId, knownSubtotal: groupSubtotal, hasUnlistedRates: groupHasUnlisted });
  }

  return { isMultiBranch, groups: createdGroups };
}

/**
 * List branch-scoped fulfilment groups (branch staff ONLY see their own branch's items & subtotal).
 */
export async function listBranchOrderGroups(branchId, { status = null } = {}) {
  const pool = getPool();
  const params = status ? [branchId, status] : [branchId];
  const whereStatus = status ? "AND g.status = $2" : "";
  const { rows } = await pool.query(
    `SELECT g.*, kt.status AS kitchen_status
     FROM order_branch_groups g
     LEFT JOIN kitchen_tickets kt ON kt.branch_group_id = g.id
     WHERE g.branch_id = $1 ${whereStatus}
     ORDER BY g.created_at DESC
     LIMIT 200`,
    params
  );
  if (rows.length === 0) return [];
  const gIds = rows.map((r) => r.id);
  const itemsRes = await pool.query(
    `SELECT bgi.branch_group_id, oi.product_id, oi.name, oi.quantity, oi.unit,
            oi.rate_label, oi.line_subtotal, oi.variant_id, oi.pack_multiplier
     FROM branch_group_items bgi
     JOIN order_items oi ON oi.id = bgi.order_item_id
     WHERE bgi.branch_group_id = ANY($1)
     ORDER BY oi.id ASC`,
    [gIds]
  );
  const itemsByGroup = new Map();
  for (const r of itemsRes.rows) {
    const list = itemsByGroup.get(r.branch_group_id) || [];
    list.push({
      productId: r.product_id,
      name: r.name,
      quantity: Number(r.quantity),
      unit: r.unit,
      rateLabel: r.rate_label,
      lineSubtotal: r.line_subtotal !== null ? Number(r.line_subtotal) : null,
      ...(r.variant_id !== null && r.variant_id !== undefined ? { variantId: Number(r.variant_id) } : {}),
      ...(r.pack_multiplier !== null && r.pack_multiplier !== undefined ? { packMultiplier: Number(r.pack_multiplier) } : {}),
    });
    itemsByGroup.set(r.branch_group_id, list);
  }
  return rows.map((r) => mapGroupRow(r, itemsByGroup.get(r.id) || []));
}

/**
 * Create a kitchen ticket scoped to a specific branch group inside an open transaction.
 */
async function createBranchGroupTicketTx(client, { orderId, branchId, groupId, fulfillment, dineInSessionId = null, instructions = null, actor }) {
  const ticketId = `ktn_${crypto.randomBytes(8).toString("hex")}`;
  const ins = await client.query(
    `INSERT INTO kitchen_tickets (
      id, order_id, branch_id, branch_group_id, fulfillment, dine_in_session_id, status, priority
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,0)
    ON CONFLICT (order_id, branch_id) DO NOTHING
    RETURNING id`,
    [ticketId, orderId, branchId, groupId, fulfillment, dineInSessionId, INITIAL_KITCHEN_STATUS]
  );
  if (ins.rowCount === 0) {
    const ex = await client.query(
      "SELECT id FROM kitchen_tickets WHERE order_id = $1 AND branch_id = $2 LIMIT 1",
      [orderId, branchId]
    );
    return { ticketId: ex.rows[0]?.id ?? null, created: false };
  }

  const itemsRes = await client.query(
    `SELECT oi.id, oi.product_id, oi.name, oi.quantity, oi.unit
     FROM branch_group_items bgi
     JOIN order_items oi ON oi.id = bgi.order_item_id
     WHERE bgi.branch_group_id = $1
     ORDER BY oi.id ASC`,
    [groupId]
  );
  for (const item of itemsRes.rows) {
    await client.query(
      `INSERT INTO kitchen_ticket_items (
        ticket_id, order_item_id, product_id, name, quantity, unit, note
      ) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [
        ticketId,
        item.id,
        item.product_id,
        item.name,
        item.quantity,
        item.unit,
        instructions ? String(instructions).slice(0, 300) : null,
      ]
    );
  }

  await client.query(
    `INSERT INTO kitchen_ticket_events (
      id, ticket_id, branch_id, actor_id, actor_email, actor_role, from_status, to_status, note
    ) VALUES ($1,$2,$3,$4,$5,$6,NULL,$7,$8)`,
    [
      `kte_${crypto.randomBytes(8).toString("hex")}`,
      ticketId,
      branchId,
      actor?.id ?? null,
      String(actor?.email || "system"),
      String(actor?.role || "unknown"),
      INITIAL_KITCHEN_STATUS,
      `Ticket queued from branch group ${groupId}`,
    ]
  );

  return { ticketId, created: true };
}

/**
 * Ensure the single parent `deliveries` record and branch `delivery_stops` row exist.
 */
async function ensureDeliveryAndStopTx(client, { orderId, coordinatingBranchId, branchId, groupId, actor }) {
  let deliveryId = null;
  const exDel = await client.query(
    "SELECT id, branch_id, status FROM deliveries WHERE order_id = $1 FOR UPDATE",
    [orderId]
  );
  if (exDel.rows.length > 0) {
    deliveryId = exDel.rows[0].id;
  } else {
    deliveryId = `dlv_${crypto.randomBytes(8).toString("hex")}`;
    await client.query(
      `INSERT INTO deliveries (id, order_id, branch_id, status)
       VALUES ($1,$2,$3,$4)
       ON CONFLICT (order_id) DO NOTHING`,
      [deliveryId, orderId, coordinatingBranchId, INITIAL_DELIVERY_STATUS]
    );
    const recheck = await client.query("SELECT id FROM deliveries WHERE order_id = $1", [orderId]);
    deliveryId = recheck.rows[0].id;

    await client.query(
      `INSERT INTO delivery_events (
        id, delivery_id, order_id, branch_id, actor_type, actor_id, actor_email,
        action, from_status, to_status
      ) VALUES ($1,$2,$3,$4,'staff',$5,$6,'DELIVERY_CREATED',NULL,$7)`,
      [
        `dev_${crypto.randomBytes(8).toString("hex")}`,
        deliveryId,
        orderId,
        coordinatingBranchId,
        actor?.id ?? null,
        String(actor?.email || "system"),
        INITIAL_DELIVERY_STATUS,
      ]
    );
  }

  const exStop = await client.query(
    "SELECT id FROM delivery_stops WHERE delivery_id = $1 AND branch_id = $2 LIMIT 1",
    [deliveryId, branchId]
  );
  if (exStop.rows.length > 0) {
    return { deliveryId, stopId: exStop.rows[0].id, created: false };
  }

  const seqRes = await client.query(
    "SELECT COALESCE(MAX(stop_sequence), 0)::int AS max_seq FROM delivery_stops WHERE delivery_id = $1",
    [deliveryId]
  );
  const stopSeq = Number(seqRes.rows[0].max_seq) + 1;
  const stopId = `dst_${crypto.randomBytes(8).toString("hex")}`;
  await client.query(
    `INSERT INTO delivery_stops (
      id, delivery_id, order_id, branch_group_id, branch_id, stop_sequence, status
    ) VALUES ($1,$2,$3,$4,$5,$6,'PENDING')`,
    [stopId, deliveryId, orderId, groupId, branchId, stopSeq]
  );

  return { deliveryId, stopId, stopSequence: stopSeq, created: true };
}

/**
 * Accept a single branch fulfilment group (atomically creates its kitchen ticket
 * and ensures parent delivery + branch stop exist for delivery orders).
 */
export async function acceptOrderBranchGroup({ branchId, groupId, actor }) {
  if (!isV1ParticipatingBranch(branchId)) {
    return {
      ok: false,
      status: 403,
      code: "BRANCH_EXCLUDED_V1",
      error: "This branch is excluded from MFC V1 operations.",
    };
  }
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const grpLookup = await client.query(
      "SELECT id, order_id, branch_id FROM order_branch_groups WHERE id = $1 LIMIT 1",
      [groupId]
    );
    if (grpLookup.rows.length === 0) {
      await client.query("ROLLBACK");
      return { ok: false, status: 404, code: "GROUP_NOT_FOUND", error: "Branch fulfilment group not found." };
    }
    const orderId = grpLookup.rows[0].order_id;

    // Lock parent order first to serialize accept vs whole-order rejection
    const ordRes = await client.query(
      `SELECT id, branch_id, branch_name, customer_id, fulfillment, dine_in_session_id,
              instructions, status
       FROM orders WHERE id = $1 FOR UPDATE`,
      [orderId]
    );
    const ord = ordRes.rows[0];
    if (!ord) {
      await client.query("ROLLBACK");
      return { ok: false, status: 404, code: "ORDER_NOT_FOUND", error: "Order not found." };
    }
    if (ord.status === "REJECTED") {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 409,
        code: "ORDER_CANCELLED",
        error: "Parent order has already been rejected and cancelled.",
      };
    }

    const grpRes = await client.query(
      "SELECT * FROM order_branch_groups WHERE id = $1 FOR UPDATE",
      [groupId]
    );
    const grp = grpRes.rows[0];
    if (grp.branch_id !== branchId) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 403,
        code: "CROSS_BRANCH_ACCESS_DENIED",
        error: "You may only manage fulfilment groups for your own branch.",
      };
    }
    if (grp.status !== "SUBMITTED") {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 409,
        code: "GROUP_STATE_CONFLICT",
        error: `Cannot accept branch group in status '${grp.status}'.`,
      };
    }

    await client.query(
      `UPDATE order_branch_groups
       SET status = 'ACCEPTED', reviewed_by = $2, reviewed_at = NOW(), updated_at = NOW()
       WHERE id = $1`,
      [groupId, actor?.id ?? null]
    );

    const ticket = await createBranchGroupTicketTx(client, {
      orderId: ord.id,
      branchId: grp.branch_id,
      groupId: grp.id,
      fulfillment: ord.fulfillment,
      dineInSessionId: ord.dine_in_session_id,
      instructions: ord.instructions,
      actor,
    });

    let delivery = null;
    if (ord.fulfillment === "delivery") {
      delivery = await ensureDeliveryAndStopTx(client, {
        orderId: ord.id,
        coordinatingBranchId: ord.branch_id,
        branchId: grp.branch_id,
        groupId: grp.id,
        actor,
      });
    } else if (ord.fulfillment === "pickup") {
      await client.query(
        `INSERT INTO pickup_handovers (id, order_id, branch_id, status)
         VALUES ($1,$2,$3,'PENDING')
         ON CONFLICT (order_id) DO NOTHING`,
        [`pkp_${crypto.randomBytes(8).toString("hex")}`, ord.id, ord.branch_id]
      );
    }

    if (ord.status === "SUBMITTED") {
      await client.query(
        `UPDATE orders
         SET status = 'ACCEPTED',
             customer_message = 'Your order has been accepted and is being prepared.',
             reviewed_by = $2,
             reviewed_at = NOW(),
             updated_at = NOW()
         WHERE id = $1 AND status = 'SUBMITTED'`,
        [ord.id, actor?.id ?? null]
      );
      await client.query(
        `INSERT INTO order_status_events (order_id, from_status, status, message, actor_id, actor_email)
         VALUES ($1, 'SUBMITTED', 'ACCEPTED', $2, $3, $4)`,
        [ord.id, "Your order has been accepted and is being prepared.", actor?.id ?? null, String(actor?.email || "system")]
      );
      await client.query(
        `INSERT INTO order_lifecycle_audit_logs (
          id, order_id, branch_id, actor_id, actor_email, actor_role, action, from_status, to_status, reason
        ) VALUES ($1,$2,$3,$4,$5,$6,'ORDER_ACCEPTED','SUBMITTED','ACCEPTED',$7)`,
        [
          `ola_${crypto.randomBytes(8).toString("hex")}`,
          ord.id,
          grp.branch_id,
          actor?.id ?? null,
          String(actor?.email || "system"),
          String(actor?.role || "unknown"),
          `Accepted by branch ${grp.branch_id}`,
        ]
      );
      await enqueueOutboxEventTx(client, {
        eventType: "ORDER_ACCEPTED",
        aggregateType: "order",
        aggregateId: ord.id,
        branchId: ord.branch_id,
        customerId: ord.customer_id ?? null,
        idempotencyKey: `order:${ord.id}:accepted`,
        payload: {
          orderId: ord.id,
          branchName: ord.branch_name,
        },
      });
    }

    const updatedGrp = (
      await client.query("SELECT * FROM order_branch_groups WHERE id = $1", [groupId])
    ).rows[0];
    await client.query("COMMIT");
    return {
      ok: true,
      orderId: ord.id,
      group: mapGroupRow(updatedGrp, [], INITIAL_KITCHEN_STATUS),
      kitchenTicketId: ticket.ticketId,
      deliveryId: delivery?.deliveryId ?? null,
      stopId: delivery?.stopId ?? null,
    };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Decision 2 — Atomic Whole-Order Rejection inside caller's open transaction.
 * Locks parent order, rejects initiating group (if specified), transitions parent
 * to REJECTED, cancels every other active branch group, kitchen ticket, delivery
 * stop, delivery, and active rider assignment, appends immutable audit events,
 * and enqueues ORDER_REJECTED customer notification.
 */
export async function rejectWholeOrderTx(
  client,
  { orderId, initiatingBranchId, initiatingGroupId = null, actor, reason }
) {
  const cleanReason = typeof reason === "string" ? reason.trim().slice(0, 500) : "";
  if (cleanReason.length < 3) {
    return {
      ok: false,
      status: 400,
      code: "REJECTION_REASON_REQUIRED",
      error: "A rejection reason of at least 3 characters is required.",
    };
  }

  const ordRes = await client.query(
    "SELECT id, branch_id, branch_name, customer_id, status FROM orders WHERE id = $1 FOR UPDATE",
    [orderId]
  );
  if (ordRes.rows.length === 0) {
    return { ok: false, status: 404, code: "ORDER_NOT_FOUND", error: "Order not found." };
  }
  const ord = ordRes.rows[0];
  if (ord.status === "REJECTED") {
    return {
      ok: false,
      status: 409,
      code: "ORDER_ALREADY_REJECTED",
      error: "Order has already been rejected and cancelled.",
    };
  }

  if (initiatingGroupId) {
    await client.query(
      `UPDATE order_branch_groups
       SET status = 'REJECTED', rejection_reason = $2, reviewed_by = $3, reviewed_at = NOW(), updated_at = NOW()
       WHERE id = $1 AND status NOT IN ('REJECTED', 'CANCELLED')`,
      [initiatingGroupId, cleanReason, actor?.id ?? null]
    );
    await client.query(
      `UPDATE order_branch_groups
       SET status = 'CANCELLED', rejection_reason = $2, reviewed_by = $3, reviewed_at = NOW(), updated_at = NOW()
       WHERE order_id = $1 AND id <> $4 AND status NOT IN ('REJECTED', 'CANCELLED')`,
      [orderId, `Cancelled due to rejection by ${initiatingBranchId}: ${cleanReason}`, actor?.id ?? null, initiatingGroupId]
    );
  } else {
    await client.query(
      `UPDATE order_branch_groups
       SET status = CASE WHEN branch_id = $2 THEN 'REJECTED' ELSE 'CANCELLED' END,
           rejection_reason = $3,
           reviewed_by = $4,
           reviewed_at = NOW(),
           updated_at = NOW()
       WHERE order_id = $1 AND status NOT IN ('REJECTED', 'CANCELLED')`,
      [orderId, initiatingBranchId || ord.branch_id, cleanReason, actor?.id ?? null]
    );
  }

  const prevStatus = ord.status;
  const customerMsg = `Your order was rejected: ${cleanReason}`;
  await client.query(
    `UPDATE orders
     SET status = 'REJECTED',
         rejection_reason = $2,
         customer_message = $3,
         reviewed_by = $4,
         reviewed_at = NOW(),
         updated_at = NOW()
     WHERE id = $1`,
    [orderId, cleanReason, customerMsg, actor?.id ?? null]
  );

  await client.query(
    `INSERT INTO order_status_events (order_id, from_status, status, message, reason, actor_id, actor_email)
     VALUES ($1,$2,'REJECTED',$3,$4,$5,$6)`,
    [orderId, prevStatus, customerMsg, cleanReason, actor?.id ?? null, String(actor?.email || "system")]
  );
  await client.query(
    `INSERT INTO order_lifecycle_audit_logs (
      id, order_id, branch_id, actor_id, actor_email, actor_role, action, from_status, to_status, reason
    ) VALUES ($1,$2,$3,$4,$5,$6,'ORDER_REJECTED',$7,'REJECTED',$8)`,
    [
      `ola_${crypto.randomBytes(8).toString("hex")}`,
      orderId,
      initiatingBranchId || ord.branch_id,
      actor?.id ?? null,
      String(actor?.email || "system"),
      String(actor?.role || "unknown"),
      prevStatus,
      cleanReason,
    ]
  );

  // Cancel all active kitchen tickets & log immutable events
  const ticketsRes = await client.query(
    `SELECT id, branch_id, status FROM kitchen_tickets WHERE order_id = $1 AND status <> 'CANCELLED' FOR UPDATE`,
    [orderId]
  );
  for (const kt of ticketsRes.rows) {
    await client.query(
      "UPDATE kitchen_tickets SET status = 'CANCELLED', updated_at = NOW() WHERE id = $1",
      [kt.id]
    );
    await client.query(
      `INSERT INTO kitchen_ticket_events (
        id, ticket_id, branch_id, actor_id, actor_email, actor_role, from_status, to_status, note
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,'CANCELLED',$8)`,
      [
        `kte_${crypto.randomBytes(8).toString("hex")}`,
        kt.id,
        kt.branch_id,
        actor?.id ?? null,
        String(actor?.email || "system"),
        String(actor?.role || "unknown"),
        kt.status,
        `Cancelled due to whole-order rejection: ${cleanReason}`,
      ]
    );
  }

  // Cancel all pending/ready/uncollected delivery stops & delivery & active rider assignment
  const delRes = await client.query(
    "SELECT id, branch_id, status, current_rider_id FROM deliveries WHERE order_id = $1 FOR UPDATE",
    [orderId]
  );
  if (delRes.rows.length > 0) {
    const del = delRes.rows[0];
    await client.query(
      `UPDATE delivery_stops
       SET status = 'CANCELLED', updated_at = NOW()
       WHERE delivery_id = $1 AND status <> 'CANCELLED'`,
      [del.id]
    );
    if (del.status !== "DELIVERED" && del.status !== "CANCELLED") {
      await client.query(
        "UPDATE deliveries SET status = 'CANCELLED', updated_at = NOW() WHERE id = $1",
        [del.id]
      );
      await client.query(
        `UPDATE delivery_assignments
         SET status = 'CANCELLED', reason = $2, ended_at = NOW()
         WHERE delivery_id = $1 AND status = 'ACTIVE'`,
        [del.id, cleanReason]
      );
      await client.query(
        `INSERT INTO delivery_events (
          id, delivery_id, order_id, branch_id, actor_type, actor_id, actor_email,
          action, from_status, to_status, rider_id, reason
        ) VALUES ($1,$2,$3,$4,'staff',$5,$6,'DELIVERY_CANCELLED',$7,'CANCELLED',$8,$9)`,
        [
          `dev_${crypto.randomBytes(8).toString("hex")}`,
          del.id,
          orderId,
          del.branch_id,
          actor?.id ?? null,
          String(actor?.email || "system"),
          del.status,
          del.current_rider_id ?? null,
          cleanReason,
        ]
      );
    }
  }

  await reverseOfferRedemptionForOrderTx(client, {
    orderId,
    reason: cleanReason,
  });

  const restoredStock = await restoreStockForOrderTx(client, {
    orderId,
    actor,
    reason: cleanReason,
  });

  await enqueueOutboxEventTx(client, {
    eventType: "ORDER_REJECTED",
    aggregateType: "order",
    aggregateId: orderId,
    branchId: ord.branch_id,
    customerId: ord.customer_id ?? null,
    idempotencyKey: `order:${orderId}:rejected`,
    payload: {
      orderId,
      branchName: ord.branch_name,
      reason: cleanReason,
    },
  });

  return {
    ok: true,
    orderId,
    from: prevStatus,
    to: "REJECTED",
    reason: cleanReason,
    cancelledTickets: ticketsRes.rows.length,
    restoredStockTouched: restoredStock.touched,
  };
}

export async function rejectOrderBranchGroup({ branchId, groupId, actor, reason }) {
  if (!isV1ParticipatingBranch(branchId)) {
    return {
      ok: false,
      status: 403,
      code: "BRANCH_EXCLUDED_V1",
      error: "This branch is excluded from MFC V1 operations.",
    };
  }
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const grpRes = await client.query(
      "SELECT id, order_id, branch_id, status FROM order_branch_groups WHERE id = $1 LIMIT 1",
      [groupId]
    );
    if (grpRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return { ok: false, status: 404, code: "GROUP_NOT_FOUND", error: "Branch fulfilment group not found." };
    }
    const grp = grpRes.rows[0];
    if (grp.branch_id !== branchId) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 403,
        code: "CROSS_BRANCH_ACCESS_DENIED",
        error: "You may only reject fulfilment groups for your own branch.",
      };
    }

    const res = await rejectWholeOrderTx(client, {
      orderId: grp.order_id,
      initiatingBranchId: branchId,
      initiatingGroupId: groupId,
      actor,
      reason,
    });
    if (!res.ok) {
      await client.query("ROLLBACK");
      return res;
    }

    await client.query("COMMIT");
    if (Array.isArray(res.restoredStockTouched) && res.restoredStockTouched.length > 0) {
      try {
        await Promise.all(
          res.restoredStockTouched.map((t) =>
            publicCache.invalidateBranchOverride(t.branchId, t.productId)
          )
        );
      } catch (cacheErr) {
        console.warn(
          "[inventory] Cache invalidation failed after branch group rejection restore:",
          cacheErr instanceof Error ? cacheErr.message : cacheErr
        );
      }
    }
    return res;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Sync branch group & delivery stop when a kitchen ticket reaches READY.
 */
export async function syncKitchenTicketReadyTx(client, { ticketId, branchId }) {
  const ktRes = await client.query(
    "SELECT branch_group_id, order_id FROM kitchen_tickets WHERE id = $1 LIMIT 1",
    [ticketId]
  );
  const groupId = ktRes.rows[0]?.branch_group_id;
  if (!groupId) return;

  await client.query(
    `UPDATE order_branch_groups
     SET status = 'READY', ready_at = NOW(), updated_at = NOW()
     WHERE id = $1 AND branch_id = $2 AND status IN ('SUBMITTED', 'ACCEPTED')`,
    [groupId, branchId]
  );
  await client.query(
    `UPDATE delivery_stops
     SET status = 'READY_FOR_PICKUP', updated_at = NOW()
     WHERE branch_group_id = $1 AND branch_id = $2 AND status = 'PENDING'`,
    [groupId, branchId]
  );
}

/**
 * Rider collects package at a single branch stop on their assigned parent delivery.
 */
export async function collectDeliveryStop({ rider, deliveryId, stopId }) {
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Canonical parent-order-first lock order: orders -> deliveries -> delivery_stops
    const delLookup = await client.query(
      "SELECT id, order_id FROM deliveries WHERE id = $1 LIMIT 1",
      [deliveryId]
    );
    if (delLookup.rows.length === 0) {
      await client.query("ROLLBACK");
      return { ok: false, status: 404, code: "DELIVERY_NOT_FOUND", error: "Delivery not found." };
    }
    const ordCheck = await client.query(
      "SELECT status FROM orders WHERE id = $1 FOR SHARE",
      [delLookup.rows[0].order_id]
    );
    if (ordCheck.rows[0]?.status === "REJECTED") {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 409,
        code: "ORDER_CANCELLED",
        error: "Parent order has been rejected and cancelled.",
      };
    }

    const delRes = await client.query(
      "SELECT id, order_id, branch_id, status, current_rider_id FROM deliveries WHERE id = $1 FOR UPDATE",
      [deliveryId]
    );
    if (delRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return { ok: false, status: 404, code: "DELIVERY_NOT_FOUND", error: "Delivery not found." };
    }
    const delivery = delRes.rows[0];
    if (delivery.status === "CANCELLED") {
      await client.query("ROLLBACK");
      return { ok: false, status: 409, code: "DELIVERY_CANCELLED", error: "Delivery has been cancelled." };
    }
    if (delivery.current_rider_id !== rider.id) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 403,
        code: "CROSS_RIDER_ACCESS_DENIED",
        error: "You are not assigned to this delivery.",
      };
    }

    const stopRes = await client.query(
      "SELECT * FROM delivery_stops WHERE id = $1 AND delivery_id = $2 FOR UPDATE",
      [stopId, deliveryId]
    );
    if (stopRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return { ok: false, status: 404, code: "STOP_NOT_FOUND", error: "Delivery stop not found." };
    }
    const stop = stopRes.rows[0];
    if (stop.status === "COLLECTED") {
      await client.query("ROLLBACK");
      return { ok: false, status: 409, code: "STOP_ALREADY_COLLECTED", error: "Package already collected from this branch." };
    }
    if (stop.status !== "READY_FOR_PICKUP") {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 409,
        code: "STOP_NOT_READY",
        error: `Branch stop is in status '${stop.status}' and not ready for pickup yet.`,
      };
    }

    const upd = await client.query(
      `UPDATE delivery_stops
       SET status = 'COLLECTED', collected_at = NOW(), collected_by_rider_id = $2, updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [stopId, rider.id]
    );

    await client.query(
      `INSERT INTO delivery_events (
        id, delivery_id, order_id, branch_id, actor_type, actor_id, actor_email,
        action, from_status, to_status, rider_id, stop_id, stop_branch_id
      ) VALUES ($1,$2,$3,$4,'rider',$5,$6,'STOP_COLLECTED',$7,$7,$5,$8,$9)`,
      [
        `dev_${crypto.randomBytes(8).toString("hex")}`,
        delivery.id,
        delivery.order_id,
        delivery.branch_id,
        rider.id,
        rider.email,
        delivery.status,
        stopId,
        stop.branch_id,
      ]
    );

    await client.query("COMMIT");
    return { ok: true, stop: mapStopRow(upd.rows[0]) };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Load branch groups + ordered delivery stops for customer tracking & orchestration reads.
 */
export async function getOrderOrchestration(orderId) {
  const pool = getPool();
  const [ordRes, grpRes, delRes] = await Promise.all([
    pool.query("SELECT id, status, is_multi_branch, completed_at, rejection_reason FROM orders WHERE id = $1 LIMIT 1", [orderId]),
    pool.query(
      `SELECT g.*, kt.status AS kitchen_status
       FROM order_branch_groups g
       LEFT JOIN kitchen_tickets kt ON kt.branch_group_id = g.id
       WHERE g.order_id = $1
       ORDER BY g.created_at ASC, g.branch_id ASC`,
      [orderId]
    ),
    pool.query("SELECT id, status FROM deliveries WHERE order_id = $1 LIMIT 1", [orderId]),
  ]);
  const ord = ordRes.rows[0];
  if (!ord) return null;

  const gIds = grpRes.rows.map((r) => r.id);
  const itemsByGroup = new Map();
  if (gIds.length > 0) {
    const itRes = await pool.query(
      `SELECT bgi.branch_group_id, oi.product_id, oi.name, oi.quantity, oi.unit
       FROM branch_group_items bgi
       JOIN order_items oi ON oi.id = bgi.order_item_id
       WHERE bgi.branch_group_id = ANY($1)
       ORDER BY oi.id ASC`,
      [gIds]
    );
    for (const r of itRes.rows) {
      const list = itemsByGroup.get(r.branch_group_id) || [];
      list.push({ productId: r.product_id, name: r.name, quantity: Number(r.quantity), unit: r.unit });
      itemsByGroup.set(r.branch_group_id, list);
    }
  }

  let stops = [];
  const del = delRes.rows[0] || null;
  if (del) {
    const sRes = await pool.query(
      `SELECT ds.*, b.short_name AS branch_name, b.primary_phone AS branch_phone, b.address AS branch_address
       FROM delivery_stops ds
       JOIN branches b ON b.id = ds.branch_id
       WHERE ds.delivery_id = $1
       ORDER BY ds.stop_sequence ASC`,
      [del.id]
    );
    stops = sRes.rows.map((r) => mapStopRow(r, itemsByGroup.get(r.branch_group_id) || []));
  }

  const branchGroups = grpRes.rows.map((r) => mapGroupRow(r, itemsByGroup.get(r.id) || []));
  return {
    isMultiBranch: Boolean(ord.is_multi_branch),
    overallStatus: deriveOverallOrderStatus({ order: ord, groups: branchGroups, delivery: del }),
    completedAt: iso(ord.completed_at),
    rejectionReason: ord.rejection_reason ?? null,
    branchGroups,
    stops,
  };
}

/**
 * Load ordered delivery stops map keyed by deliveryId for Rider delivery list responses.
 */
export async function loadStopsByDeliveryIds(pool, deliveryIds = []) {
  if (!deliveryIds || deliveryIds.length === 0) return new Map();
  const sRes = await pool.query(
    `SELECT ds.*, b.short_name AS branch_name, b.primary_phone AS branch_phone, b.address AS branch_address
     FROM delivery_stops ds
     JOIN branches b ON b.id = ds.branch_id
     WHERE ds.delivery_id = ANY($1)
     ORDER BY ds.delivery_id ASC, ds.stop_sequence ASC`,
    [deliveryIds]
  );
  const gIds = [...new Set(sRes.rows.map((r) => r.branch_group_id))];
  const itemsByGroup = new Map();
  if (gIds.length > 0) {
    const itRes = await pool.query(
      `SELECT bgi.branch_group_id, oi.product_id, oi.name, oi.quantity, oi.unit
       FROM branch_group_items bgi
       JOIN order_items oi ON oi.id = bgi.order_item_id
       WHERE bgi.branch_group_id = ANY($1)
       ORDER BY oi.id ASC`,
      [gIds]
    );
    for (const r of itRes.rows) {
      const list = itemsByGroup.get(r.branch_group_id) || [];
      list.push({ productId: r.product_id, name: r.name, quantity: Number(r.quantity), unit: r.unit });
      itemsByGroup.set(r.branch_group_id, list);
    }
  }
  const byDel = new Map();
  for (const r of sRes.rows) {
    const list = byDel.get(r.delivery_id) || [];
    list.push(mapStopRow(r, itemsByGroup.get(r.branch_group_id) || []));
    byDel.set(r.delivery_id, list);
  }
  return byDel;
}
