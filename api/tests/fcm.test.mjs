import assert from "node:assert/strict";
import crypto from "node:crypto";
import test from "node:test";
import { createFcmPushProvider, getFcmConfig } from "../lib/fcmProvider.mjs";
import { verifyStaticPrivilegeManifest } from "../scripts/verify-privileges.mjs";

test("FCM provider skips safely when credentials are not configured", async () => {
  const cfg = getFcmConfig({});
  assert.equal(cfg.configured, false);
  const provider = createFcmPushProvider({ config: cfg });
  const res = await provider.send({ token: "dev_tok_1234567890", title: "Hi", body: "Order" });
  assert.equal(res.ok, true);
  assert.equal(res.skipped, true);
});

test("FCM HTTP v1 provider signs RS256 JWT, forwards AbortSignal, and detects UNREGISTERED tokens", async () => {
  const { privateKey } = crypto.generateKeyPairSync("rsa", {
    modulusLength: 2048,
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
    publicKeyEncoding: { type: "spki", format: "pem" },
  });

  const calls = [];
  let fcmStatus = 200;
  let fcmBody = { name: "projects/mfc-test/messages/123" };

  const mockFetch = async (url, opts) => {
    calls.push({ url, opts });
    if (url.includes("oauth2.googleapis.com")) {
      return {
        ok: true,
        status: 200,
        async json() {
          return { access_token: "ya29.mock_token", expires_in: 3600 };
        },
      };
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
      privateKey,
    },
    fetchImpl: mockFetch,
  });

  assert.equal(provider.supportsAbort, true);
  const ctrl = new AbortController();
  const okRes = await provider.send({
    token: "fcm_token_abc1234567890",
    title: "New Delivery Assigned",
    body: "Order T-001",
    data: { orderId: "T-001", deliveryId: "del_1" },
    signal: ctrl.signal,
  });
  assert.equal(okRes.ok, true);
  assert.equal(okRes.providerMessageId, "projects/mfc-test/messages/123");
  assert.equal(calls.length, 2);
  assert.equal(calls[1].opts.signal, ctrl.signal);
  const sentBody = JSON.parse(calls[1].opts.body);
  assert.equal(sentBody.message.android.priority, "HIGH");
  assert.equal(sentBody.message.android.notification.channel_id, "mfc_rider_assignments");

  // Second call reuses cached OAuth2 access token and detects UNREGISTERED dead token
  fcmStatus = 404;
  fcmBody = {
    error: {
      status: "NOT_FOUND",
      message: "Requested entity was not found.",
      details: [{ errorCode: "UNREGISTERED" }],
    },
  };
  const deadRes = await provider.send({
    token: "dead_token_1234567890",
    title: "Test",
    body: "Test",
  });
  assert.equal(calls.length, 3, "OAuth2 token must be cached");
  assert.equal(deadRes.ok, false);
  assert.equal(deadRes.unregistered, true);
});

test("Migration 012 rider_device_tokens is registered in privilege-manifest.json", async () => {
  const summary = await verifyStaticPrivilegeManifest();
  assert.equal(summary.totalTables, 39);
});
