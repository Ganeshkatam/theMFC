import crypto from "node:crypto";
import { getPool } from "../db/client.mjs";
import {
  claimOutboxEvents,
  getActiveTemplatesForEvent,
  getCustomerNotificationPreferences,
  markOutboxRetryOrDeadLetter,
  markOutboxSent,
  recordNotificationDeliveryAttempt,
  renewOutboxLease,
  renderNotificationTemplate,
  wasDeliveryKeyAlreadySent,
  wasNotificationAlreadySent,
} from "../db/outboxRepository.mjs";
import { defaultDispatcher } from "./notificationProviders.mjs";
import { getEmailIdentity } from "./emailIdentities.mjs";
import { renderOrderEmail } from "./emailTemplates.mjs";
import { createFcmPushProvider, sanitizeFcmError } from "./fcmProvider.mjs";
import {
  deactivatePushTokenValue,
  listActiveRiderDeviceTokens,
} from "../db/riderAuthRepository.mjs";
import {
  deactivateCustomerPushTokenValue,
  listActiveCustomerDeviceTokens,
} from "../db/customerRepository.mjs";

const defaultFcmProvider = createFcmPushProvider();

function getFcmTimeoutMs() {
  const n = Number(process.env.FCM_TIMEOUT_MS || 5_000);
  if (!Number.isFinite(n)) return 5_000;
  return Math.max(1_000, Math.min(15_000, Math.round(n)));
}

export function hashPushToken(token) {
  return crypto.createHash("sha256").update(String(token || "")).digest("hex").slice(0, 16);
}

function resolveOrderIdForEvent(ev) {
  if (ev.payload?.orderId) return String(ev.payload.orderId);
  if (ev.aggregateType === "order" && ev.aggregateId) return String(ev.aggregateId);
  return "";
}

const CUSTOMER_PUSH_COPY = {
  ORDER_SUBMITTED: {
    title: "Order Received",
    body: (id) => `Your order ${id} was submitted and is awaiting branch review.`,
  },
  ORDER_ACCEPTED: {
    title: "Order Accepted",
    body: (id) => `Great news! Your order ${id} has been accepted by the branch.`,
  },
  ORDER_REJECTED: {
    title: "Order Update",
    body: (id) => `Your order ${id} could not be fulfilled. Tap to see details.`,
  },
  KITCHEN_READY: {
    title: "Order Ready",
    body: (id) => `Your order ${id} is freshly prepared and ready!`,
  },
  RIDER_ASSIGNED: {
    title: "Delivery Partner Assigned",
    body: (id) => `A delivery partner has been assigned to order ${id}.`,
  },
  RIDER_REASSIGNED: {
    title: "Delivery Partner Updated",
    body: (id) => `Your delivery partner for order ${id} has been updated.`,
  },
  DELIVERY_PICKED_UP: {
    title: "Out for Delivery",
    body: (id) => `Your order ${id} has been picked up and is on the way.`,
  },
  DELIVERY_DELIVERED: {
    title: "Order Delivered",
    body: (id) => `Your order ${id} has been delivered. Enjoy your meal!`,
  },
  DELIVERY_OTP_REMINDER: {
    title: "Delivery OTP Ready",
    body: (id) => `Your delivery partner is ready to hand over order ${id}. Open your order page to share the 6-digit OTP.`,
  },
  PICKUP_COMPLETED: {
    title: "Order Picked Up",
    body: (id) => `Your pickup order ${id} has been handed over. Thank you!`,
  },
};

export function isNotificationTopicEnabled(eventType, prefs) {
  if (!prefs) return false;
  const type = String(eventType || "").toUpperCase();
  if (type.includes("PROMO") || type.includes("OFFER") || type.includes("CAMPAIGN")) {
    return prefs.promotionalOffersEnabled === true;
  }
  if (type.includes("RESERVATION")) {
    return prefs.reservationUpdatesEnabled !== false;
  }
  // Order, delivery, pickup, and payment lifecycle updates
  return prefs.orderUpdatesEnabled !== false;
}

export async function dispatchCustomerPushForEvent(
  ev,
  {
    fcmProvider = defaultFcmProvider,
    getPrefsFn = getCustomerNotificationPreferences,
    listTokensFn = listActiveCustomerDeviceTokens,
    deactivateTokenFn = deactivateCustomerPushTokenValue,
    wasKeySentFn = wasDeliveryKeyAlreadySent,
    recordAttemptFn = recordNotificationDeliveryAttempt,
    storefrontUrl = process.env.STOREFRONT_URL || "https://mfc.grkone.in",
    timeoutMs = getFcmTimeoutMs(),
  } = {}
) {
  const summary = {
    sent: 0,
    skipped: 0,
    failed: 0,
    retryableFailures: 0,
    unregisteredDeactivated: 0,
    errors: [],
  };
  const copy = CUSTOMER_PUSH_COPY[ev.eventType];
  if (!ev.customerId || !copy) return summary;

  try {
    const prefs = await getPrefsFn(ev.customerId);
    // DB-GAP-005: pushEnabled is independent of inAppEnabled
    if (!prefs?.pushEnabled || !isNotificationTopicEnabled(ev.eventType, prefs)) return summary;

    const tokens = await listTokensFn(ev.customerId);
    if (!tokens || tokens.length === 0) return summary;

    const orderId = resolveOrderIdForEvent(ev);
    const base = String(storefrontUrl || "https://mfc.grkone.in").replace(/\/+$/, "");
    const link = orderId ? `${base}/orders/${encodeURIComponent(orderId)}` : `${base}/account`;
    const title = copy.title;
    const body = copy.body(orderId || "MFC");

    for (const row of tokens) {
      const tokenHash = hashPushToken(row.token);
      const dedupKey = `${ev.id}:push_customer:${tokenHash}`;
      if (await wasKeySentFn(dedupKey)) {
        summary.skipped += 1;
        continue;
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      let pushRes;
      try {
        pushRes = await fcmProvider.send({
          token: row.token,
          platform: row.platform || "web",
          title,
          body,
          data: { eventType: ev.eventType, ...(orderId ? { orderId } : {}), url: link },
          link,
          signal: controller.signal,
        });
      } catch (sendErr) {
        pushRes = {
          ok: false,
          retryable: true,
          unregistered: false,
          providerName: fcmProvider.name || "fcm-http-v1",
          error: sanitizeFcmError(sendErr?.message || "FCM send exception"),
        };
      } finally {
        clearTimeout(timer);
      }

      const safeError = pushRes.ok ? null : sanitizeFcmError(pushRes.error || "FCM send failed");
      await recordAttemptFn({
        outboxEventId: ev.id,
        customerId: ev.customerId,
        orderId: orderId || null,
        channel: "push",
        dedupKey,
        templateKey: ev.eventType,
        subject: title,
        body,
        status: pushRes.ok ? (pushRes.skipped ? "SKIPPED" : "SENT") : "FAILED",
        providerName: pushRes.providerName || "fcm-http-v1",
        providerMessageId: pushRes.providerMessageId ?? null,
        errorMessage: safeError,
      });

      if (pushRes.ok) {
        if (pushRes.skipped) summary.skipped += 1;
        else summary.sent += 1;
      } else if (pushRes.unregistered) {
        summary.unregisteredDeactivated += 1;
        await deactivateTokenFn(row.token);
      } else {
        summary.failed += 1;
        if (pushRes.retryable) {
          summary.retryableFailures += 1;
          summary.errors.push(`customer_push(${tokenHash}): ${safeError}`);
        }
        logWorker("error", "customer_fcm_failed", {
          eventId: ev.id,
          eventType: ev.eventType,
          tokenHash,
          retryable: Boolean(pushRes.retryable),
          errorCode: pushRes.errorCode || null,
          error: safeError,
        });
      }
    }
  } catch (err) {
    const safeError = sanitizeFcmError(err instanceof Error ? err.message : "Customer FCM dispatch error");
    summary.failed += 1;
    summary.retryableFailures += 1;
    summary.errors.push(`customer_push: ${safeError}`);
    logWorker("error", "customer_fcm_exception", {
      eventId: ev.id,
      error: safeError,
    });
  }
  return summary;
}

function logWorker(level, event, meta = {}) {
  const line = JSON.stringify({
    ts: new Date().toISOString(),
    level,
    component: "outbox-worker",
    event,
    ...meta,
  });
  if (level === "error") console.error(line);
  else console.log(line);
}

export async function dispatchRiderPushForEvent(ev, fcmProviderOrOpts = defaultFcmProvider) {
  const isOpts =
    fcmProviderOrOpts &&
    typeof fcmProviderOrOpts === "object" &&
    typeof fcmProviderOrOpts.send !== "function";
  const {
    fcmProvider = defaultFcmProvider,
    getDeliveryFn = async (deliveryId) => {
      const pool = getPool();
      const dRes = await pool.query(
        `SELECT current_rider_id, order_id, branch_id FROM deliveries WHERE id = $1 LIMIT 1`,
        [deliveryId]
      );
      return dRes.rows[0] || null;
    },
    listTokensFn = listActiveRiderDeviceTokens,
    deactivateTokenFn = deactivatePushTokenValue,
    wasKeySentFn = wasDeliveryKeyAlreadySent,
    recordAttemptFn = recordNotificationDeliveryAttempt,
    timeoutMs = getFcmTimeoutMs(),
  } = isOpts ? fcmProviderOrOpts : { fcmProvider: fcmProviderOrOpts };

  const summary = {
    sent: 0,
    skipped: 0,
    staleSkipped: false,
    failed: 0,
    retryableFailures: 0,
    unregisteredDeactivated: 0,
    errors: [],
  };

  if (ev.eventType !== "RIDER_ASSIGNED" && ev.eventType !== "RIDER_REASSIGNED") {
    return summary;
  }

  try {
    const deliveryId = String(ev.payload?.deliveryId || ev.aggregateId || "");
    if (!deliveryId) return summary;

    const delivery = await getDeliveryFn(deliveryId);
    if (!delivery || !delivery.current_rider_id) {
      summary.skipped += 1;
      return summary;
    }

    // Prevent stale assignment event from double-notifying a newly reassigned rider.
    if (ev.payload?.riderId && delivery.current_rider_id !== ev.payload.riderId) {
      summary.staleSkipped = true;
      summary.skipped += 1;
      return summary;
    }

    const riderId = delivery.current_rider_id;
    const branchId = delivery.branch_id || ev.branchId || null;
    const orderId = String(delivery.order_id || ev.payload?.orderId || "");
    const tokens = await listTokensFn(riderId, branchId);
    if (!tokens || tokens.length === 0) return summary;

    const title =
      ev.eventType === "RIDER_REASSIGNED" ? "Delivery Updated" : "New Delivery Assigned";
    const body = orderId
      ? `Order ${orderId} is assigned to you. Tap to view details.`
      : "A delivery is assigned to you. Tap to view details.";

    for (const row of tokens) {
      const tokenHash = hashPushToken(row.token);
      const dedupKey = `${ev.id}:push_rider:${tokenHash}`;
      if (await wasKeySentFn(dedupKey)) {
        summary.skipped += 1;
        continue;
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      let pushRes;
      try {
        pushRes = await fcmProvider.send({
          token: row.token,
          platform: row.platform || "android",
          title,
          body,
          data: { eventType: ev.eventType, deliveryId, orderId },
          signal: controller.signal,
        });
      } catch (sendErr) {
        pushRes = {
          ok: false,
          retryable: true,
          unregistered: false,
          providerName: fcmProvider.name || "fcm-http-v1",
          error: sanitizeFcmError(sendErr?.message || "FCM send exception"),
        };
      } finally {
        clearTimeout(timer);
      }

      const safeError = pushRes.ok ? null : sanitizeFcmError(pushRes.error || "FCM send failed");
      await recordAttemptFn({
        outboxEventId: ev.id,
        customerId: null,
        orderId: orderId || null,
        channel: "push",
        dedupKey,
        templateKey: ev.eventType,
        subject: title,
        body,
        status: pushRes.ok ? (pushRes.skipped ? "SKIPPED" : "SENT") : "FAILED",
        providerName: pushRes.providerName || "fcm-http-v1",
        providerMessageId: pushRes.providerMessageId ?? null,
        errorMessage: safeError,
      });

      if (pushRes.ok) {
        if (pushRes.skipped) summary.skipped += 1;
        else summary.sent += 1;
      } else if (pushRes.unregistered) {
        summary.unregisteredDeactivated += 1;
        await deactivateTokenFn(row.token);
      } else {
        summary.failed += 1;
        if (pushRes.retryable) {
          summary.retryableFailures += 1;
          summary.errors.push(`rider_push(${tokenHash}): ${safeError}`);
        }
        logWorker("error", "rider_fcm_failed", {
          eventId: ev.id,
          deliveryId,
          riderId,
          tokenHash,
          retryable: Boolean(pushRes.retryable),
          errorCode: pushRes.errorCode || null,
          error: safeError,
        });
      }
    }
  } catch (err) {
    const safeError = sanitizeFcmError(err instanceof Error ? err.message : "FCM dispatch error");
    summary.failed += 1;
    summary.retryableFailures += 1;
    summary.errors.push(`rider_push: ${safeError}`);
    logWorker("error", "rider_fcm_exception", {
      eventId: ev.id,
      error: safeError,
    });
  }
  return summary;
}

/**
 * Processes a single claimed outbox event outside any business transaction.
 * Deduplicates notifications per (outboxEventId, channel) so retries never resend already-sent channels.
 */
export async function processClaimedEvent(ev, dispatcher = defaultDispatcher) {
  const templates = await getActiveTemplatesForEvent(ev.eventType);
  let dispatched = 0;
  const failures = [];

  if (templates.length > 0) {
    const prefs = ev.customerId
      ? await getCustomerNotificationPreferences(ev.customerId)
      : { emailEnabled: false, smsEnabled: false, inAppEnabled: false };

    const topicAllowed = isNotificationTopicEnabled(ev.eventType, prefs);

    let recipientEmail = null;
    if (topicAllowed && ev.customerId && prefs.emailEnabled) {
      const pool = getPool();
      const cRes = await pool.query("SELECT email FROM customers WHERE id = $1 LIMIT 1", [
        ev.customerId,
      ]);
      recipientEmail = cRes.rows[0]?.email ?? null;
    }

    for (const tpl of templates) {
      if (!topicAllowed) break;
      const channelAllowed =
        (tpl.channel === "email" && prefs.emailEnabled) ||
        (tpl.channel === "sms" && prefs.smsEnabled) ||
        (tpl.channel === "in_app" && prefs.inAppEnabled);

      if (!channelAllowed) {
        continue;
      }

      if (await wasNotificationAlreadySent(ev.id, tpl.channel)) {
        continue;
      }

      const vars = {
        orderId: ev.payload?.orderId || ev.aggregateId,
        branchName: ev.payload?.branchName || ev.branchId || "MFC",
        reason: ev.payload?.reason || "",
      };
      const subject = tpl.subjectTemplate
        ? renderNotificationTemplate(tpl.subjectTemplate, vars)
        : null;
      const body = renderNotificationTemplate(tpl.bodyTemplate, vars);
      const support = getEmailIdentity("support");
      const html =
        tpl.channel === "email"
          ? renderOrderEmail({
              eventType: ev.eventType,
              orderId: vars.orderId,
              branchName: vars.branchName,
              subject,
              message: body,
              reason: vars.reason,
            })
          : undefined;

      const res = await dispatcher.dispatch(tpl.channel, {
        to: tpl.channel === "email" ? recipientEmail : ev.customerId,
        subject,
        body,
        html,
        replyTo: tpl.channel === "email" ? support.address : undefined,
        eventType: ev.eventType,
        orderId: vars.orderId,
        idempotencyKey: `${ev.id}:${tpl.channel}`,
      });

      await recordNotificationDeliveryAttempt({
        outboxEventId: ev.id,
        customerId: ev.customerId,
        orderId: ev.payload?.orderId || null,
        channel: tpl.channel,
        templateKey: tpl.templateKey,
        subject,
        body,
        status: res.ok ? (res.skipped ? "SKIPPED" : "SENT") : "FAILED",
        providerName: res.providerName,
        providerMessageId: res.providerMessageId,
        errorMessage: res.error,
      });

      if (res.ok) dispatched += 1;
      else failures.push(`${tpl.channel}: ${res.error}`);
    }
  }

  if (failures.length > 0) {
    return { ok: false, dispatched, error: failures.join("; ") };
  }

  // Always run rider & customer FCM pushes even if there are no customer email/in-app templates
  const [riderPush, customerPush] = await Promise.all([
    dispatchRiderPushForEvent(ev),
    dispatchCustomerPushForEvent(ev),
  ]);
  dispatched += riderPush.sent + customerPush.sent;
  const retryableErrors = [...riderPush.errors, ...customerPush.errors];
  if (retryableErrors.length > 0) {
    return { ok: false, dispatched, error: retryableErrors.join("; ") };
  }

  return { ok: true, dispatched };
}

export async function processOutboxBatch({
  workerId = `wkr_${crypto.randomBytes(4).toString("hex")}`,
  dispatcher = defaultDispatcher,
  batchSize = 5,
  leaseMs = 30_000,
  leaseRenewFn = renewOutboxLease,
  processEventFn = processClaimedEvent,
} = {}) {
  const events = await claimOutboxEvents({ workerId, batchSize, leaseMs });
  let sent = 0;
  let failed = 0;
  let deadLettered = 0;
  let leaseLost = 0;
  const heartbeatEveryMs = Math.max(250, Math.floor(leaseMs / 3));

  for (const ev of events) {
    let heartbeatActive = true;
    const heartbeat = setInterval(() => {
      if (!heartbeatActive) return;
      void leaseRenewFn({ eventId: ev.id, workerId, leaseMs }).catch((err) => {
        logWorker("error", "outbox_lease_renew_failed", {
          workerId,
          eventId: ev.id,
          error: err instanceof Error ? err.message : "Lease renew failed",
        });
      });
    }, heartbeatEveryMs);
    heartbeat.unref?.();

    try {
      const res = await processEventFn(ev, dispatcher);
      if (res.ok) {
        const marked = await markOutboxSent({ eventId: ev.id, workerId });
        if (marked) {
          sent += 1;
        } else {
          leaseLost += 1;
          logWorker("error", "outbox_lease_lost", {
            workerId,
            eventId: ev.id,
            action: "mark_sent",
          });
        }
      } else {
        const updated = await markOutboxRetryOrDeadLetter({
          eventId: ev.id,
          workerId,
          attemptCount: ev.attemptCount,
          maxAttempts: ev.maxAttempts,
          errorMessage: res.error,
        });
        if (!updated.updated) {
          leaseLost += 1;
          logWorker("error", "outbox_lease_lost", {
            workerId,
            eventId: ev.id,
            action: "mark_retry",
          });
        } else if (updated.outcome.status === "DEAD_LETTER") {
          deadLettered += 1;
          logWorker("error", "outbox_dead_letter", {
            workerId,
            eventId: ev.id,
            eventType: ev.eventType,
            attempts: ev.attemptCount,
            error: res.error,
          });
        } else {
          failed += 1;
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Worker exception";
      const updated = await markOutboxRetryOrDeadLetter({
        eventId: ev.id,
        workerId,
        attemptCount: ev.attemptCount,
        maxAttempts: ev.maxAttempts,
        errorMessage: msg,
      });
      if (!updated.updated) {
        leaseLost += 1;
        logWorker("error", "outbox_lease_lost", {
          workerId,
          eventId: ev.id,
          action: "mark_error",
        });
      } else if (updated.outcome.status === "DEAD_LETTER") {
        deadLettered += 1;
      } else {
        failed += 1;
      }
      logWorker("error", "outbox_processing_error", {
        workerId,
        eventId: ev.id,
        error: msg,
      });
    } finally {
      heartbeatActive = false;
      clearInterval(heartbeat);
    }
  }

  return { claimed: events.length, sent, failed, deadLettered, leaseLost };
}

export function startOutboxWorker({
  intervalMs = Number(process.env.OUTBOX_POLL_INTERVAL_MS || 10_000),
  batchSize = 5,
  leaseMs = 30_000,
  dispatcher = defaultDispatcher,
} = {}) {
  const workerId = `mfc-outbox-${process.pid}-${crypto.randomBytes(3).toString("hex")}`;
  let stopped = false;
  let activeRun = null;

  async function tick() {
    if (stopped || activeRun) return;
    activeRun = processOutboxBatch({ workerId, dispatcher, batchSize, leaseMs })
      .then((res) => {
        if (res.claimed > 0) {
          logWorker("info", "outbox_batch_processed", { workerId, ...res });
        }
      })
      .catch((err) => {
        logWorker("error", "outbox_tick_failed", {
          workerId,
          error: err instanceof Error ? err.message : "Tick failed",
        });
      })
      .finally(() => {
        activeRun = null;
      });
    await activeRun;
  }

  const timer = setInterval(() => {
    void tick();
  }, Math.max(1000, intervalMs));
  timer.unref();

  logWorker("info", "outbox_worker_started", { workerId, intervalMs });

  return {
    workerId,
    async stop() {
      stopped = true;
      clearInterval(timer);
      if (activeRun) {
        await activeRun;
      }
      logWorker("info", "outbox_worker_stopped", { workerId });
    },
  };
}
