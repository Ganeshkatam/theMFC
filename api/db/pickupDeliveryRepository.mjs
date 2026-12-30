import crypto from "node:crypto";
import { getPool } from "./client.mjs";
import {
  INITIAL_DELIVERY_STATUS,
  canReassignDelivery,
  deriveOrderVerificationCode,
  evaluateDeliveryTransition,
  hashVerificationCode,
  normalizeLatLngPair,
  parseCoordsFromAddress,
  verifySecretCodeConstantTime,
} from "../lib/deliveryWorkflow.mjs";
import { enqueueOutboxEventTx } from "./outboxRepository.mjs";
import { appendRiderNotificationTx } from "./riderOpsRepository.mjs";
import { loadStopsByDeliveryIds } from "./multiBranchOrderRepository.mjs";
import { isV1ParticipatingBranch } from "../lib/v1BranchScope.mjs";
import {
  clearCachedRiderLocation,
  setCachedRiderLocation,
} from "../lib/riderLocationCache.mjs";
import { recordRiderHeartbeat } from "../lib/riderPresence.mjs";

const VERIFICATION_CODE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours (wiped immediately upon delivery/handover)

function mapDeliveryRow(r) {
  // Never expose verification_code_hash!
  return {
    id: r.id,
    orderId: r.order_id,
    branchId: r.branch_id,
    status: r.status,
    currentRiderId: r.current_rider_id ?? null,
    isVerified: Boolean(r.verified_at),
    acceptedAt: r.accepted_at instanceof Date ? r.accepted_at.toISOString() : r.accepted_at ?? null,
    pickedUpAt: r.picked_up_at instanceof Date ? r.picked_up_at.toISOString() : r.picked_up_at ?? null,
    deliveredAt: r.delivered_at instanceof Date ? r.delivered_at.toISOString() : r.delivered_at ?? null,
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at,
    updatedAt: r.updated_at instanceof Date ? r.updated_at.toISOString() : r.updated_at,
  };
}

function mapDeliveryEventRow(r) {
  return {
    id: r.id,
    deliveryId: r.delivery_id,
    orderId: r.order_id,
    branchId: r.branch_id,
    actorType: r.actor_type,
    actorId: r.actor_id ?? null,
    actorEmail: r.actor_email,
    action: r.action,
    fromStatus: r.from_status ?? null,
    toStatus: r.to_status,
    riderId: r.rider_id ?? null,
    reason: r.reason ?? null,
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at,
  };
}

function mapHandoverRow(r) {
  // Never expose verification_code_hash!
  return {
    id: r.id,
    orderId: r.order_id,
    branchId: r.branch_id,
    status: r.status,
    handedOverBy: r.handed_over_by ?? null,
    handedOverAt:
      r.handed_over_at instanceof Date ? r.handed_over_at.toISOString() : r.handed_over_at ?? null,
    notes: r.notes ?? null,
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at,
    updatedAt: r.updated_at instanceof Date ? r.updated_at.toISOString() : r.updated_at,
  };
}

async function appendDeliveryEventTx(
  client,
  {
    deliveryId,
    orderId,
    branchId,
    actorType,
    actorId = null,
    actorEmail = "system",
    action,
    fromStatus = null,
    toStatus,
    riderId = null,
    reason = null,
  }
) {
  const id = `dev_${crypto.randomBytes(8).toString("hex")}`;
  await client.query(
    `INSERT INTO delivery_events (
      id, delivery_id, order_id, branch_id, actor_type, actor_id, actor_email,
      action, from_status, to_status, rider_id, reason
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
    [
      id,
      deliveryId,
      orderId,
      branchId,
      actorType,
      actorId,
      String(actorEmail || "system"),
      action,
      fromStatus,
      toStatus,
      riderId,
      reason ? String(reason).trim().slice(0, 500) : null,
    ]
  );
  return id;
}

/**
 * Called atomically inside order-acceptance transaction for delivery/pickup orders.
 */
export async function initializeFulfillmentRecordTx(
  client,
  { orderId, branchId, fulfillment, actor = null }
) {
  if (fulfillment === "delivery") {
    const id = `dlv_${crypto.randomBytes(8).toString("hex")}`;
    const code = deriveOrderVerificationCode(orderId);
    const codeHash = hashVerificationCode(code);
    const expiresAt = new Date(Date.now() + VERIFICATION_CODE_TTL_MS).toISOString();
    const res = await client.query(
      `INSERT INTO deliveries (id, order_id, branch_id, status, verification_code_hash, verification_expires_at)
       VALUES ($1, $2, $3, $4, $5, $6::timestamptz)
       ON CONFLICT (order_id) DO NOTHING
       RETURNING id`,
      [id, orderId, branchId, INITIAL_DELIVERY_STATUS, codeHash, expiresAt]
    );
    if (res.rowCount === 1) {
      await appendDeliveryEventTx(client, {
        deliveryId: id,
        orderId,
        branchId,
        actorType: actor ? "staff" : "system",
        actorId: actor?.id ?? null,
        actorEmail: actor?.email || "system",
        action: "DELIVERY_CREATED",
        fromStatus: null,
        toStatus: INITIAL_DELIVERY_STATUS,
      });
    }
    return { deliveryId: res.rows[0]?.id ?? null };
  }

  if (fulfillment === "pickup") {
    const id = `pkp_${crypto.randomBytes(8).toString("hex")}`;
    const code = deriveOrderVerificationCode(orderId);
    const codeHash = hashVerificationCode(code);
    const expiresAt = new Date(Date.now() + VERIFICATION_CODE_TTL_MS).toISOString();
    const res = await client.query(
      `INSERT INTO pickup_handovers (id, order_id, branch_id, status, verification_code_hash, verification_expires_at)
       VALUES ($1, $2, $3, 'PENDING', $4, $5::timestamptz)
       ON CONFLICT (order_id) DO NOTHING
       RETURNING id`,
      [id, orderId, branchId, codeHash, expiresAt]
    );
    return { pickupHandoverId: res.rows[0]?.id ?? null };
  }

  return {};
}

/**
 * Ensures the SINGLE handover verification code exists for an active, undelivered order.
 * - Never generates or returns a code once delivered, verified, handed over, or cancelled.
 * - Idempotent: returns the exact same code per order instead of rotating it.
 */
export async function issueFulfillmentVerificationCode({ orderId, fulfillment }) {
  const code = deriveOrderVerificationCode(orderId);
  const codeHash = hashVerificationCode(code);
  const defaultExpiresAt = new Date(Date.now() + VERIFICATION_CODE_TTL_MS).toISOString();
  const pool = getPool();

  if (fulfillment === "delivery") {
    const { rows } = await pool.query(
      `UPDATE deliveries
       SET verification_code_hash = COALESCE(verification_code_hash, $2),
           verification_expires_at = CASE
             WHEN verification_code_hash IS NULL OR verification_expires_at IS NULL OR verification_expires_at <= NOW()
             THEN $3::timestamptz
             ELSE verification_expires_at
           END,
           updated_at = NOW()
       WHERE order_id = $1 AND status <> 'DELIVERED' AND status <> 'CANCELLED' AND verified_at IS NULL
       RETURNING verification_expires_at`,
      [orderId, codeHash, defaultExpiresAt]
    );
    if (rows.length === 0) return null;
    const exp = rows[0]?.verification_expires_at;
    return {
      code,
      expiresAt: exp instanceof Date ? exp.toISOString() : String(exp || defaultExpiresAt),
    };
  }

  if (fulfillment === "pickup") {
    const { rows } = await pool.query(
      `UPDATE pickup_handovers
       SET verification_code_hash = COALESCE(verification_code_hash, $2),
           verification_expires_at = CASE
             WHEN verification_code_hash IS NULL OR verification_expires_at IS NULL OR verification_expires_at <= NOW()
             THEN $3::timestamptz
             ELSE verification_expires_at
           END,
           updated_at = NOW()
       WHERE order_id = $1 AND status = 'PENDING' AND handed_over_at IS NULL
       RETURNING verification_expires_at`,
      [orderId, codeHash, defaultExpiresAt]
    );
    if (rows.length === 0) return null;
    const exp = rows[0]?.verification_expires_at;
    return {
      code,
      expiresAt: exp instanceof Date ? exp.toISOString() : String(exp || defaultExpiresAt),
    };
  }

  return null;
}

// --- B6.3: Atomic Rider Assignment & Reassignment ---
export async function assignRiderToDelivery({
  branchId = null,
  deliveryId,
  riderId,
  actor,
  reason = null,
  isReassign = false,
  isOwner = false,
}) {
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const delLookup = await client.query(
      "SELECT id, order_id, branch_id FROM deliveries WHERE id = $1 LIMIT 1",
      [deliveryId]
    );
    if (delLookup.rows.length === 0) {
      await client.query("ROLLBACK");
      return { ok: false, status: 404, code: "DELIVERY_NOT_FOUND", error: "Delivery not found." };
    }

    // Decision 1: Serialize assignment via parent order lock THEN delivery lock
    const ordRes = await client.query(
      "SELECT id, branch_id, status FROM orders WHERE id = $1 FOR UPDATE",
      [delLookup.rows[0].order_id]
    );
    const parentOrder = ordRes.rows[0];
    if (!parentOrder || parentOrder.status === "REJECTED") {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 409,
        code: "ORDER_CANCELLED",
        error: "Cannot assign a rider to a rejected or cancelled order.",
      };
    }

    const delRes = await client.query(
      `SELECT * FROM deliveries WHERE id = $1 FOR UPDATE`,
      [deliveryId]
    );
    const delivery = delRes.rows[0];
    if (delivery.status === "CANCELLED") {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 409,
        code: "DELIVERY_CANCELLED",
        error: "Delivery has been cancelled.",
      };
    }

    // Participating branches on this parent order (non-rejected/non-cancelled groups)
    const grpBranchesRes = await client.query(
      "SELECT DISTINCT branch_id FROM order_branch_groups WHERE order_id = $1 AND status NOT IN ('REJECTED', 'CANCELLED')",
      [parentOrder.id]
    );
    const participatingBranches = (
      grpBranchesRes.rows.length > 0
        ? grpBranchesRes.rows.map((r) => r.branch_id)
        : [delivery.branch_id]
    ).filter((id) => isV1ParticipatingBranch(id));

    if (participatingBranches.length === 0) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 403,
        code: "BRANCH_EXCLUDED_V1",
        error: "This order has no participating V1 branches.",
      };
    }

    if (branchId && (!isV1ParticipatingBranch(branchId) || !participatingBranches.includes(branchId))) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 403,
        code: "NOT_PARTICIPATING_BRANCH",
        error: "Only a manager of a participating branch may assign or reassign the rider for this order.",
      };
    }
    if (!isOwner && branchId && !isV1ParticipatingBranch(branchId)) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 403,
        code: "BRANCH_EXCLUDED_V1",
        error: "This branch is excluded from MFC V1 operations.",
      };
    }

    if (isReassign) {
      if (!canReassignDelivery(delivery.status)) {
        await client.query("ROLLBACK");
        return {
          ok: false,
          status: 409,
          code: "REASSIGNMENT_NOT_ALLOWED",
          error: `Cannot reassign delivery in status ${delivery.status}.`,
        };
      }
    } else if (delivery.status !== "UNASSIGNED") {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 409,
        code: "DELIVERY_ALREADY_ASSIGNED",
        error: `Delivery is already in status ${delivery.status}. Use reassign instead.`,
      };
    }

    // Verify rider eligibility atomically (active + available + active membership in a participating branch)
    const riderRes = await client.query(
      `SELECT r.id, r.status, r.available,
              EXISTS (
                SELECT 1 FROM rider_branch_memberships m
                WHERE m.rider_id = r.id
                  AND m.branch_id = ANY($2)
                  AND m.status = 'active'
              ) AS in_participating_branch
       FROM riders r
       WHERE r.id = $1
       FOR UPDATE OF r`,
      [riderId, participatingBranches]
    );
    const rider = riderRes.rows[0];
    if (!rider) {
      await client.query("ROLLBACK");
      return { ok: false, status: 404, code: "RIDER_NOT_FOUND", error: "Rider not found." };
    }
    if (!rider.in_participating_branch) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 403,
        code: "RIDER_NOT_IN_BRANCH",
        error: "Rider does not have an active membership for any participating branch on this order.",
      };
    }
    if (rider.status !== "active" || !rider.available) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 409,
        code: "RIDER_NOT_ELIGIBLE",
        error: "Rider must be active and available (Online) to receive assignments.",
      };
    }

    // Close existing active assignment if reassigning
    if (isReassign) {
      await client.query(
        `UPDATE delivery_assignments
         SET status = 'REASSIGNED', ended_at = NOW()
         WHERE delivery_id = $1 AND status = 'ACTIVE'`,
        [deliveryId]
      );
    }

    const assignmentId = `das_${crypto.randomBytes(8).toString("hex")}`;
    await client.query(
      `INSERT INTO delivery_assignments (
        id, delivery_id, order_id, branch_id, rider_id, status, assigned_by, reason
      ) VALUES ($1, $2, $3, $4, $5, 'ACTIVE', $6, $7)`,
      [
        assignmentId,
        deliveryId,
        delivery.order_id,
        delivery.branch_id,
        riderId,
        actor?.id ?? null,
        reason ? String(reason).trim().slice(0, 500) : null,
      ]
    );

    const updRes = await client.query(
      `UPDATE deliveries
       SET status = 'ASSIGNED',
           current_rider_id = $2,
           accepted_at = NULL,
           updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [deliveryId, riderId]
    );

    await appendDeliveryEventTx(client, {
      deliveryId,
      orderId: delivery.order_id,
      branchId: delivery.branch_id,
      actorType: "staff",
      actorId: actor?.id ?? null,
      actorEmail: actor?.email || "system",
      action: isReassign ? "RIDER_REASSIGNED" : "RIDER_ASSIGNED",
      fromStatus: delivery.status,
      toStatus: "ASSIGNED",
      riderId,
      reason,
    });

    // B7.3: Atomic outbox event for assignment / reassignment (never include rider PII)
    const ordAssignRes = await client.query(
      `SELECT customer_id, branch_name FROM orders WHERE id = $1 LIMIT 1`,
      [delivery.order_id]
    );
    const ordAssign = ordAssignRes.rows[0] ?? {};
    await enqueueOutboxEventTx(client, {
      eventType: isReassign ? "RIDER_REASSIGNED" : "RIDER_ASSIGNED",
      aggregateType: "delivery",
      aggregateId: deliveryId,
      branchId: delivery.branch_id,
      customerId: ordAssign.customer_id ?? null,
      idempotencyKey: `delivery:${deliveryId}:${isReassign ? "reassigned" : "assigned"}:${assignmentId}`,
      payload: {
        orderId: delivery.order_id,
        deliveryId,
        riderId,
        assignmentId,
        branchName: ordAssign.branch_name || branchId,
      },
    });
    await appendRiderNotificationTx(client, {
      riderId,
      category: "orders",
      title: isReassign ? "Order reassigned to you" : "New order assigned",
      body: `Order #${delivery.order_id} · ${ordAssign.branch_name || branchId}`,
      orderId: delivery.order_id,
    });

    await client.query("COMMIT");
    if (isReassign) {
      await clearCachedRiderLocation(deliveryId);
    }
    return { ok: true, delivery: mapDeliveryRow(updRes.rows[0]), assignmentId };
  } catch (err) {
    await client.query("ROLLBACK");
    if (err?.code === "23505") {
      return {
        ok: false,
        status: 409,
        code: "DUPLICATE_ACTIVE_ASSIGNMENT",
        error: "Delivery already has an active rider assignment.",
      };
    }
    throw err;
  } finally {
    client.release();
  }
}

// --- B6.4 & B6.6: Rider Delivery Progression & Verification ---
/**
 * R002: Single snapshot-consistent SQL query returning active deliveries and bounded
 * delivered history for exactly one rider (`current_rider_id = $1`).
 *
 * - Single PostgreSQL MVCC snapshot prevents a delivery transitioning from
 *   PICKED_UP -> DELIVERED mid-read from appearing twice or disappearing.
 * - Disjoint status predicates + deliveries.id primary key guarantee uniqueness.
 * - Deterministic tie-breaking via `id DESC`.
 * - Never selects verification_code_hash, verification_expires_at, or access_token_hash.
 */
export async function listRiderDeliveries(
  riderId,
  { includeHistory = true, historyLimit = 50 } = {}
) {
  const pool = getPool();
  const safeHistoryLimit = Math.max(1, Math.min(100, Number(historyLimit) || 50));

  const { rows } = await pool.query(
    `WITH active_deliveries AS (
       SELECT d.id, d.order_id, d.branch_id, d.status, d.current_rider_id,
              d.verified_at, d.accepted_at, d.picked_up_at, d.delivered_at,
              d.created_at, d.updated_at,
              o.customer_name, o.customer_phone, o.delivery_address,
              o.delivery_latitude, o.delivery_longitude,
              o.known_subtotal, o.payable_total_inr, o.has_unlisted_rates, o.instructions,
              o.payment_method, o.payment_status, o.paid_at, o.payment_collected_amount_inr,
              0 AS bucket_rank
       FROM deliveries d
       LEFT JOIN orders o ON o.id = d.order_id
       WHERE d.current_rider_id = $1
         AND d.status IN ('ASSIGNED', 'ACCEPTED', 'PICKED_UP')
     ),
     history_deliveries AS (
       SELECT d.id, d.order_id, d.branch_id, d.status, d.current_rider_id,
              d.verified_at, d.accepted_at, d.picked_up_at, d.delivered_at,
              d.created_at, d.updated_at,
              o.customer_name, o.customer_phone, o.delivery_address,
              o.delivery_latitude, o.delivery_longitude,
              o.known_subtotal, o.payable_total_inr, o.has_unlisted_rates, o.instructions,
              o.payment_method, o.payment_status, o.paid_at, o.payment_collected_amount_inr,
              1 AS bucket_rank
       FROM deliveries d
       LEFT JOIN orders o ON o.id = d.order_id
       WHERE $2::boolean = TRUE
         AND d.current_rider_id = $1
         AND d.status = 'DELIVERED'
       ORDER BY d.delivered_at DESC NULLS LAST, d.updated_at DESC, d.id DESC
       LIMIT $3
     ),
     combined AS (
       SELECT * FROM active_deliveries
       UNION ALL
       SELECT * FROM history_deliveries
     )
     SELECT c.id, c.order_id, c.branch_id, c.status, c.current_rider_id,
            c.verified_at, c.accepted_at, c.picked_up_at, c.delivered_at,
            c.created_at, c.updated_at,
            c.customer_name, c.customer_phone, c.delivery_address,
            c.delivery_latitude, c.delivery_longitude,
            c.known_subtotal, c.payable_total_inr, c.has_unlisted_rates, c.instructions,
            c.payment_method, c.payment_status, c.paid_at, c.payment_collected_amount_inr,
            COALESCE(
              (
                SELECT json_agg(
                  json_build_object(
                    'productId', oi.product_id,
                    'name', oi.name,
                    'quantity', oi.quantity,
                    'unit', oi.unit,
                    'lineSubtotal', oi.line_subtotal
                  )
                  ORDER BY oi.id ASC
                )
                FROM order_items oi
                WHERE oi.order_id = c.order_id
              ),
              '[]'::json
            ) AS lines
     FROM combined c
     ORDER BY c.bucket_rank ASC,
              CASE WHEN c.bucket_rank = 0 THEN c.updated_at ELSE COALESCE(c.delivered_at, c.updated_at) END DESC,
              c.id DESC`,
    [riderId, Boolean(includeHistory), safeHistoryLimit]
  );

  const stopsByDelivery = await loadStopsByDeliveryIds(
    pool,
    rows.map((r) => r.id)
  );

  return rows.map((r) => {
    const coords =
      normalizeLatLngPair(r.delivery_latitude, r.delivery_longitude) ??
      parseCoordsFromAddress(r.delivery_address);
    return {
    ...mapDeliveryRow(r),
    stops: stopsByDelivery.get(r.id) || [],
    customerName: r.customer_name ?? null,
    customerPhone: r.customer_phone ?? null,
    deliveryAddress: r.delivery_address ?? null,
    deliveryLatitude: coords?.latitude ?? null,
    deliveryLongitude: coords?.longitude ?? null,
    paymentMethod: r.payment_method || "cod",
    paymentStatus: r.payment_status || "unpaid",
    paidAt: r.paid_at instanceof Date ? r.paid_at.toISOString() : r.paid_at ?? null,
    paymentCollectedAmountInr:
      r.payment_collected_amount_inr !== null && r.payment_collected_amount_inr !== undefined
        ? Number(r.payment_collected_amount_inr)
        : null,
    knownSubtotal:
      r.known_subtotal !== null && r.known_subtotal !== undefined
        ? Number(r.known_subtotal)
        : null,
    payableTotalInr:
      r.payable_total_inr !== null && r.payable_total_inr !== undefined
        ? Number(r.payable_total_inr)
        : null,
    hasUnlistedRates: Boolean(r.has_unlisted_rates),
    instructions: r.instructions ?? null,
    lines: Array.isArray(r.lines)
      ? r.lines.map((l) => ({
          productId: l.productId,
          name: l.name,
          quantity: Number(l.quantity),
          unit: l.unit,
            lineSubtotal:
            l.lineSubtotal !== null && l.lineSubtotal !== undefined
              ? Number(l.lineSubtotal)
              : null,
        }))
      : [],
    };
  });
}

export async function updateDeliveryRiderLocation({
  deliveryId,
  riderId,
  latitude,
  longitude,
  heading = null,
  accuracyM = null,
}) {
  const pool = getPool();
  const checkRes = await pool.query(
    `SELECT id, current_rider_id, status FROM deliveries WHERE id = $1 LIMIT 1`,
    [deliveryId]
  );
  const existing = checkRes.rows[0];
  if (!existing) {
    return {
      ok: false,
      status: 404,
      code: "DELIVERY_NOT_FOUND",
      error: "Delivery not found.",
    };
  }
  if (existing.current_rider_id !== riderId) {
    return {
      ok: false,
      status: 403,
      code: "DELIVERY_NOT_ASSIGNED_TO_RIDER",
      error: "You are not assigned to this delivery.",
    };
  }
  if (
    existing.status !== "ASSIGNED" &&
    existing.status !== "ACCEPTED" &&
    existing.status !== "PICKED_UP"
  ) {
    return {
      ok: false,
      status: 409,
      code: "DELIVERY_NOT_ACTIVE",
      error: "Live location updates are only accepted while a delivery is active.",
    };
  }

  const nowIso = new Date().toISOString();
  const cacheRes = await setCachedRiderLocation({
    deliveryId,
    riderId,
    latitude,
    longitude,
    heading,
    accuracyM,
    updatedAt: nowIso,
  });

  if (!cacheRes.cached) {
    return {
      ok: false,
      status: 503,
      code: "LIVE_LOCATION_UNAVAILABLE",
      error: "Live location service is temporarily unavailable.",
    };
  }

  // Refresh server-authoritative rider presence (heartbeat + location timestamps)
  await recordRiderHeartbeat({
    riderId,
    latitude,
    longitude,
    heading,
    accuracyM,
    isLocationUpdate: true,
    nowIso,
  });

  return {
    ok: true,
    deliveryId,
    status: existing.status,
    locationUpdatedAt: nowIso,
  };
}

export async function transitionRiderDelivery({
  rider,
  deliveryId,
  nextStatus,
  expectedCurrentStatus = undefined,
  verificationCode = undefined,
}) {
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Canonical parent-order-first lock order: orders -> deliveries
    const delLookup = await client.query(
      "SELECT id, order_id FROM deliveries WHERE id = $1 LIMIT 1",
      [deliveryId]
    );
    if (delLookup.rows.length === 0) {
      await client.query("ROLLBACK");
      return { ok: false, status: 404, code: "DELIVERY_NOT_FOUND", error: "Delivery not found." };
    }
    const orderLockClause = nextStatus === "DELIVERED" ? "FOR UPDATE" : "FOR SHARE";
    const ordCheck = await client.query(
      `SELECT status, payment_method, payment_status FROM orders WHERE id = $1 ${orderLockClause}`,
      [delLookup.rows[0].order_id]
    );
    const parentOrder = ordCheck.rows[0] ?? null;
    if (parentOrder?.status === "REJECTED") {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 409,
        code: "ORDER_CANCELLED",
        error: "Parent order has been rejected and cancelled.",
      };
    }

    const delRes = await client.query(
      `SELECT * FROM deliveries WHERE id = $1 FOR UPDATE`,
      [deliveryId]
    );
    if (delRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return { ok: false, status: 404, code: "DELIVERY_NOT_FOUND", error: "Delivery not found." };
    }
    const delivery = delRes.rows[0];

    // Strict cross-rider isolation
    if (delivery.current_rider_id !== rider.id) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 403,
        code: "CROSS_RIDER_ACCESS_DENIED",
        error: "You are not assigned to this delivery.",
      };
    }

    if (delivery.status === "CANCELLED") {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 409,
        code: "DELIVERY_CANCELLED",
        error: "Delivery has been cancelled.",
      };
    }

    const check = evaluateDeliveryTransition({
      currentStatus: delivery.status,
      nextStatus,
      expectedCurrentStatus,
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

    // Multi-branch pickup guard: when multiple stops exist, ALL must be COLLECTED before PICKED_UP
    if (check.to === "PICKED_UP") {
      const stopAgg = await client.query(
        `SELECT COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE status = 'COLLECTED')::int AS collected
         FROM delivery_stops
         WHERE delivery_id = $1 AND status <> 'CANCELLED'`,
        [deliveryId]
      );
      const st = stopAgg.rows[0] || { total: 0, collected: 0 };
      if (st.total > 1 && st.collected < st.total) {
        await client.query("ROLLBACK");
        return {
          ok: false,
          status: 409,
          code: "STOPS_INCOMPLETE",
          error: `Collect packages from all ${st.total} branches before confirming pickup (${st.collected}/${st.total} collected).`,
        };
      }
    }

    // Delivery completion requires COD payment first, then single-use customer verification code
    if (check.to === "DELIVERED") {
      const paymentMethod = String(parentOrder?.payment_method || "cod").toLowerCase();
      const paymentStatus = String(parentOrder?.payment_status || "unpaid").toLowerCase();
      if (paymentMethod === "cod" && paymentStatus !== "paid") {
        await client.query("ROLLBACK");
        return {
          ok: false,
          status: 409,
          code: "COD_PAYMENT_REQUIRED",
          error: "Collect the COD payment before completing this delivery.",
        };
      }
      if (delivery.verified_at) {
        await client.query("ROLLBACK");
        return {
          ok: false,
          status: 409,
          code: "VERIFICATION_ALREADY_USED",
          error: "Delivery verification code has already been used.",
        };
      }
      if (!delivery.verification_code_hash) {
        await client.query("ROLLBACK");
        return {
          ok: false,
          status: 409,
          code: "VERIFICATION_CODE_NOT_ISSUED",
          error: "Customer verification code has not been issued yet.",
        };
      }
      if (
        delivery.verification_expires_at &&
        new Date(delivery.verification_expires_at).getTime() <= Date.now()
      ) {
        await client.query("ROLLBACK");
        return {
          ok: false,
          status: 409,
          code: "VERIFICATION_EXPIRED",
          error: "Delivery verification code has expired.",
        };
      }
      if (!verifySecretCodeConstantTime(verificationCode, delivery.verification_code_hash)) {
        await client.query("ROLLBACK");
        return {
          ok: false,
          status: 403,
          code: "INVALID_VERIFICATION_CODE",
          error: "Invalid delivery verification code.",
        };
      }
    }

    const updRes = await client.query(
      `UPDATE deliveries
       SET status = $3,
           accepted_at = CASE WHEN $3 = 'ACCEPTED' THEN NOW() ELSE accepted_at END,
           picked_up_at = CASE WHEN $3 = 'PICKED_UP' THEN NOW() ELSE picked_up_at END,
           delivered_at = CASE WHEN $3 = 'DELIVERED' THEN NOW() ELSE delivered_at END,
           verified_at = CASE WHEN $3 = 'DELIVERED' THEN NOW() ELSE verified_at END,
           verification_code_hash = CASE WHEN $3 = 'DELIVERED' THEN NULL ELSE verification_code_hash END,
           updated_at = NOW()
       WHERE id = $1 AND status = $2 AND current_rider_id = $4
       RETURNING *`,
      [deliveryId, check.from, check.to, rider.id]
    );
    if (updRes.rowCount !== 1) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 409,
        code: "DELIVERY_STATE_CONFLICT",
        error: "Delivery was concurrently modified.",
      };
    }

    if (check.to === "DELIVERED") {
      await client.query(
        `UPDATE delivery_assignments
         SET status = 'COMPLETED', ended_at = NOW()
         WHERE delivery_id = $1 AND rider_id = $2 AND status = 'ACTIVE'`,
        [deliveryId, rider.id]
      );
      await client.query(
        `UPDATE orders
         SET completed_at = COALESCE(completed_at, NOW()), updated_at = NOW()
         WHERE id = $1
           AND status = 'ACCEPTED'
           AND NOT EXISTS (
             SELECT 1 FROM order_branch_groups g
             WHERE g.order_id = $1
               AND g.status NOT IN ('READY', 'REJECTED', 'CANCELLED')
           )`,
        [delivery.order_id]
      );
    }

    await appendDeliveryEventTx(client, {
      deliveryId,
      orderId: delivery.order_id,
      branchId: delivery.branch_id,
      actorType: "rider",
      actorId: rider.id,
      actorEmail: rider.email,
      action: `DELIVERY_${check.to}`,
      fromStatus: check.from,
      toStatus: check.to,
      riderId: rider.id,
    });

    // B7.3: Atomic outbox event for delivery state progression
    const ordDelRes = await client.query(
      `SELECT customer_id, branch_name FROM orders WHERE id = $1 LIMIT 1`,
      [delivery.order_id]
    );
    const ordDel = ordDelRes.rows[0] ?? {};
    await enqueueOutboxEventTx(client, {
      eventType: `DELIVERY_${check.to}`,
      aggregateType: "delivery",
      aggregateId: deliveryId,
      branchId: delivery.branch_id,
      customerId: ordDel.customer_id ?? null,
      idempotencyKey: `delivery:${deliveryId}:${check.to.toLowerCase()}`,
      payload: {
        orderId: delivery.order_id,
        deliveryId,
        branchName: ordDel.branch_name || delivery.branch_id,
        fromStatus: check.from,
        toStatus: check.to,
      },
    });
    if (check.to === "DELIVERED") {
      await appendRiderNotificationTx(client, {
        riderId: rider.id,
        category: "orders",
        title: "Delivery completed",
        body: `Order #${delivery.order_id} has been delivered successfully.`,
        orderId: delivery.order_id,
      });
    }

    await client.query("COMMIT");
    if (check.to === "DELIVERED" || check.to === "UNASSIGNED") {
      await clearCachedRiderLocation(deliveryId);
    }
    return {
      ok: true,
      delivery: mapDeliveryRow(updRes.rows[0]),
      transition: { from: check.from, to: check.to },
    };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function listBranchDeliveries(branchId, { status = null } = {}) {
  const pool = getPool();
  const params = status ? [branchId, status] : [branchId];
  const statusClause = status ? "AND d.status = $2" : "";
  const { rows } = await pool.query(
    `SELECT d.id, d.order_id, d.branch_id, d.status, d.current_rider_id,
            d.verified_at, d.accepted_at, d.picked_up_at, d.delivered_at,
            d.created_at, d.updated_at,
            o.customer_name, o.customer_phone, o.delivery_address,
            o.known_subtotal, o.has_unlisted_rates, o.instructions,
            o.payment_method, o.payment_status, o.paid_at, o.payment_collected_amount_inr,
            r.name AS rider_name, r.phone AS rider_phone,
            COALESCE(
              (
                SELECT json_agg(
                  json_build_object(
                    'productId', oi.product_id,
                    'name', oi.name,
                    'quantity', oi.quantity,
                    'unit', oi.unit,
                    'lineSubtotal', oi.line_subtotal
                  )
                  ORDER BY oi.id ASC
                )
                FROM order_items oi
                WHERE oi.order_id = d.order_id
              ),
              '[]'::json
            ) AS lines
     FROM deliveries d
     LEFT JOIN orders o ON o.id = d.order_id
     LEFT JOIN riders r ON r.id = d.current_rider_id
     WHERE d.branch_id = $1 ${statusClause}
     ORDER BY d.created_at DESC, d.id DESC
     LIMIT 200`,
    params
  );
  return rows.map((row) => ({
    ...mapDeliveryRow(row),
    customerName: row.customer_name ?? null,
    customerPhone: row.customer_phone ?? null,
    deliveryAddress: row.delivery_address ?? null,
    riderName: row.rider_name ?? null,
    riderPhone: row.rider_phone ?? null,
    paymentMethod: row.payment_method || "cod",
    paymentStatus: row.payment_status || "unpaid",
    paidAt: row.paid_at instanceof Date ? row.paid_at.toISOString() : row.paid_at ?? null,
    paymentCollectedAmountInr:
      row.payment_collected_amount_inr !== null && row.payment_collected_amount_inr !== undefined
        ? Number(row.payment_collected_amount_inr)
        : null,
    knownSubtotal:
      row.known_subtotal !== null && row.known_subtotal !== undefined
        ? Number(row.known_subtotal)
        : null,
    hasUnlistedRates: Boolean(row.has_unlisted_rates),
    instructions: row.instructions ?? null,
    lines: Array.isArray(row.lines)
      ? row.lines.map((l) => ({
          productId: l.productId,
          name: l.name,
          quantity: Number(l.quantity),
          unit: l.unit,
          lineSubtotal:
            l.lineSubtotal !== null && l.lineSubtotal !== undefined
              ? Number(l.lineSubtotal)
              : null,
        }))
      : [],
  }));
}

export async function listDeliveryEvents(branchId, deliveryId = null, limit = 100) {
  const safeLimit = Math.max(1, Math.min(200, Number(limit) || 100));
  const pool = getPool();
  const { rows } = deliveryId
    ? await pool.query(
        `SELECT * FROM delivery_events WHERE branch_id = $1 AND delivery_id = $2 ORDER BY created_at ASC LIMIT $3`,
        [branchId, deliveryId, safeLimit]
      )
    : await pool.query(
        `SELECT * FROM delivery_events WHERE branch_id = $1 ORDER BY created_at DESC LIMIT $2`,
        [branchId, safeLimit]
      );
  return rows.map(mapDeliveryEventRow);
}

export async function getOrderDeliverySummary(orderId) {
  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT status, accepted_at, picked_up_at, delivered_at, verified_at
     FROM deliveries WHERE order_id = $1 LIMIT 1`,
    [orderId]
  );
  if (!rows[0]) return null;
  const r = rows[0];
  return {
    status: r.status,
    isVerified: Boolean(r.verified_at),
    acceptedAt: r.accepted_at instanceof Date ? r.accepted_at.toISOString() : r.accepted_at ?? null,
    pickedUpAt: r.picked_up_at instanceof Date ? r.picked_up_at.toISOString() : r.picked_up_at ?? null,
    deliveredAt: r.delivered_at instanceof Date ? r.delivered_at.toISOString() : r.delivered_at ?? null,
  };
}

// --- B6.5: Pickup-Ready Queue & Secure Handover Completion ---
export async function listPickupReadyQueue(branchId) {
  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT p.id, p.order_id, p.branch_id, p.status, p.handed_over_by,
            p.handed_over_at, p.notes, p.created_at, p.updated_at,
            k.status AS kitchen_status,
            o.customer_name, o.customer_phone,
            o.known_subtotal, o.has_unlisted_rates, o.instructions,
            o.payment_method, o.payment_status, o.paid_at, o.payment_collected_amount_inr,
            COALESCE(
              (
                SELECT json_agg(
                  json_build_object(
                    'productId', oi.product_id,
                    'name', oi.name,
                    'quantity', oi.quantity,
                    'unit', oi.unit,
                    'lineSubtotal', oi.line_subtotal
                  )
                  ORDER BY oi.id ASC
                )
                FROM order_items oi
                WHERE oi.order_id = p.order_id
              ),
              '[]'::json
            ) AS lines
     FROM pickup_handovers p
     LEFT JOIN kitchen_tickets k ON k.order_id = p.order_id
     LEFT JOIN orders o ON o.id = p.order_id
     WHERE p.branch_id = $1 AND p.status = 'PENDING' AND k.status = 'READY'
     ORDER BY p.created_at ASC, p.id ASC
     LIMIT 200`,
    [branchId]
  );
  return rows.map((r) => ({
    ...mapHandoverRow(r),
    kitchenStatus: r.kitchen_status,
    customerName: r.customer_name ?? null,
    customerPhone: r.customer_phone ?? null,
    paymentMethod: r.payment_method || "pay_at_counter",
    paymentStatus: r.payment_status || "unpaid",
    paidAt: r.paid_at instanceof Date ? r.paid_at.toISOString() : r.paid_at ?? null,
    paymentCollectedAmountInr:
      r.payment_collected_amount_inr !== null && r.payment_collected_amount_inr !== undefined
        ? Number(r.payment_collected_amount_inr)
        : null,
    knownSubtotal:
      r.known_subtotal !== null && r.known_subtotal !== undefined
        ? Number(r.known_subtotal)
        : null,
    payableTotalInr:
      r.payable_total_inr !== null && r.payable_total_inr !== undefined
        ? Number(r.payable_total_inr)
        : null,
    hasUnlistedRates: Boolean(r.has_unlisted_rates),
    instructions: r.instructions ?? null,
    lines: Array.isArray(r.lines)
      ? r.lines.map((l) => ({
          productId: l.productId,
          name: l.name,
          quantity: Number(l.quantity),
          unit: l.unit,
          lineSubtotal:
            l.lineSubtotal !== null && l.lineSubtotal !== undefined
              ? Number(l.lineSubtotal)
              : null,
        }))
      : [],
  }));
}

export async function completePickupHandover({
  branchId,
  orderId,
  actor,
  verificationCode,
  notes = null,
}) {
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const ordRes = await client.query(
      "SELECT id, status FROM orders WHERE id = $1 FOR UPDATE",
      [orderId]
    );
    if (ordRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return { ok: false, status: 404, code: "ORDER_NOT_FOUND", error: "Order not found." };
    }
    if (ordRes.rows[0].status === "REJECTED") {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 409,
        code: "ORDER_CANCELLED",
        error: "Cannot hand over a rejected or cancelled order.",
      };
    }

    const pkpRes = await client.query(
      `SELECT * FROM pickup_handovers WHERE order_id = $1 FOR UPDATE`,
      [orderId]
    );
    if (pkpRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return { ok: false, status: 404, code: "HANDOVER_NOT_FOUND", error: "Pickup handover record not found." };
    }
    const pkp = pkpRes.rows[0];
    if (pkp.branch_id !== branchId) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 404,
        code: "HANDOVER_NOT_FOUND_IN_BRANCH",
        error: "Pickup handover record not found in this branch.",
      };
    }
    if (pkp.status === "COMPLETED") {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 409,
        code: "HANDOVER_ALREADY_COMPLETED",
        error: "This order has already been handed over.",
      };
    }
    // Multi-branch safe readiness check: every active kitchen ticket / branch group must be READY
    const readinessRes = await client.query(
      `SELECT COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE status = 'READY')::int AS ready_count
       FROM kitchen_tickets
       WHERE order_id = $1 AND status <> 'CANCELLED'`,
      [orderId]
    );
    const rd = readinessRes.rows[0] || { total: 0, ready_count: 0 };
    if (rd.total === 0 || rd.ready_count < rd.total) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 409,
        code: "ORDER_NOT_READY_FOR_PICKUP",
        error: "All order preparation tickets must be READY before pickup handover.",
      };
    }
    const grpNotReady = await client.query(
      `SELECT COUNT(*)::int AS pending_groups
       FROM order_branch_groups
       WHERE order_id = $1 AND status NOT IN ('READY', 'REJECTED', 'CANCELLED')`,
      [orderId]
    );
    if (Number(grpNotReady.rows[0]?.pending_groups || 0) > 0) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 409,
        code: "ORDER_NOT_READY_FOR_PICKUP",
        error: "All branch fulfilment groups must be READY before pickup handover.",
      };
    }
    if (!pkp.verification_code_hash) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 409,
        code: "VERIFICATION_CODE_NOT_ISSUED",
        error: "Pickup verification code has not been issued yet.",
      };
    }
    if (
      pkp.verification_expires_at &&
      new Date(pkp.verification_expires_at).getTime() <= Date.now()
    ) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 409,
        code: "VERIFICATION_EXPIRED",
        error: "Pickup verification code has expired.",
      };
    }
    if (!verifySecretCodeConstantTime(verificationCode, pkp.verification_code_hash)) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 403,
        code: "INVALID_VERIFICATION_CODE",
        error: "Invalid pickup verification code.",
      };
    }

    const updRes = await client.query(
      `UPDATE pickup_handovers
       SET status = 'COMPLETED',
           handed_over_by = $2,
           handed_over_at = NOW(),
           verification_code_hash = NULL,
           notes = $3,
           updated_at = NOW()
       WHERE order_id = $1 AND status = 'PENDING'
       RETURNING *`,
      [orderId, actor?.id ?? null, notes ? String(notes).trim().slice(0, 500) : null]
    );
    if (updRes.rowCount !== 1) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 409,
        code: "HANDOVER_ALREADY_COMPLETED",
        error: "This order has already been handed over.",
      };
    }

    await client.query(
      `UPDATE orders
       SET completed_at = COALESCE(completed_at, NOW()), updated_at = NOW()
       WHERE id = $1 AND status = 'ACCEPTED'`,
      [orderId]
    );

    // B7.3: Atomic outbox event for pickup completion
    const ordPkpRes = await client.query(
      `SELECT customer_id, branch_name FROM orders WHERE id = $1 LIMIT 1`,
      [orderId]
    );
    const ordPkp = ordPkpRes.rows[0] ?? {};
    await enqueueOutboxEventTx(client, {
      eventType: "PICKUP_COMPLETED",
      aggregateType: "pickup_handover",
      aggregateId: updRes.rows[0].id,
      branchId,
      customerId: ordPkp.customer_id ?? null,
      idempotencyKey: `pickup:${orderId}:completed`,
      payload: {
        orderId,
        branchName: ordPkp.branch_name || branchId,
      },
    });

    await client.query("COMMIT");
    return { ok: true, handover: mapHandoverRow(updRes.rows[0]) };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}
