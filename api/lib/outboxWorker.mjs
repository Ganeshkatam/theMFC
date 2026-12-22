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
  wasNotificationAlreadySent,
} from "../db/outboxRepository.mjs";
import { defaultDispatcher } from "./notificationProviders.mjs";
import { getEmailIdentity } from "./emailIdentities.mjs";
import { renderOrderEmail } from "./emailTemplates.mjs";
import { createFcmPushProvider } from "./fcmProvider.mjs";
import {
  deactivatePushTokenValue,
  listActiveRiderDeviceTokens,
} from "../db/riderAuthRepository.mjs";
import {
  deactivateCustomerPushTokenValue,
  listActiveCustomerDeviceTokens,
} from "../db/customerRepository.mjs";

const defaultFcmProvider = createFcmPushProvider();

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
  PICKUP_COMPLETED: {
    title: "Order Picked Up",
    body: (id) => `Your pickup order ${id} has been handed over. Thank you!`,
  },
};

export async function dispatchCustomerPushForEvent(
  ev,
  {
    fcmProvider = defaultFcmProvider,
    getPrefsFn = getCustomerNotificationPreferences,
    listTokensFn = listActiveCustomerDeviceTokens,
    deactivateTokenFn = deactivateCustomerPushTokenValue,
    storefrontUrl = process.env.STOREFRONT_URL || "https://mfc.grkone.in",
  } = {}
) {
  const copy = CUSTOMER_PUSH_COPY[ev.eventType];
  if (!ev.customerId || !copy) return 0;

  let sent = 0;
  try {
    const prefs = await getPrefsFn(ev.customerId);
    if (!prefs?.inAppEnabled) return 0;

    const tokens = await listTokensFn(ev.customerId);
    if (!tokens || tokens.length === 0) return 0;

    const orderId = String(ev.payload?.orderId || ev.aggregateId || "");
    const base = String(storefrontUrl || "https://mfc.grkone.in").replace(/\/+$/, "");
    const link = orderId ? `${base}/orders/${encodeURIComponent(orderId)}` : `${base}/account`;

    for (const row of tokens) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5_000);
      try {
        const pushRes = await fcmProvider.send({
          token: row.token,
          platform: row.platform || "web",
          title: copy.title,
          body: copy.body(orderId || "MFC"),
          data: { eventType: ev.eventType, orderId, url: link },
          link,
          signal: controller.signal,
        });
        if (pushRes.ok && !pushRes.skipped) {
          sent += 1;
        } else if (!pushRes.ok && pushRes.unregistered) {
          await deactivateTokenFn(row.token);
        } else if (!pushRes.ok) {
          logWorker("error", "customer_fcm_failed", {
            eventId: ev.id,
            eventType: ev.eventType,
            error: pushRes.error,
          });
        }
      } finally {
        clearTimeout(timer);
      }
    }
  } catch (err) {
    logWorker("error", "customer_fcm_exception", {
      eventId: ev.id,
      error: err instanceof Error ? err.message : "Customer FCM dispatch error",
    });
  }
  return sent;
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

export async function dispatchRiderPushForEvent(ev, fcmProvider = defaultFcmProvider) {
  if (ev.eventType !== "RIDER_ASSIGNED" && ev.eventType !== "RIDER_REASSIGNED") {
    return 0;
  }
  let sent = 0;
  try {
    const deliveryId = ev.payload?.deliveryId || ev.aggregateId;
    const pool = getPool();
    const dRes = await pool.query(
      `SELECT current_rider_id, order_id FROM deliveries WHERE id = $1 LIMIT 1`,
      [deliveryId]
    );
    const riderId = dRes.rows[0]?.current_rider_id;
    const orderId = dRes.rows[0]?.order_id || ev.payload?.orderId || "";
    if (riderId) {
      const tokens = await listActiveRiderDeviceTokens(riderId);
      for (const row of tokens) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 5_000);
        try {
          const pushRes = await fcmProvider.send({
            token: row.token,
            title:
              ev.eventType === "RIDER_REASSIGNED" ? "Delivery Updated" : "New Delivery Assigned",
            body: `Order ${orderId} is assigned to you. Tap to view details.`,
            data: { eventType: ev.eventType, deliveryId, orderId },
            signal: controller.signal,
          });
          if (pushRes.ok && !pushRes.skipped) {
            sent += 1;
          } else if (!pushRes.ok && pushRes.unregistered) {
            await deactivatePushTokenValue(row.token);
          } else if (!pushRes.ok) {
            logWorker("error", "rider_fcm_failed", {
              deliveryId,
              riderId,
              error: pushRes.error,
            });
          }
        } finally {
          clearTimeout(timer);
        }
      }
    }
  } catch (err) {
    logWorker("error", "rider_fcm_exception", {
      eventId: ev.id,
      error: err instanceof Error ? err.message : "FCM dispatch error",
    });
  }
  return sent;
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

    let recipientEmail = null;
    if (ev.customerId && prefs.emailEnabled) {
      const pool = getPool();
      const cRes = await pool.query("SELECT email FROM customers WHERE id = $1 LIMIT 1", [
        ev.customerId,
      ]);
      recipientEmail = cRes.rows[0]?.email ?? null;
    }

    for (const tpl of templates) {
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
  await dispatchRiderPushForEvent(ev);
  await dispatchCustomerPushForEvent(ev);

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
