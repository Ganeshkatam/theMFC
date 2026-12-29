import crypto from "node:crypto";
import { getPool } from "./client.mjs";
import {
  DEFAULT_MAX_ATTEMPTS,
  decideRetryOutcome,
  renderNotificationTemplate,
  sanitizeRiderForCustomer,
} from "../lib/outboxPolicy.mjs";
import {
  normalizeLatLngPair,
  parseCoordsFromAddress,
} from "../lib/deliveryWorkflow.mjs";
import { getCachedRiderLocation } from "../lib/riderLocationCache.mjs";

function mapOutboxRow(r) {
  return {
    id: r.id,
    eventType: r.event_type,
    aggregateType: r.aggregate_type,
    aggregateId: r.aggregate_id,
    branchId: r.branch_id ?? null,
    customerId: r.customer_id ?? null,
    idempotencyKey: r.idempotency_key,
    payload: r.payload ?? {},
    status: r.status,
    attemptCount: Number(r.attempt_count),
    maxAttempts: Number(r.max_attempts),
    nextAttemptAt: r.next_attempt_at instanceof Date ? r.next_attempt_at.toISOString() : r.next_attempt_at,
    lockedBy: r.locked_by ?? null,
    lockedUntil: r.locked_until instanceof Date ? r.locked_until.toISOString() : r.locked_until ?? null,
    lastError: r.last_error ?? null,
    deadLetteredAt:
      r.dead_lettered_at instanceof Date ? r.dead_lettered_at.toISOString() : r.dead_lettered_at ?? null,
    sentAt: r.sent_at instanceof Date ? r.sent_at.toISOString() : r.sent_at ?? null,
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at,
    updatedAt: r.updated_at instanceof Date ? r.updated_at.toISOString() : r.updated_at,
  };
}

/**
 * B7.3: Insert an outbox event strictly inside the caller's PostgreSQL transaction.
 * If the business transaction rolls back, this event rolls back with it.
 * Duplicate idempotencyKey silently skips insertion (`ON CONFLICT DO NOTHING`).
 */
export async function enqueueOutboxEventTx(
  client,
  {
    eventType,
    aggregateType,
    aggregateId,
    branchId = null,
    customerId = null,
    idempotencyKey,
    payload = {},
    maxAttempts = DEFAULT_MAX_ATTEMPTS,
  }
) {
  const id = `obx_${crypto.randomBytes(8).toString("hex")}`;
  const res = await client.query(
    `INSERT INTO outbox_events (
      id, event_type, aggregate_type, aggregate_id, branch_id, customer_id,
      idempotency_key, payload, status, max_attempts
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, 'PENDING', $9)
    ON CONFLICT (idempotency_key) DO NOTHING
    RETURNING id`,
    [
      id,
      eventType,
      aggregateType,
      String(aggregateId),
      branchId,
      customerId,
      String(idempotencyKey).slice(0, 200),
      JSON.stringify(payload ?? {}),
      maxAttempts,
    ]
  );
  return { id: res.rows[0]?.id ?? null, created: res.rowCount === 1 };
}

/**
 * B7.4: Concurrent safe claiming with `FOR UPDATE SKIP LOCKED` + expired lease recovery.
 */
export async function claimOutboxEvents({
  workerId,
  batchSize = 10,
  leaseMs = 30_000,
}) {
  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const lockedUntil = new Date(Date.now() + leaseMs).toISOString();

    const { rows } = await client.query(
      `WITH claimable AS (
         SELECT id
         FROM outbox_events
         WHERE (status IN ('PENDING', 'FAILED') AND next_attempt_at <= NOW())
            OR (status = 'PROCESSING' AND locked_until IS NOT NULL AND locked_until <= NOW())
         ORDER BY next_attempt_at ASC, created_at ASC
         LIMIT $1
         FOR UPDATE SKIP LOCKED
       )
       UPDATE outbox_events o
       SET status = 'PROCESSING',
           locked_by = $2,
           locked_until = $3::timestamptz,
           attempt_count = o.attempt_count + 1,
           updated_at = NOW()
       FROM claimable c
       WHERE o.id = c.id
       RETURNING o.*`,
      [Math.max(1, Math.min(50, Number(batchSize) || 10)), String(workerId), lockedUntil]
    );

    await client.query("COMMIT");
    return rows.map(mapOutboxRow);
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function renewOutboxLease({ eventId, workerId, leaseMs = 30_000 }) {
  const pool = getPool();
  const lockedUntil = new Date(Date.now() + leaseMs).toISOString();
  const res = await pool.query(
    `UPDATE outbox_events
     SET locked_until = $3::timestamptz,
         updated_at = NOW()
     WHERE id = $1 AND status = 'PROCESSING' AND locked_by = $2`,
    [eventId, String(workerId), lockedUntil]
  );
  return res.rowCount === 1;
}

export async function markOutboxSent({ eventId, workerId }) {
  const pool = getPool();
  const res = await pool.query(
    `UPDATE outbox_events
     SET status = 'SENT',
         sent_at = NOW(),
         locked_by = NULL,
         locked_until = NULL,
         last_error = NULL,
         updated_at = NOW()
     WHERE id = $1 AND status = 'PROCESSING' AND locked_by = $2`,
    [eventId, String(workerId)]
  );
  return res.rowCount === 1;
}

export async function markOutboxRetryOrDeadLetter({
  eventId,
  workerId,
  attemptCount,
  maxAttempts,
  errorMessage,
}) {
  const outcome = decideRetryOutcome({ attemptCount, maxAttempts, errorMessage });
  const pool = getPool();
  const res = await pool.query(
    `UPDATE outbox_events
     SET status = $3,
         next_attempt_at = COALESCE($4::timestamptz, next_attempt_at),
         dead_lettered_at = $5::timestamptz,
         last_error = $6,
         locked_by = NULL,
         locked_until = NULL,
         updated_at = NOW()
     WHERE id = $1 AND status = 'PROCESSING' AND locked_by = $2`,
    [
      eventId,
      String(workerId),
      outcome.status,
      outcome.nextAttemptAt,
      outcome.deadLetteredAt,
      outcome.lastError,
    ]
  );
  return { updated: res.rowCount === 1, outcome };
}

export async function listBranchOutboxEvents(branchId, { status = null, limit = 100 } = {}) {
  const safeLimit = Math.max(1, Math.min(200, Number(limit) || 100));
  const pool = getPool();
  const { rows } = status
    ? await pool.query(
        `SELECT * FROM outbox_events WHERE branch_id = $1 AND status = $2 ORDER BY created_at DESC LIMIT $3`,
        [branchId, status, safeLimit]
      )
    : await pool.query(
        `SELECT * FROM outbox_events WHERE branch_id = $1 ORDER BY created_at DESC LIMIT $2`,
        [branchId, safeLimit]
      );
  return rows.map(mapOutboxRow);
}

// --- B7.7: Preferences, Templates & Deduplicated Notification Records ---
function mapNotificationPreferenceRow(row, customerId) {
  if (!row) {
    return {
      customerId,
      emailEnabled: true,
      smsEnabled: false,
      inAppEnabled: true,
      pushEnabled: true,
      orderUpdatesEnabled: true,
      reservationUpdatesEnabled: true,
      promotionalOffersEnabled: false,
    };
  }
  return {
    customerId: row.customer_id,
    emailEnabled: Boolean(row.email_enabled),
    smsEnabled: Boolean(row.sms_enabled),
    inAppEnabled: Boolean(row.in_app_enabled),
    pushEnabled: row.push_enabled !== undefined ? Boolean(row.push_enabled) : true,
    orderUpdatesEnabled:
      row.order_updates_enabled !== undefined ? Boolean(row.order_updates_enabled) : true,
    reservationUpdatesEnabled:
      row.reservation_updates_enabled !== undefined
        ? Boolean(row.reservation_updates_enabled)
        : true,
    promotionalOffersEnabled:
      row.promotional_offers_enabled !== undefined
        ? Boolean(row.promotional_offers_enabled)
        : false,
  };
}

export async function getCustomerNotificationPreferences(customerId) {
  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT * FROM customer_notification_preferences WHERE customer_id = $1 LIMIT 1`,
    [customerId]
  );
  return mapNotificationPreferenceRow(rows[0], customerId);
}

export async function updateCustomerNotificationPreferences(
  customerId,
  {
    emailEnabled,
    smsEnabled,
    inAppEnabled,
    pushEnabled,
    orderUpdatesEnabled,
    reservationUpdatesEnabled,
    promotionalOffersEnabled,
  }
) {
  const current = await getCustomerNotificationPreferences(customerId);
  const nextEmail = emailEnabled !== undefined ? Boolean(emailEnabled) : current.emailEnabled;
  const nextSms = smsEnabled !== undefined ? Boolean(smsEnabled) : current.smsEnabled;
  const nextInApp = inAppEnabled !== undefined ? Boolean(inAppEnabled) : current.inAppEnabled;
  const nextPush = pushEnabled !== undefined ? Boolean(pushEnabled) : current.pushEnabled;
  const nextOrderUpdates =
    orderUpdatesEnabled !== undefined ? Boolean(orderUpdatesEnabled) : current.orderUpdatesEnabled;
  const nextReservationUpdates =
    reservationUpdatesEnabled !== undefined
      ? Boolean(reservationUpdatesEnabled)
      : current.reservationUpdatesEnabled;
  const nextPromo =
    promotionalOffersEnabled !== undefined
      ? Boolean(promotionalOffersEnabled)
      : current.promotionalOffersEnabled;

  const pool = getPool();
  const { rows } = await pool.query(
    `INSERT INTO customer_notification_preferences (
      customer_id, email_enabled, sms_enabled, in_app_enabled, push_enabled,
      order_updates_enabled, reservation_updates_enabled, promotional_offers_enabled,
      updated_at
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
    ON CONFLICT (customer_id)
    DO UPDATE SET
      email_enabled = EXCLUDED.email_enabled,
      sms_enabled = EXCLUDED.sms_enabled,
      in_app_enabled = EXCLUDED.in_app_enabled,
      push_enabled = EXCLUDED.push_enabled,
      order_updates_enabled = EXCLUDED.order_updates_enabled,
      reservation_updates_enabled = EXCLUDED.reservation_updates_enabled,
      promotional_offers_enabled = EXCLUDED.promotional_offers_enabled,
      updated_at = NOW()
    RETURNING *`,
    [
      customerId,
      nextEmail,
      nextSms,
      nextInApp,
      nextPush,
      nextOrderUpdates,
      nextReservationUpdates,
      nextPromo,
    ]
  );
  return mapNotificationPreferenceRow(rows[0], customerId);
}

export async function getActiveTemplatesForEvent(eventType) {
  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT * FROM notification_templates WHERE template_key = $1 AND active = TRUE`,
    [eventType]
  );
  return rows.map((r) => ({
    templateKey: r.template_key,
    channel: r.channel,
    subjectTemplate: r.subject_template ?? null,
    bodyTemplate: r.body_template,
  }));
}

export async function recordNotificationDeliveryAttempt({
  outboxEventId,
  customerId,
  orderId,
  channel,
  dedupKey = `${outboxEventId}:${channel}`,
  templateKey,
  subject,
  body,
  status,
  providerName = null,
  providerMessageId = null,
  errorMessage = null,
}) {
  const id = `ndv_${crypto.randomBytes(8).toString("hex")}`;
  const pool = getPool();
  const { rows } = await pool.query(
    `INSERT INTO notification_deliveries (
      id, outbox_event_id, customer_id, order_id, channel, dedup_key,
      template_key, subject, body, status, provider_name, provider_message_id, error_message, attempt_count
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,1)
    ON CONFLICT (dedup_key)
    DO UPDATE SET
      status = CASE WHEN notification_deliveries.status = 'SENT' THEN 'SENT' ELSE EXCLUDED.status END,
      provider_name = COALESCE(EXCLUDED.provider_name, notification_deliveries.provider_name),
      provider_message_id = COALESCE(EXCLUDED.provider_message_id, notification_deliveries.provider_message_id),
      error_message = EXCLUDED.error_message,
      attempt_count = notification_deliveries.attempt_count + 1,
      updated_at = NOW()
    RETURNING *`,
    [
      id,
      outboxEventId,
      customerId ?? null,
      orderId ?? null,
      channel,
      dedupKey,
      templateKey,
      subject ?? null,
      body,
      status,
      providerName,
      providerMessageId,
      errorMessage ? String(errorMessage).slice(0, 500) : null,
    ]
  );
  return rows[0];
}

export async function wasDeliveryKeyAlreadySent(dedupKey) {
  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT status FROM notification_deliveries WHERE dedup_key = $1 LIMIT 1`,
    [dedupKey]
  );
  return rows[0]?.status === "SENT" || rows[0]?.status === "SKIPPED";
}

export async function wasNotificationAlreadySent(outboxEventId, channel) {
  return wasDeliveryKeyAlreadySent(`${outboxEventId}:${channel}`);
}

export async function listCustomerNotifications(customerId, limit = 50) {
  const safeLimit = Math.max(1, Math.min(100, Number(limit) || 50));
  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT id, order_id, template_key, subject, body, status, read_at, created_at
     FROM notification_deliveries
     WHERE customer_id = $1 AND channel = 'in_app' AND status IN ('SENT', 'SKIPPED')
     ORDER BY created_at DESC
     LIMIT $2`,
    [customerId, safeLimit]
  );
  return rows.map((r) => ({
    id: r.id,
    orderId: r.order_id ?? null,
    type: r.template_key,
    subject: r.subject ?? null,
    body: r.body,
    readAt: r.read_at instanceof Date ? r.read_at.toISOString() : r.read_at ?? null,
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at,
  }));
}

export async function markCustomerNotificationRead(customerId, notificationId) {
  const pool = getPool();
  const { rows } = await pool.query(
    `UPDATE notification_deliveries
     SET read_at = COALESCE(read_at, NOW()), updated_at = NOW()
     WHERE id = $1 AND customer_id = $2 AND channel = 'in_app'
     RETURNING id, read_at`,
    [notificationId, customerId]
  );
  if (!rows[0]) return null;
  return {
    id: rows[0].id,
    readAt: rows[0].read_at instanceof Date ? rows[0].read_at.toISOString() : rows[0].read_at,
  };
}

// --- B7.6: Unified Customer-Facing Order Tracking Projection ---
export async function getOrderTrackingProjection(orderId, { authorized = false } = {}) {
  const pool = getPool();
  const [orderRes, eventsRes, kitchenRes, pickupRes, delivRes] = await Promise.all([
    pool.query(
      `SELECT o.id, o.branch_id, o.branch_name, o.fulfillment, o.status, o.customer_message,
              o.customer_id, o.rejection_reason, o.known_subtotal, o.has_unlisted_rates,
              o.delivery_address, o.delivery_latitude, o.delivery_longitude,
              o.created_at, o.updated_at,
              b.latitude AS branch_lat, b.longitude AS branch_lng
       FROM orders o
       LEFT JOIN branches b ON b.id = o.branch_id
       WHERE o.id = $1 LIMIT 1`,
      [orderId]
    ),
    pool.query(
      `SELECT status, from_status, message, reason, created_at
       FROM order_status_events WHERE order_id = $1 ORDER BY id ASC`,
      [orderId]
    ),
    pool.query(
      `SELECT status, updated_at FROM kitchen_tickets WHERE order_id = $1 LIMIT 1`,
      [orderId]
    ),
    pool.query(
      `SELECT status, handed_over_at FROM pickup_handovers WHERE order_id = $1 LIMIT 1`,
      [orderId]
    ),
    pool.query(
      `SELECT d.id, d.status, d.current_rider_id,
              d.accepted_at, d.picked_up_at, d.delivered_at, d.verified_at,
              d.rider_latitude, d.rider_longitude, d.rider_heading,
              d.rider_accuracy_m, d.rider_location_updated_at,
              r.name AS rider_name
       FROM deliveries d
       LEFT JOIN riders r ON r.id = d.current_rider_id
       WHERE d.order_id = $1 LIMIT 1`,
      [orderId]
    ),
  ]);

  if (orderRes.rows.length === 0) return null;
  const o = orderRes.rows[0];
  const kitchen = kitchenRes.rows[0] ?? null;
  const pickup = pickupRes.rows[0] ?? null;
  const delivery = delivRes.rows[0] ?? null;

  const branchCoords = normalizeLatLngPair(o.branch_lat, o.branch_lng);
  const destinationCoords =
    authorized && o.fulfillment === "delivery"
      ? normalizeLatLngPair(o.delivery_latitude, o.delivery_longitude) ??
        parseCoordsFromAddress(o.delivery_address)
      : null;
  const isActiveDelivery =
    delivery &&
    (delivery.status === "ASSIGNED" ||
      delivery.status === "ACCEPTED" ||
      delivery.status === "PICKED_UP");
  // Combined Redis + PostgreSQL read path: prefer fresh Redis fix, fall back to DB checkpoint
  let riderLocation = null;
  if (authorized && isActiveDelivery) {
    const cachedRider = await getCachedRiderLocation(delivery.id);
    if (
      cachedRider &&
      (!cachedRider.riderId || cachedRider.riderId === delivery.current_rider_id)
    ) {
      riderLocation = {
        latitude: cachedRider.latitude,
        longitude: cachedRider.longitude,
        heading: cachedRider.heading,
        accuracyM: cachedRider.accuracyM,
        updatedAt: cachedRider.updatedAt,
      };
    } else {
      const dbCoords = normalizeLatLngPair(
        delivery.rider_latitude,
        delivery.rider_longitude
      );
      if (dbCoords) {
        riderLocation = {
          latitude: dbCoords.latitude,
          longitude: dbCoords.longitude,
          heading:
            typeof delivery.rider_heading === "number" &&
            Number.isFinite(delivery.rider_heading)
              ? delivery.rider_heading
              : null,
          accuracyM:
            typeof delivery.rider_accuracy_m === "number" &&
            Number.isFinite(delivery.rider_accuracy_m)
              ? delivery.rider_accuracy_m
              : null,
          updatedAt:
            delivery.rider_location_updated_at instanceof Date
              ? delivery.rider_location_updated_at.toISOString()
              : delivery.rider_location_updated_at ?? null,
        };
      }
    }
  }

  const base = {
    orderId: o.id,
    branchName: o.branch_name,
    branchLocation: branchCoords
      ? {
          latitude: branchCoords.latitude,
          longitude: branchCoords.longitude,
          name: o.branch_name,
        }
      : null,
    fulfillment: o.fulfillment,
    status: o.status,
    customerMessage: o.customer_message,
    kitchen: kitchen
      ? {
          status: kitchen.status,
          ready: kitchen.status === "READY",
          updatedAt:
            kitchen.updated_at instanceof Date ? kitchen.updated_at.toISOString() : kitchen.updated_at,
        }
      : null,
    pickup:
      o.fulfillment === "pickup" && pickup
        ? {
            status: pickup.status,
            ready: kitchen?.status === "READY" && pickup.status === "PENDING",
            handedOverAt:
              pickup.handed_over_at instanceof Date
                ? pickup.handed_over_at.toISOString()
                : pickup.handed_over_at ?? null,
          }
        : null,
    delivery:
      o.fulfillment === "delivery" && delivery
        ? {
            status: delivery.status,
            acceptedAt:
              delivery.accepted_at instanceof Date
                ? delivery.accepted_at.toISOString()
                : delivery.accepted_at ?? null,
            pickedUpAt:
              delivery.picked_up_at instanceof Date
                ? delivery.picked_up_at.toISOString()
                : delivery.picked_up_at ?? null,
            deliveredAt:
              delivery.delivered_at instanceof Date
                ? delivery.delivered_at.toISOString()
                : delivery.delivered_at ?? null,
            isVerified: Boolean(delivery.verified_at),
            // Privacy-safe rider info (first name only, authorized callers only!)
            rider:
              authorized && delivery.rider_name
                ? sanitizeRiderForCustomer({ name: delivery.rider_name })
                : { assigned: Boolean(delivery.rider_name) },
            ...(destinationCoords ? { destination: destinationCoords } : {}),
            ...(riderLocation ? { riderLocation } : {}),
          }
        : null,
    timeline: eventsRes.rows.map((e) => ({
      status: e.status,
      ...(e.from_status ? { fromStatus: e.from_status } : {}),
      message: e.message,
      timestamp: e.created_at instanceof Date ? e.created_at.toISOString() : e.created_at,
    })),
    createdAt: o.created_at instanceof Date ? o.created_at.toISOString() : o.created_at,
    updatedAt: o.updated_at instanceof Date ? o.updated_at.toISOString() : o.updated_at,
  };

  if (!authorized) {
    return { ...base, redacted: true };
  }

  return {
    ...base,
    branchId: o.branch_id,
    knownSubtotal: Number(o.known_subtotal),
    hasUnlistedRates: Boolean(o.has_unlisted_rates),
    ...(o.rejection_reason ? { rejectionReason: o.rejection_reason } : {}),
    redacted: false,
  };
}

export { renderNotificationTemplate };
