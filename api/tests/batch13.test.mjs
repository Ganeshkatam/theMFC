import assert from "node:assert/strict";
import fs from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { verifyStaticPrivilegeManifest } from "../scripts/verify-privileges.mjs";
import { createNotificationDispatcher } from "../lib/notificationProviders.mjs";
import { createResendEmailProvider } from "../lib/resendProvider.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

test("DEF-020: every SQL table matches privilege-manifest.json and migration 010 enforces role attributes", async () => {
  const summary = await verifyStaticPrivilegeManifest();
  assert.ok(summary.totalTables >= 50);
  assert.equal(summary.operationalCount, 41);
  assert.equal(summary.auditCount, 7);
  assert.equal(summary.migrationOnlyCount, 1);
  assert.equal(summary.nonDeletableCount, 1);
  assert.ok(summary.manifest.nonDeletableTables.includes("offer_redemptions"));
  assert.ok(!summary.manifest.operationalTables.includes("offer_redemptions"));
  assert.ok(summary.manifest.auditAppendOnlyTables.includes("audit_logs"));
  assert.ok(summary.manifest.auditAppendOnlyTables.includes("payment_events"));
  assert.ok(summary.manifest.migrationOnlyTables.includes("schema_migrations"));

  const mig010 = await fs.readFile(
    path.join(__dirname, "..", "db", "migrations", "010_runtime_role_governance.sql"),
    "utf-8"
  );
  assert.ok(mig010.includes("ALTER ROLE mfc_app_role NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS"));
  assert.ok(mig010.includes("ELSIF r.rolsuper OR r.rolcreatedb OR r.rolcreaterole OR r.rolinherit OR r.rolbypassrls"));
  assert.ok(mig010.includes("ALTER DEFAULT PRIVILEGES IN SCHEMA public"));
});

test("DEF-023 & DEF-025: Resend timeout terminates actual underlying HTTP request via AbortSignal", async () => {
  let serverReceivedRequest = false;
  let serverSawClientClose = false;
  let serverRes = null;

  const srv = http.createServer((req, res) => {
    serverReceivedRequest = true;
    serverRes = res;
    req.on("close", () => {
      if (!res.writableEnded) {
        serverSawClientClose = true;
      }
    });
    // Intentionally never respond so client timeout must terminate the HTTP request
  });

  await new Promise((resolve) => srv.listen(0, "127.0.0.1", resolve));
  const addr = srv.address();
  const apiUrl = `http://127.0.0.1:${addr.port}/emails`;

  try {
    const resend = createResendEmailProvider({
      apiKey: "re_test_key",
      from: "orders@mfc.example",
      apiUrl,
    });
    assert.equal(resend.supportsAbort, true);

    const dispatcher = createNotificationDispatcher({
      email: resend,
      timeoutMs: 300,
    });

    const res = await dispatcher.dispatch("email", {
      to: "cust@example.com",
      subject: "Slow real HTTP",
      body: "Test",
      idempotencyKey: "obx_real_http_abort:email",
    });

    // Give TCP FIN a moment to land on the local server
    await new Promise((r) => setTimeout(r, 80));

    assert.equal(serverReceivedRequest, true, "HTTP request must reach local server");
    assert.equal(res.ok, false);
    assert.equal(res.code, "PROVIDER_TIMEOUT");
    assert.equal(res.cancellable, true);
    assert.equal(
      serverSawClientClose,
      true,
      "Server must observe aborted/closed client request when timeout fires"
    );
    assert.equal(dispatcher.getStats().inFlight, 0, "Aborted fetch must settle and clear inFlight");
  } finally {
    if (serverRes && !serverRes.writableEnded) serverRes.destroy();
    await new Promise((resolve) => srv.close(resolve));
  }
});

test("DEF-025: non-cooperative provider timeout tracks leaked op and enforces maxInFlight backpressure", async () => {
  let rejectPending;
  const nonCoopProvider = {
    name: "non-cooperative-mock",
    // Intentionally omits supportsAbort and ignores signal
    send() {
      return new Promise((_, reject) => {
        rejectPending = reject;
      });
    },
  };

  const dispatcher = createNotificationDispatcher({
    email: nonCoopProvider,
    timeoutMs: 30,
    maxInFlight: 1,
  });

  const first = await dispatcher.dispatch("email", {
    to: "cust@example.com",
    subject: "Stuck",
    body: "Test",
  });
  assert.equal(first.ok, false);
  assert.equal(first.code, "PROVIDER_TIMEOUT");
  assert.equal(first.cancellable, false);
  assert.equal(dispatcher.getStats().inFlight, 1, "Unsettled non-coop op must stay counted");
  assert.equal(dispatcher.getStats().leakedTimeouts, 1);

  const second = await dispatcher.dispatch("email", {
    to: "cust@example.com",
    subject: "Blocked by backpressure",
    body: "Test",
  });
  assert.equal(second.ok, false);
  assert.equal(second.code, "TOO_MANY_INFLIGHT", "Must reject unbounded concurrent calls");

  // Reject the leaked promise late — must decrement inFlight and NOT cause unhandledRejection
  rejectPending(new Error("late failure after timeout"));
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(dispatcher.getStats().inFlight, 0, "inFlight must drain once underlying op settles");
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
