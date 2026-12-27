import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  classifyFcmError,
  createFcmPushProvider,
  getFcmConfig,
  sanitizeFcmError,
} from "../lib/fcmProvider.mjs";
import {
  dispatchCustomerPushForEvent,
  dispatchRiderPushForEvent,
  hashPushToken,
} from "../lib/outboxWorker.mjs";
import { verifyStaticPrivilegeManifest } from "../scripts/verify-privileges.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const API_DIR = path.join(__dirname, "..");

const TEST_RSA = crypto.generateKeyPairSync("rsa", {
  modulusLength: 2048,
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
  publicKeyEncoding: { type: "spki", format: "pem" },
});

test("FCM provider skips safely when unconfigured or config is malformed (FCM-004)", async () => {
  assert.equal(getFcmConfig({}).configured, false);
  assert.equal(
    getFcmConfig({
      FCM_PROJECT_ID: "proj",
      FCM_CLIENT_EMAIL: "not-an-email",
      FCM_PRIVATE_KEY: TEST_RSA.privateKey,
    }).configured,
    false
  );
  assert.equal(
    getFcmConfig({
      FCM_PROJECT_ID: "proj",
      FCM_CLIENT_EMAIL: "fcm@proj.iam.gserviceaccount.com",
      FCM_PRIVATE_KEY: "not-a-pem-key",
    }).configured,
    false
  );
  assert.equal(
    getFcmConfig({ FCM_SERVICE_ACCOUNT_JSON: "{broken" }).configured,
    false
  );

  const provider = createFcmPushProvider({ config: getFcmConfig({}) });
  const res = await provider.send({ token: "dev_tok_1234567890", title: "Hi", body: "Order" });
  assert.equal(res.ok, true);
  assert.equal(res.skipped, true);
});

test("sanitizeFcmError redacts credentials, OAuth tokens, PEM blocks, and device tokens (FCM-004)", () => {
  const sampleToken = "eJk9_abc1234567890XYZ_abcdefghijklmnopqrstuvwxyz:APA91bHun4MxP5egoKMwt2KZFBaFUH";
  const dirty = `Bearer ya29.secret_oauth_token failed for ${sampleToken} -----BEGIN PRIVATE KEY-----\nMIIEvQ\n-----END PRIVATE KEY-----`;
  const clean = sanitizeFcmError(dirty);
  assert.ok(!clean.includes("ya29."));
  assert.ok(!clean.includes("secret_oauth_token"));
  assert.ok(!clean.includes(sampleToken));
  assert.ok(!clean.includes("MIIEvQ"));
  assert.ok(!clean.includes("BEGIN PRIVATE KEY"));
  assert.ok(clean.length <= 240);
});

test("classifyFcmError distinguishes unregistered, retryable, and permanent failures (FCM-002)", () => {
  assert.deepEqual(
    classifyFcmError({ httpStatus: 404, errorCode: "NOT_FOUND", message: "" }),
    { unregistered: true, retryable: false, errorCode: "NOT_FOUND" }
  );
  assert.deepEqual(
    classifyFcmError({ httpStatus: 400, errorCode: "INVALID_ARGUMENT", message: "The registration token is not a valid FCM registration token" }),
    { unregistered: true, retryable: false, errorCode: "INVALID_ARGUMENT" }
  );
  assert.deepEqual(
    classifyFcmError({ httpStatus: 400, errorCode: "INVALID_ARGUMENT", message: "Invalid notification payload field" }),
    { unregistered: false, retryable: false, errorCode: "INVALID_ARGUMENT" }
  );
  assert.deepEqual(
    classifyFcmError({ httpStatus: 401, errorCode: "UNAUTHENTICATED", message: "" }),
    { unregistered: false, retryable: true, errorCode: "UNAUTHENTICATED" }
  );
  assert.deepEqual(
    classifyFcmError({ httpStatus: 429, errorCode: "QUOTA_EXCEEDED", message: "" }),
    { unregistered: false, retryable: true, errorCode: "QUOTA_EXCEEDED" }
  );
  assert.deepEqual(
    classifyFcmError({ httpStatus: 503, errorCode: "UNAVAILABLE", message: "" }),
    { unregistered: false, retryable: true, errorCode: "UNAVAILABLE" }
  );
  assert.deepEqual(
    classifyFcmError({ httpStatus: 403, errorCode: "SENDER_ID_MISMATCH", message: "" }),
    { unregistered: false, retryable: false, errorCode: "SENDER_ID_MISMATCH" }
  );
});

test("FCM HTTP v1 provider uses single-flight OAuth, invalidates on 401, forwards AbortSignal, and handles errors safely (FCM-002, FCM-004, FCM-006)", async () => {
  let oauthCalls = 0;
  let fcmStatus = 200;
  let fcmBody = { name: "projects/mfc-test/messages/123" };
  const seenSignals = [];
  let failNetwork = false;

  const mockFetch = async (url, opts) => {
    if (url.includes("oauth2.googleapis.com")) {
      oauthCalls += 1;
      await new Promise((r) => setTimeout(r, 15));
      return {
        ok: true,
        status: 200,
        async json() {
          return { access_token: `ya29.tok_${oauthCalls}`, expires_in: 3600 };
        },
      };
    }
    seenSignals.push(opts.signal);
    if (failNetwork) {
      throw new Error("Socket hang up with token fcm_secret_token_abcdefghijklmnopqrstuvwxyz123456");
    }
    return {
      ok: fcmStatus < 400,
      status: fcmStatus,
      async json() {
        return fcmBody;
      },
    };
  };

  const provider = createFcmPushProvider({
    config: {
      configured: true,
      projectId: "mfc-test",
      clientEmail: "fcm@mfc-test.iam.gserviceaccount.com",
      privateKey: TEST_RSA.privateKey,
    },
    fetchImpl: mockFetch,
  });

  // Concurrent cold sends share a single OAuth2 token refresh
  const ctrl = new AbortController();
  const [r1, r2] = await Promise.all([
    provider.send({
      token: "fcm_token_abc1234567890",
      platform: "android",
      title: "New Delivery Assigned",
      body: "Order T-001",
      data: { orderId: "T-001", deliveryId: "del_1" },
      signal: ctrl.signal,
    }),
    provider.send({
      token: "web_token_abc1234567890",
      platform: "web",
      title: "Order Accepted",
      body: "Order T-001",
      link: "https://mfc.grkone.in/orders/T-001",
    }),
  ]);
  assert.equal(oauthCalls, 1, "Single-flight OAuth refresh must deduplicate concurrent cold sends");
  assert.equal(r1.ok, true);
  assert.equal(r2.ok, true);
  assert.ok(seenSignals.includes(ctrl.signal));

  // HTTP 401 invalidates cached OAuth2 token and marks retryable
  fcmStatus = 401;
  fcmBody = { error: { status: "UNAUTHENTICATED", message: "Invalid access token" } };
  const authErr = await provider.send({ token: "fcm_token_abc1234567890", title: "T", body: "B" });
  assert.equal(authErr.ok, false);
  assert.equal(authErr.retryable, true);

  // Next send must request a fresh OAuth2 token
  fcmStatus = 200;
  fcmBody = { name: "projects/mfc-test/messages/456" };
  const recovered = await provider.send({ token: "fcm_token_abc1234567890", title: "T", body: "B" });
  assert.equal(recovered.ok, true);
  assert.equal(oauthCalls, 2, "401 must invalidate cached token so next send refreshes");

  // Network exception returns structured retryable error with redacted token
  failNetwork = true;
  const netErr = await provider.send({ token: "fcm_token_abc1234567890", title: "T", body: "B" });
  assert.equal(netErr.ok, false);
  assert.equal(netErr.retryable, true);
  assert.ok(!netErr.error.includes("fcm_secret_token_"));
});

test("dispatchCustomerPushForEvent enforces preferences, dedup, hashed keys, safe links, and retry classification (FCM-002, FCM-007)", async () => {
  const deactivated = [];
  const sentCalls = [];
  const recorded = [];
  const alreadySentKeys = new Set([`evt_2:push_customer:${hashPushToken("already_sent_tok_1234")}`]);

  const mockProvider = {
    name: "mock-fcm",
    async send(payload) {
      sentCalls.push(payload);
      if (payload.token === "stale_tok_1234567890") {
        return { ok: false, unregistered: true, retryable: false, errorCode: "UNREGISTERED", error: "UNREGISTERED" };
      }
      if (payload.token === "temp_fail_tok_123456") {
        return { ok: false, unregistered: false, retryable: true, errorCode: "UNAVAILABLE", error: "Service unavailable" };
      }
      return { ok: true, skipped: false, providerName: "mock-fcm", providerMessageId: "msg_1" };
    },
  };

  // Opted-out push customer (even when inAppEnabled is true!) receives 0 pushes
  const skipped = await dispatchCustomerPushForEvent(
    { id: "evt_1", eventType: "ORDER_ACCEPTED", customerId: "cust_1", aggregateType: "order", aggregateId: "T-009" },
    {
      fcmProvider: mockProvider,
      getPrefsFn: async () => ({ inAppEnabled: true, pushEnabled: false }),
      listTokensFn: async () => [{ token: "live_tok_1234567890", platform: "web" }],
      deactivateTokenFn: async (t) => deactivated.push(t),
      wasKeySentFn: async (k) => alreadySentKeys.has(k),
      recordAttemptFn: async (r) => recorded.push(r),
    }
  );
  assert.equal(skipped.sent, 0);
  assert.equal(sentCalls.length, 0);

  // Delivery event missing payload.orderId falls back to /account; pushEnabled=true works even if inAppEnabled=false
  const res = await dispatchCustomerPushForEvent(
    { id: "evt_2", eventType: "DELIVERY_PICKED_UP", customerId: "cust_1", aggregateType: "delivery", aggregateId: "del_99", payload: {} },
    {
      fcmProvider: mockProvider,
      storefrontUrl: "https://mfc.grkone.in/",
      getPrefsFn: async () => ({ inAppEnabled: false, pushEnabled: true }),
      listTokensFn: async () => [
        { token: "already_sent_tok_1234", platform: "web" },
        { token: "live_tok_1234567890", platform: "web" },
        { token: "stale_tok_1234567890", platform: "web" },
        { token: "temp_fail_tok_123456", platform: "web" },
      ],
      deactivateTokenFn: async (t) => deactivated.push(t),
      wasKeySentFn: async (k) => alreadySentKeys.has(k),
      recordAttemptFn: async (r) => recorded.push(r),
    }
  );
  assert.equal(res.sent, 1);
  assert.equal(res.skipped, 1);
  assert.equal(res.unregisteredDeactivated, 1);
  assert.equal(res.retryableFailures, 1);
  assert.equal(sentCalls.length, 3);
  assert.equal(sentCalls[0].link, "https://mfc.grkone.in/account");
  assert.deepEqual(deactivated, ["stale_tok_1234567890"]);
  // Verify raw device tokens never appear in recorded delivery rows
  for (const r of recorded) {
    assert.equal(r.channel, "push");
    assert.ok(!JSON.stringify(r).includes("live_tok_1234567890"));
    assert.ok(!JSON.stringify(r).includes("stale_tok_1234567890"));
    assert.ok(!JSON.stringify(r).includes("temp_fail_tok_123456"));
  }
});

test("dispatchRiderPushForEvent skips stale reassignments, enforces branch scope, deduplicates, and retries transient failures (FCM-001, FCM-002)", async () => {
  const sent = [];
  const deactivated = [];
  const recorded = [];
  let seenBranch = null;

  const stale = await dispatchRiderPushForEvent(
    {
      id: "evt_stale",
      eventType: "RIDER_ASSIGNED",
      aggregateType: "delivery",
      aggregateId: "del_1",
      payload: { deliveryId: "del_1", riderId: "rdr_old", orderId: "T-001" },
    },
    {
      fcmProvider: { send: async (p) => sent.push(p) },
      getDeliveryFn: async () => ({
        current_rider_id: "rdr_new",
        order_id: "T-001",
        branch_id: "thagarapuvalasa",
      }),
      listTokensFn: async () => [{ token: "tok_should_not_fire_123456", platform: "android" }],
      deactivateTokenFn: async (t) => deactivated.push(t),
      wasKeySentFn: async () => false,
      recordAttemptFn: async (r) => recorded.push(r),
    }
  );
  assert.equal(stale.staleSkipped, true);
  assert.equal(sent.length, 0);

  const liveRes = await dispatchRiderPushForEvent(
    {
      id: "evt_live",
      eventType: "RIDER_REASSIGNED",
      aggregateType: "delivery",
      aggregateId: "del_2",
      payload: { deliveryId: "del_2", riderId: "rdr_new", orderId: "T-002" },
    },
    {
      fcmProvider: {
        name: "mock-fcm",
        async send(p) {
          sent.push(p);
          if (p.token === "tok_throw_1234567890") throw new Error("FCM timeout");
          return { ok: true, skipped: false, providerName: "mock-fcm", providerMessageId: "m_9" };
        },
      },
      getDeliveryFn: async () => ({
        current_rider_id: "rdr_new",
        order_id: "T-002",
        branch_id: "sangivalasa",
      }),
      listTokensFn: async (_riderId, branchId) => {
        seenBranch = branchId;
        return [
          { token: "tok_ok_1234567890123", platform: "android" },
          { token: "tok_throw_1234567890", platform: "android" },
        ];
      },
      deactivateTokenFn: async (t) => deactivated.push(t),
      wasKeySentFn: async () => false,
      recordAttemptFn: async (r) => recorded.push(r),
    }
  );
  assert.equal(seenBranch, "sangivalasa");
  assert.equal(liveRes.sent, 1);
  assert.equal(liveRes.retryableFailures, 1);
  assert.equal(recorded.length, 2);
  assert.ok(recorded.every((r) => r.channel === "push" && r.customerId === null));
});

test("FCM backend revocation, platform validation, and privilege manifest invariants (FCM-003, FCM-005)", async () => {
  const riderRepo = await fs.readFile(path.join(API_DIR, "db", "riderAuthRepository.mjs"), "utf-8");
  const custRepo = await fs.readFile(path.join(API_DIR, "db", "customerRepository.mjs"), "utf-8");
  const serverSrc = await fs.readFile(path.join(API_DIR, "server.mjs"), "utf-8");
  const mig014 = await fs.readFile(
    path.join(API_DIR, "db", "migrations", "014_fcm_push_channel.sql"),
    "utf-8"
  );

  // Rider suspend/revoke deactivates device tokens & token lookup enforces active rider + branch
  assert.match(riderRepo, /UPDATE rider_device_tokens SET active = FALSE/);
  assert.match(riderRepo, /JOIN riders r ON r\.id = t\.rider_id/);
  assert.match(riderRepo, /JOIN rider_branch_memberships m/);

  // Customer password reset deactivates device tokens & token lookup enforces active customer
  assert.match(custRepo, /UPDATE customer_device_tokens[\s\S]{0,120}SET active = FALSE/);
  assert.match(custRepo, /JOIN customers c ON c\.id = t\.customer_id/);

  // Strict platform validation on both push-token POST routes
  assert.match(serverSrc, /Platform must be android, ios, or web\./);
  assert.match(serverSrc, /Platform must be web, android, or ios\./);

  // Migration 014 widens channel CHECK additively; manifest is now 60 tables after Migration 031
  assert.match(mig014, /CHECK \(channel IN \('email', 'sms', 'in_app', 'push'\)\)/);
  const summary = await verifyStaticPrivilegeManifest();
  assert.equal(summary.totalTables, 60);
  assert.equal(summary.operationalCount, 47);
  assert.equal(summary.controlledReversalCount, 1);
  assert.equal(summary.auditCount, 11);
  assert.equal(summary.migrationOnlyCount, 1);
});
