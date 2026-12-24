import crypto from "node:crypto";
import { getPool } from "./client.mjs";
import { getOrderById } from "./repository.mjs";
import { evaluateOrderTransition } from "../lib/orderLifecycle.mjs";
import { createKitchenTicketForAcceptedOrderTx } from "./kitchenDineInRepository.mjs";
import { initializeFulfillmentRecordTx } from "./pickupDeliveryRepository.mjs";
import { enqueueOutboxEventTx } from "./outboxRepository.mjs";

function mapLifecycleAuditRow(r) {
  return {
    id: r.id,
    orderId: r.order_id,
    branchId: r.branch_id,
    actorId: r.actor_id,
    actorEmail: r.actor_email,
    actorRole: r.actor_role,
    action: r.action,
    fromStatus: r.from_status,
    toStatus: r.to_status,
    reason: r.reason,
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at,
  };
}

/**
 * Centralized transactional order transition service (Batch 4).
 *
 * Guarantees:
 * - Row-level lock (`SELECT ... FOR UPDATE`) serializes concurrent accept/reject attempts.
 * - Optional `expectedCurrentStatus` validation prevents stale-state overwrites.
 * - Branch scope check ensures an order can only be transitioned within its owning branch.
 * - Conditional UPDATE (`WHERE id = $1 AND status = $2`) double-guards concurrency.
 * - Atomic append to `order_status_events` and immutable `order_lifecycle_audit_logs`.
 * - Deterministic error codes for HTTP handlers.
 */
export async function transitionOrderStatus({
  orderId,
  branchId = null,
  nextStatus,
  expectedCurrentStatus = undefined,
  actor,
  reason = null,
}) {
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const curRes = await client.query(
      `SELECT id, branch_id, branch_name, customer_id, status, rejection_reason,
              fulfillment, dine_in_session_id, instructions
       FROM orders
       WHERE id = $1
       FOR UPDATE`,
      [orderId]
    );
    if (curRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return { ok: false, status: 404, code: "ORDER_NOT_FOUND", error: "Order not found." };
    }

    const row = curRes.rows[0];
    if (branchId && row.branch_id !== branchId) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 404,
        code: "ORDER_NOT_FOUND_IN_BRANCH",
        error: "Order not found in this branch.",
      };
    }

    const check = evaluateOrderTransition({
      currentStatus: row.status,
      nextStatus,
      expectedCurrentStatus,
      reason,
    });
    if (!check.allowed) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: check.status,
        code: check.code,
        error: check.error,
        ...(check.from ? { from: check.from } : {}),
        ...(check.to ? { to: check.to } : {}),
      };
    }

    const updateRes = await client.query(
      `UPDATE orders
       SET status = $3,
           customer_message = $4,
           rejection_reason = CASE WHEN $3 = 'REJECTED' THEN $5 ELSE rejection_reason END,
           reviewed_by = $6,
           reviewed_at = NOW(),
           updated_at = NOW()
       WHERE id = $1 AND status = $2
       RETURNING id`,
      [
        orderId,
        check.from,
        check.to,
        check.customerMessage,
        check.reason,
        actor?.id ?? null,
      ]
    );

    if (updateRes.rowCount !== 1) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 409,
        code: "ORDER_STATE_CONFLICT",
        error: "Order was concurrently modified by another request.",
      };
    }

    await client.query(
      `INSERT INTO order_status_events (
        order_id, status, from_status, message, actor_id, actor_role, actor_email, reason
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        orderId,
        check.to,
        check.from,
        check.customerMessage,
        actor?.id ?? null,
        String(actor?.role || "unknown"),
        String(actor?.email || "system"),
        check.reason,
      ]
    );

    const auditId = `olau_${crypto.randomBytes(8).toString("hex")}`;
    const action = check.to === "ACCEPTED" ? "ORDER_ACCEPTED" : "ORDER_REJECTED";
    await client.query(
      `INSERT INTO order_lifecycle_audit_logs (
        id, order_id, branch_id, actor_id, actor_email, actor_role,
        action, from_status, to_status, reason
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        auditId,
        orderId,
        row.branch_id,
        actor?.id ?? null,
        String(actor?.email || "system"),
        String(actor?.role || "unknown"),
        action,
        check.from,
        check.to,
        check.reason,
      ]
    );

    // B5.4 & B6: Generate kitchen ticket and pickup/delivery tracking record atomically on ACCEPTED
    let kitchenTicketId = null;
    let deliveryId = null;
    let pickupHandoverId = null;
    if (check.to === "ACCEPTED") {
      const ticketRes = await createKitchenTicketForAcceptedOrderTx(client, {
        orderId,
        branchId: row.branch_id,
        fulfillment: row.fulfillment,
        dineInSessionId: row.dine_in_session_id ?? null,
        actor,
        instructions: row.instructions ?? null,
      });
      kitchenTicketId = ticketRes.ticketId;

      const fulRes = await initializeFulfillmentRecordTx(client, {
        orderId,
        branchId: row.branch_id,
        fulfillment: row.fulfillment,
        actor,
      });
      deliveryId = fulRes.deliveryId ?? null;
      pickupHandoverId = fulRes.pickupHandoverId ?? null;
    }

    // B7.3: Atomic outbox event inside acceptance/rejection transaction
    await enqueueOutboxEventTx(client, {
      eventType: check.to === "ACCEPTED" ? "ORDER_ACCEPTED" : "ORDER_REJECTED",
      aggregateType: "order",
      aggregateId: orderId,
      branchId: row.branch_id,
      customerId: row.customer_id ?? null,
      idempotencyKey: `order:${orderId}:${check.to.toLowerCase()}`,
      payload: {
        orderId,
        branchName: row.branch_name,
        fulfillment: row.fulfillment,
        fromStatus: check.from,
        toStatus: check.to,
        reason: check.reason,
      },
    });

    await client.query("COMMIT");

    const updatedOrder = await getOrderById(orderId);
    return {
      ok: true,
      order: updatedOrder,
      transition: {
        from: check.from,
        to: check.to,
        reason: check.reason,
        auditId,
        ...(kitchenTicketId ? { kitchenTicketId } : {}),
        ...(deliveryId ? { deliveryId } : {}),
        ...(pickupHandoverId ? { pickupHandoverId } : {}),
      },
    };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function listOrderLifecycleAuditLogs(branchId, orderId = null, limit = 100) {
  const safeLimit = Math.max(1, Math.min(200, Number(limit) || 100));
  const pool = getPool();
  const { rows } = orderId
    ? await pool.query(
        `SELECT * FROM order_lifecycle_audit_logs
         WHERE branch_id = $1 AND order_id = $2
         ORDER BY created_at DESC
         LIMIT $3`,
        [branchId, orderId, safeLimit]
      )
    : await pool.query(
        `SELECT * FROM order_lifecycle_audit_logs
         WHERE branch_id = $1
         ORDER BY created_at DESC
         LIMIT $2`,
        [branchId, safeLimit]
      );
  return rows.map(mapLifecycleAuditRow);
}

export async function listCustomerOrders(customerId, limit = 50) {
  const safeLimit = Math.max(1, Math.min(100, Number(limit) || 50));
  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT * FROM orders
     WHERE customer_id = $1
     ORDER BY created_at DESC
     LIMIT $2`,
    [customerId, safeLimit]
  );
  if (rows.length === 0) return [];
  const ids = rows.map((o) => o.id);
  const [itemsRes, eventsRes] = await Promise.all([
    pool.query("SELECT * FROM order_items WHERE order_id = ANY($1) ORDER BY id ASC", [ids]),
    pool.query("SELECT * FROM order_status_events WHERE order_id = ANY($1) ORDER BY id ASC", [ids]),
  ]);

  return rows.map((o) => ({
    id: o.id,
    branchId: o.branch_id,
    branchName: o.branch_name,
    branchPhone: o.branch_phone,
    fulfillment: o.fulfillment,
    paymentMethod: o.payment_method || (o.fulfillment === "delivery" ? "cod" : "pay_at_counter"),
    paymentStatus: o.payment_status || "unpaid",
    customerName: o.customer_name,
    customerPhone: o.customer_phone,
    ...(o.delivery_address ? { deliveryAddress: o.delivery_address } : {}),
    ...(o.instructions ? { instructions: o.instructions } : {}),
    ...(o.rejection_reason ? { rejectionReason: o.rejection_reason } : {}),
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
