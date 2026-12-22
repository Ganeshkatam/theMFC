import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { verifyStaticPrivilegeManifest } from "../scripts/verify-privileges.mjs";
import { createNotificationDispatcher } from "../lib/notificationProviders.mjs";
import { createResendEmailProvider } from "../lib/resendProvider.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

test("DEF-020: every SQL table matches privilege-manifest.json and migration 010 enforces role attributes", async () => {
  const summary = await verifyStaticPrivilegeManifest();
  assert.ok(summary.totalTables >= 38);
  assert.equal(summary.auditCount, 5);

  const mig010 = await fs.readFile(
    path.join(__dirname, "..", "db", "migrations", "010_runtime_role_governance.sql"),
    "utf-8"
  );
  assert.ok(mig010.includes("ALTER ROLE mfc_app_role NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS"));
  assert.ok(mig010.includes("ALTER DEFAULT PRIVILEGES IN SCHEMA public"));
});

test("DEF-023: provider timeout genuinely cancels fetch via AbortSignal", async () => {
  let aborted = false;
  let signalReceived = false;

  const resend = createResendEmailProvider({
    apiKey: "re_test_key",
    from: "orders@mfc.example",
    fetchImpl: async (_url, opts) => {
      signalReceived = opts.signal instanceof AbortSignal;
      return new Promise((_, reject) => {
        opts.signal.addEventListener("abort", () => {
          aborted = true;
          const err = new Error("Request aborted");
          err.name = "AbortError";
          reject(err);
        });
      });
    },
  });

  const dispatcher = createNotificationDispatcher({
    email: resend,
    timeoutMs: 40,
  });

  const res = await dispatcher.dispatch("email", {
    to: "cust@example.com",
    subject: "Slow",
    body: "Test",
    idempotencyKey: "obx_timeout:email",
  });

  assert.equal(signalReceived, true, "AbortSignal must be forwarded into fetch()");
  assert.equal(aborted, true, "Timed-out request must be aborted via AbortController");
  assert.equal(res.ok, false);
  assert.match(res.error, /timeout/i);
});

test("DEF-022: outbox worker exposes lease heartbeat and smaller default batch size", async () => {
  const worker = await fs.readFile(
    path.join(__dirname, "..", "lib", "outboxWorker.mjs"),
    "utf-8"
  );
  assert.ok(worker.includes("batchSize = 5"));
  assert.ok(worker.includes("leaseRenewFn"));
  assert.ok(worker.includes("outbox_lease_lost"));
  assert.ok(worker.includes("clearInterval(heartbeat)"));
});
