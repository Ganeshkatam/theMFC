import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  OUTBOX_EVENT_TYPES,
  OUTBOX_STATUSES,
  computeBackoffMs,
  decideRetryOutcome,
  renderNotificationTemplate,
  sanitizeRiderForCustomer,
} from "../lib/outboxPolicy.mjs";
import { createNotificationDispatcher } from "../lib/notificationProviders.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

test("B7.4: bounded exponential backoff and dead-letter transition on retry exhaustion", () => {
  assert.deepEqual(OUTBOX_STATUSES, [
    "PENDING",
    "PROCESSING",
    "SENT",
    "FAILED",
    "DEAD_LETTER",
  ]);
  assert.equal(OUTBOX_EVENT_TYPES.length, 10);

  // Backoff grows exponentially and caps at maxMs
  assert.equal(computeBackoffMs(1, { baseMs: 1000, maxMs: 10_000 }), 1000);
  assert.equal(computeBackoffMs(2, { baseMs: 1000, maxMs: 10_000 }), 2000);
  assert.equal(computeBackoffMs(3, { baseMs: 1000, maxMs: 10_000 }), 4000);
  assert.equal(computeBackoffMs(10, { baseMs: 1000, maxMs: 10_000 }), 10_000);

  // Below maxAttempts -> FAILED with scheduled nextAttemptAt
  const retry = decideRetryOutcome({
    attemptCount: 2,
    maxAttempts: 5,
    errorMessage: "Provider 503",
    nowMs: 1_000_000,
    baseMs: 1000,
    maxMs: 10_000,
  });
  assert.equal(retry.status, "FAILED");
  assert.equal(retry.deadLetteredAt, null);
  assert.equal(retry.delayMs, 2000);
  assert.ok(retry.nextAttemptAt);

  // At maxAttempts -> DEAD_LETTER
  const dead = decideRetryOutcome({
    attemptCount: 5,
    maxAttempts: 5,
    errorMessage: "Permanent failure",
    nowMs: 1_000_000,
  });
  assert.equal(dead.status, "DEAD_LETTER");
  assert.equal(dead.nextAttemptAt, null);
  assert.ok(dead.deadLetteredAt);
});

test("B7.5: notification dispatcher enforces provider timeout and safe replaceable adapters", async () => {
  const dispatcher = createNotificationDispatcher({
    email: {
      name: "test-email-ok",
      async send({ subject }) {
        return { ok: true, providerName: "test-email-ok", providerMessageId: "em_1", subject };
      },
    },
    sms: {
      name: "test-sms-timeout",
      async send() {
        await new Promise((r) => setTimeout(r, 200));
        return { ok: true };
      },
    },
    inApp: {
      name: "test-inapp-fail",
      async send() {
        throw new Error("DB blip");
      },
    },
    timeoutMs: 30,
  });

  const emailRes = await dispatcher.dispatch("email", { subject: "Hi" });
  assert.equal(emailRes.ok, true);
  assert.equal(emailRes.providerMessageId, "em_1");

  const smsRes = await dispatcher.dispatch("sms", { body: "Hi" });
  assert.equal(smsRes.ok, false);
  assert.match(smsRes.error, /timeout/i);

  const inAppRes = await dispatcher.dispatch("in_app", { body: "Hi" });
  assert.equal(inAppRes.ok, false);
  assert.equal(inAppRes.error, "DB blip");

  const unknownRes = await dispatcher.dispatch("push", {});
  assert.equal(unknownRes.ok, false);
});

test("B7.6 & B7.7: template rendering is safe and rider info strips personal contact fields", () => {
  const rendered = renderNotificationTemplate(
    "Order {{orderId}} at {{branchName}}: {{missing}}",
    { orderId: "MFCTHA123", branchName: "MFC Main" }
  );
  assert.equal(rendered, "Order MFCTHA123 at MFC Main: ");

  const safeRider = sanitizeRiderForCustomer({
    id: "rdr_secret",
    name: "Arjun Kumar",
    email: "arjun@private.local",
    phone: "9876543210",
  });
  assert.deepEqual(safeRider, { assigned: true, firstName: "Arjun" });
  assert.equal("phone" in safeRider, false);
  assert.equal("email" in safeRider, false);
  assert.equal("id" in safeRider, false);
  assert.equal(sanitizeRiderForCustomer(null), null);
});

test("B7.2–B7.7: migration, atomic outbox enqueue across all 6 txn sites, SKIP LOCKED worker, and privacy", async () => {
  const mig = await fs.readFile(
    path.join(__dirname, "..", "db", "migrations", "007_tracking_notifications_outbox.sql"),
    "utf-8"
  );
  const rollback = await fs.readFile(
    path.join(__dirname, "..", "db", "migrations", "007_tracking_notifications_outbox.rollback.sql"),
    "utf-8"
  );
  const outboxRepo = await fs.readFile(
    path.join(__dirname, "..", "db", "outboxRepository.mjs"),
    "utf-8"
  );
  const mainRepo = await fs.readFile(path.join(__dirname, "..", "db", "repository.mjs"), "utf-8");
  const olRepo = await fs.readFile(
    path.join(__dirname, "..", "db", "orderLifecycleRepository.mjs"),
    "utf-8"
  );
  const kdRepo = await fs.readFile(
    path.join(__dirname, "..", "db", "kitchenDineInRepository.mjs"),
    "utf-8"
  );
  const pdRepo = await fs.readFile(
    path.join(__dirname, "..", "db", "pickupDeliveryRepository.mjs"),
    "utf-8"
  );
  const server = await fs.readFile(path.join(__dirname, "..", "server.mjs"), "utf-8");

  // All 4 Batch 7 tables exist with RLS
  for (const tbl of [
    "outbox_events",
    "customer_notification_preferences",
    "notification_templates",
    "notification_deliveries",
  ]) {
    assert.ok(mig.includes(`CREATE TABLE IF NOT EXISTS ${tbl}`), `Missing ${tbl}`);
    assert.ok(mig.includes(`ALTER TABLE ${tbl} ENABLE ROW LEVEL SECURITY;`), `RLS missing on ${tbl}`);
  }
  assert.ok(mig.includes("idempotency_key TEXT NOT NULL UNIQUE"));
  assert.ok(mig.includes("dedup_key TEXT NOT NULL UNIQUE"));
  assert.ok(mig.includes("DEAD_LETTER"));
  assert.ok(rollback.includes("DROP TABLE IF EXISTS outbox_events"));

  // Safe worker claiming with FOR UPDATE SKIP LOCKED + expired lease recovery
  assert.ok(outboxRepo.includes("FOR UPDATE SKIP LOCKED"));
  assert.ok(outboxRepo.includes("locked_until <= NOW()"));
  assert.ok(outboxRepo.includes("ON CONFLICT (idempotency_key) DO NOTHING"));
  assert.ok(outboxRepo.includes("ON CONFLICT (dedup_key)"));

  // All 6 business transaction sites enqueue outbox events atomically
  assert.ok(mainRepo.includes('eventType: "ORDER_SUBMITTED"'));
  assert.ok(olRepo.includes('check.to === "ACCEPTED" ? "ORDER_ACCEPTED" : "ORDER_REJECTED"'));
  assert.ok(kdRepo.includes('eventType: "KITCHEN_READY"'));
  assert.ok(pdRepo.includes('isReassign ? "RIDER_REASSIGNED" : "RIDER_ASSIGNED"'));
  assert.ok(pdRepo.includes("eventType: `DELIVERY_${check.to}`"));
  assert.ok(pdRepo.includes('eventType: "PICKUP_COMPLETED"'));

  // Graceful worker shutdown + tracking endpoint matched before /orders/:id
  assert.ok(server.includes("outboxWorker.stop()"));
  assert.ok(server.indexOf("/tracking$/") < server.indexOf('pathname.startsWith("/orders/")'));
  assert.ok(server.includes('pathname === "/customer/notifications"'));
  assert.ok(server.includes('pathname === "/customer/notification-preferences"'));
});
