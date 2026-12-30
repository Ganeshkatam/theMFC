import crypto from "node:crypto";
import { getPool } from "./client.mjs";
import { getOrderById } from "./repository.mjs";
import {
  evaluateOrderTransition,
  evaluatePaymentCollection,
} from "../lib/orderLifecycle.mjs";
import { createKitchenTicketForAcceptedOrderTx } from "./kitchenDineInRepository.mjs";
import { initializeFulfillmentRecordTx } from "./pickupDeliveryRepository.mjs";
import { enqueueOutboxEventTx } from "./outboxRepository.mjs";
import { rejectWholeOrderTx } from "./multiBranchOrderRepository.mjs";
import { publicCache } from "../lib/cache.mjs";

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

    // Decision 2: Whole-order rejection cascades to all branch groups, tickets, stops & delivery
    if (check.to === "REJECTED") {
      const rejRes = await rejectWholeOrderTx(client, {
        orderId,
        initiatingBranchId: branchId || row.branch_id,
        actor,
        reason: check.reason,
      });
      if (!rejRes.ok) {
        await client.query("ROLLBACK");
        return rejRes;
      }
      await client.query("COMMIT");
      if (Array.isArray(rejRes.restoredStockTouched) && rejRes.restoredStockTouched.length > 0) {
        try {
          await Promise.all(
            rejRes.restoredStockTouched.map((t) =>
              publicCache.invalidateBranchOverride(t.branchId, t.productId)
            )
          );
        } catch (cacheErr) {
          console.warn(
            "[inventory] Cache invalidation failed after order rejection restore:",
            cacheErr instanceof Error ? cacheErr.message : cacheErr
          );
        }
      }
      const updatedOrder = await getOrderById(orderId);
      return {
        ok: true,
        order: updatedOrder,
        transition: {
          from: check.from,
          to: check.to,
          reason: check.reason,
          cancelledTickets: rejRes.cancelledTickets,
        },
        kitchenTicketId: null,
        deliveryId: null,
        pickupHandoverId: null,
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
      await client.query(
        `UPDATE order_branch_groups
         SET status = 'ACCEPTED', reviewed_by = $2, reviewed_at = NOW(), updated_at = NOW()
         WHERE order_id = $1 AND branch_id = $3 AND status = 'SUBMITTED'`,
        [orderId, actor?.id ?? null, row.branch_id]
      );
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
      if (deliveryId) {
        const grpRes = await client.query(
          "SELECT id FROM order_branch_groups WHERE order_id = $1 AND branch_id = $2 LIMIT 1",
          [orderId, row.branch_id]
        );
        const grpId = grpRes.rows[0]?.id ?? null;
        if (grpId) {
          await client.query(
            `INSERT INTO delivery_stops (
              id, delivery_id, order_id, branch_group_id, branch_id, stop_sequence, status
            ) VALUES ($1,$2,$3,$4,$5,1,'PENDING')
            ON CONFLICT (delivery_id, branch_id) DO NOTHING`,
            [`dst_${crypto.randomBytes(8).toString("hex")}`, deliveryId, orderId, grpId, row.branch_id]
          );
        }
      }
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
    isMultiBranch: Boolean(o.is_multi_branch),
    ...(o.completed_at
      ? { completedAt: o.completed_at instanceof Date ? o.completed_at.toISOString() : o.completed_at }
      : {}),
    paymentMethod: o.payment_method || (o.fulfillment === "delivery" ? "cod" : "pay_at_counter"),
    paymentStatus: o.payment_status || "unpaid",
    ...(o.paid_at
      ? { paidAt: o.paid_at instanceof Date ? o.paid_at.toISOString() : o.paid_at }
      : {}),
    ...(o.payment_collected_amount_inr !== null && o.payment_collected_amount_inr !== undefined
      ? { paymentCollectedAmountInr: Number(o.payment_collected_amount_inr) }
      : {}),
    ...(o.offer_id ? { offerId: o.offer_id } : {}),
    ...(o.coupon_code ? { couponCode: o.coupon_code } : {}),
    discountAmountInr: Number(o.discount_amount_inr ?? 0),
    originalSubtotalInr:
      o.original_subtotal_inr !== null && o.original_subtotal_inr !== undefined
        ? Number(o.original_subtotal_inr)
        : Number(o.known_subtotal ?? 0),
    payableTotalInr:
      o.payable_total_inr !== null && o.payable_total_inr !== undefined
        ? Number(o.payable_total_inr)
        : Math.max(0, Number(o.known_subtotal ?? 0) - Number(o.discount_amount_inr ?? 0)),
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
        ...(i.variant_id !== null && i.variant_id !== undefined
          ? { variantId: Number(i.variant_id) }
          : {}),
        ...(i.pack_multiplier !== null && i.pack_multiplier !== undefined
          ? { packMultiplier: Number(i.pack_multiplier) }
          : {}),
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

function mapPaymentEventRow(r) {
  return {
    id: r.id,
    orderId: r.order_id,
    branchId: r.branch_id,
    actorType: r.actor_type,
    actorId: r.actor_id,
    actorEmail: r.actor_email,
    paymentMethod: r.payment_method,
    fromStatus: r.from_status,
    toStatus: r.to_status,
    amountInr: Number(r.amount_inr),
    note: r.note ?? null,
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at,
  };
}

/**
 * Batch 22B: Transactional cash collection recording (COD by rider, pay_at_counter by staff).
 *
 * Concurrency & integrity guarantees:
 *   - Serialized via `SELECT ... FOR UPDATE` on `orders`
 *   - Double-guarded via conditional `UPDATE ... WHERE payment_status IN ('unpaid', 'pending')`
 *   - Backed by unique partial index `idx_payment_events_single_paid`
 *   - Immutable `payment_events` audit entry written atomically in same transaction
 */
const IDEMPOTENCY_KEY_RE = /^[A-Za-z0-9._:-]{8,128}$/;

export function normalizePaymentIdempotencyKey(raw) {
  if (raw === undefined || raw === null) return { ok: true, key: null };
  const trimmed = String(raw).trim();
  if (!trimmed) return { ok: true, key: null };
  if (!IDEMPOTENCY_KEY_RE.test(trimmed)) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_IDEMPOTENCY_KEY",
      error: "Idempotency-Key must be 8 to 128 characters using letters, numbers, '.', '_', ':', or '-'.",
    };
  }
  return { ok: true, key: trimmed };
}

export function computePaymentRequestFingerprint({
  orderId,
  deliveryId = null,
  branchId = null,
  actorType,
  actorId,
  amountInr = null,
  note = null,
}) {
  const normalizedAmount =
    amountInr !== undefined && amountInr !== null && Number.isFinite(Number(amountInr))
      ? Math.round(Number(amountInr))
      : null;
  const normalizedNote =
    typeof note === "string" && note.trim() ? note.trim().slice(0, 500) : null;
  const canonical = JSON.stringify({
    orderId: String(orderId || ""),
    deliveryId: deliveryId ? String(deliveryId) : null,
    branchId: branchId ? String(branchId) : null,
    actorType: String(actorType || ""),
    actorId: String(actorId || ""),
    amountInr: normalizedAmount,
    note: normalizedNote,
  });
  return crypto.createHash("sha256").update(canonical).digest("hex");
}

function mapReplayPaymentResult(ev, order = null) {
  const paidAtIso =
    ev.created_at instanceof Date
      ? ev.created_at.toISOString()
      : String(ev.created_at || new Date().toISOString());
  return {
    ok: true,
    idempotentReplay: true,
    eventId: ev.id,
    orderId: ev.order_id,
    paymentMethod: ev.payment_method,
    paymentStatus: ev.to_status,
    amountInr: Number(ev.amount_inr || 0),
    paidAt: paidAtIso,
    ...(order ? { order } : {}),
  };
}

export async function collectOrderPayment({
  orderId = null,
  deliveryId = null,
  branchId = null,
  actorType,
  actor,
  amountInr = undefined,
  note = null,
  idempotencyKey = null,
}) {
  const keyCheck = normalizePaymentIdempotencyKey(idempotencyKey);
  if (!keyCheck.ok) return keyCheck;
  const cleanIdempotencyKey = keyCheck.key;
  const cleanNote =
    typeof note === "string" && note.trim() ? note.trim().slice(0, 500) : null;

  const pool = getPool();
  const client = await pool.connect();
  let targetOrderId = orderId;
  let requestFingerprint = null;

  try {
    await client.query("BEGIN");

    // Canonical parent-order-first lock order: orders -> deliveries
    let deliveryStatus = null;

    if (actorType === "rider") {
      if (!deliveryId) {
        await client.query("ROLLBACK");
        return { ok: false, status: 400, code: "DELIVERY_ID_REQUIRED", error: "Delivery ID is required." };
      }
      const dLookup = await client.query(
        `SELECT id, order_id FROM deliveries WHERE id = $1 LIMIT 1`,
        [deliveryId]
      );
      if (dLookup.rows.length === 0) {
        await client.query("ROLLBACK");
        return { ok: false, status: 404, code: "DELIVERY_NOT_FOUND", error: "Delivery not found." };
      }
      targetOrderId = dLookup.rows[0].order_id;
    }

    const curRes = await client.query(
      `SELECT id, branch_id, fulfillment, status, payment_method, payment_status,
              known_subtotal, discount_amount_inr, has_unlisted_rates, paid_at
       FROM orders
       WHERE id = $1
       FOR UPDATE`,
      [targetOrderId]
    );
    if (curRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return { ok: false, status: 404, code: "ORDER_NOT_FOUND", error: "Order not found." };
    }
    const row = curRes.rows[0];

    if (actorType === "rider") {
      const dRes = await client.query(
        `SELECT id, order_id, branch_id, status, current_rider_id
         FROM deliveries
         WHERE id = $1 AND order_id = $2
         FOR SHARE`,
        [deliveryId, row.id]
      );
      if (dRes.rows.length === 0) {
        await client.query("ROLLBACK");
        return { ok: false, status: 404, code: "DELIVERY_NOT_FOUND", error: "Delivery not found." };
      }
      const d = dRes.rows[0];
      if (d.current_rider_id !== actor?.id) {
        await client.query("ROLLBACK");
        return {
          ok: false,
          status: 403,
          code: "DELIVERY_NOT_ASSIGNED_TO_RIDER",
          error: "You are not assigned to this delivery.",
        };
      }
      deliveryStatus = d.status;
    }
    if (branchId && row.branch_id !== branchId) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 404,
        code: "ORDER_NOT_FOUND_IN_BRANCH",
        error: "Order not found in this branch.",
      };
    }

    if (cleanIdempotencyKey) {
      requestFingerprint = computePaymentRequestFingerprint({
        orderId: row.id,
        deliveryId: actorType === "rider" ? deliveryId : null,
        branchId: branchId ?? null,
        actorType,
        actorId: String(actor?.id || ""),
        amountInr,
        note: cleanNote,
      });
      const existingRes = await client.query(
        `SELECT id, order_id, payment_method, to_status, amount_inr, created_at, request_fingerprint
         FROM payment_events
         WHERE idempotency_key = $1
         LIMIT 1`,
        [cleanIdempotencyKey]
      );
      if (existingRes.rows.length > 0) {
        const ev = existingRes.rows[0];
        await client.query("ROLLBACK");
        if (ev.order_id === row.id && ev.request_fingerprint === requestFingerprint) {
          const order = await getOrderById(row.id);
          return mapReplayPaymentResult(ev, order);
        }
        return {
          ok: false,
          status: 409,
          code: "IDEMPOTENCY_KEY_REUSED",
          error: "This idempotency key was already used for a different payment request.",
        };
      }
    }

    // Recompute authoritative payable total from order_items inside the transaction
    const itemsAgg = await client.query(
      `SELECT COUNT(*)::int AS item_count,
              COUNT(*) FILTER (WHERE line_subtotal IS NULL)::int AS null_count,
              COALESCE(SUM(line_subtotal), 0)::int AS items_total
       FROM order_items
       WHERE order_id = $1`,
      [row.id]
    );
    const agg = itemsAgg.rows[0] || { item_count: 0, null_count: 0, items_total: 0 };
    const discountInr = Math.max(0, Number(row.discount_amount_inr ?? 0));
    const authoritativeTotal =
      agg.item_count > 0
        ? Math.max(0, Number(agg.items_total) - discountInr)
        : Math.max(0, Number(row.known_subtotal ?? 0) - discountInr);

    const check = evaluatePaymentCollection({
      orderStatus: row.status,
      paymentMethod: row.payment_method,
      currentPaymentStatus: row.payment_status,
      actorType,
      deliveryStatus,
      knownSubtotal: row.known_subtotal,
      payableAmountInr: authoritativeTotal,
      hasUnlistedRates: Boolean(row.has_unlisted_rates),
      hasNullLineSubtotal: Number(agg.null_count) > 0,
      amountInr,
    });
    if (!check.ok) {
      await client.query("ROLLBACK");
      return check;
    }

    const upd = await client.query(
      `UPDATE orders
       SET payment_status = 'paid',
           paid_at = NOW(),
           payment_collected_by_type = $2,
           payment_collected_by_id = $3,
           payment_collected_by_email = $4,
           payment_collected_amount_inr = $5,
           payment_note = $6,
           updated_at = NOW()
       WHERE id = $1 AND payment_status IN ('unpaid', 'pending')
       RETURNING paid_at`,
      [
        row.id,
        actorType,
        String(actor?.id || ""),
        String(actor?.email || "unknown"),
        check.amountInr,
        cleanNote,
      ]
    );
    if (upd.rowCount !== 1) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 409,
        code: "PAYMENT_ALREADY_COLLECTED",
        error: "Payment has already been collected for this order.",
      };
    }

    const evId = `pev_${crypto.randomBytes(8).toString("hex")}`;
    await client.query(
      `INSERT INTO payment_events (
        id, order_id, branch_id, actor_type, actor_id, actor_email,
        payment_method, from_status, to_status, amount_inr, note,
        idempotency_key, request_fingerprint
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'paid',$9,$10,$11,$12)`,
      [
        evId,
        row.id,
        row.branch_id,
        actorType,
        String(actor?.id || ""),
        String(actor?.email || "unknown"),
        row.payment_method,
        check.fromStatus,
        check.amountInr,
        cleanNote,
        cleanIdempotencyKey,
        requestFingerprint,
      ]
    );

    await client.query("COMMIT");

    const paidAtIso =
      upd.rows[0]?.paid_at instanceof Date
        ? upd.rows[0].paid_at.toISOString()
        : String(upd.rows[0]?.paid_at || new Date().toISOString());

    const order = await getOrderById(row.id);
    return {
      ok: true,
      idempotentReplay: false,
      eventId: evId,
      orderId: row.id,
      paymentMethod: row.payment_method,
      paymentStatus: "paid",
      amountInr: check.amountInr,
      paidAt: paidAtIso,
      order,
    };
  } catch (err) {
    await client.query("ROLLBACK");
    if (err?.code === "23505") {
      if (cleanIdempotencyKey && targetOrderId && requestFingerprint) {
        const freshRes = await pool.query(
          `SELECT id, order_id, payment_method, to_status, amount_inr, created_at, request_fingerprint
           FROM payment_events
           WHERE idempotency_key = $1
           LIMIT 1`,
          [cleanIdempotencyKey]
        );
        if (freshRes.rows.length > 0) {
          const ev = freshRes.rows[0];
          if (ev.order_id === targetOrderId && ev.request_fingerprint === requestFingerprint) {
            const order = await getOrderById(targetOrderId);
            return mapReplayPaymentResult(ev, order);
          }
          return {
            ok: false,
            status: 409,
            code: "IDEMPOTENCY_KEY_REUSED",
            error: "This idempotency key was already used for a different payment request.",
          };
        }
      }
      return {
        ok: false,
        status: 409,
        code: "PAYMENT_ALREADY_COLLECTED",
        error: "Payment has already been collected for this order.",
      };
    }
    throw err;
  } finally {
    client.release();
  }
}

export async function listPaymentEvents(branchId, orderId, limit = 50) {
  const safeLimit = Math.max(1, Math.min(200, Number(limit) || 50));
  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT * FROM payment_events
     WHERE branch_id = $1 AND order_id = $2
     ORDER BY created_at ASC
     LIMIT $3`,
    [branchId, orderId, safeLimit]
  );
  return rows.map(mapPaymentEventRow);
}
