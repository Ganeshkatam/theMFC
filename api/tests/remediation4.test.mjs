import assert from "node:assert/strict";
import crypto from "node:crypto";
import test from "node:test";
import {
  createResendEmailProvider,
  verifyResendWebhookSignature,
} from "../lib/resendProvider.mjs";
import { createDefaultSmsProvider } from "../lib/notificationProviders.mjs";

test("DEF-012: Resend adapter skips safely without key and sends Idempotency-Key when configured", async () => {
  const unconf = createResendEmailProvider({ apiKey: "" });
  const skipRes = await unconf.send({ to: "a@b.com", subject: "Hi", body: "Test" });
  assert.equal(skipRes.ok, true);
  assert.equal(skipRes.skipped, true);

  let captured = null;
  const mockFetch = async (url, opts) => {
    captured = { url, opts };
    return {
      ok: true,
      status: 200,
      async json() {
        return { id: "re_msg_123" };
      },
    };
  };
  const live = createResendEmailProvider({
    apiKey: "re_test_key",
    from: "orders@mfc.example",
    fetchImpl: mockFetch,
  });
  const sent = await live.send({
    to: "customer@example.com",
    subject: "MFC Order",
    body: "Accepted",
    idempotencyKey: "obx_1:email",
  });
  assert.equal(sent.ok, true);
  assert.equal(sent.providerMessageId, "re_msg_123");
  assert.equal(captured.url, "https://api.resend.com/emails");
  assert.equal(captured.opts.headers["Idempotency-Key"], "obx_1:email");
  assert.equal(captured.opts.headers.Authorization, "Bearer re_test_key");

  // SMS explicitly excluded from V1
  const sms = createDefaultSmsProvider();
  const smsRes = await sms.send({ to: "9876543210", body: "Hi" });
  assert.equal(smsRes.ok, true);
  assert.equal(smsRes.skipped, true);
  assert.match(smsRes.reason, /V1/);
});

test("DEF-012: Resend Svix webhook signature verification enforces HMAC and replay window", () => {
  const secretRaw = crypto.randomBytes(24).toString("base64");
  const secret = `whsec_${secretRaw}`;
  const rawBody = JSON.stringify({ type: "email.bounced", data: { email_id: "re_1" } });
  const svixId = "msg_123";
  const nowSec = 1_700_000_000;
  const sig = crypto
    .createHmac("sha256", Buffer.from(secretRaw, "base64"))
    .update(`${svixId}.${nowSec}.${rawBody}`)
    .digest("base64");

  assert.equal(
    verifyResendWebhookSignature({
      rawBody,
      svixId,
      svixTimestamp: String(nowSec),
      svixSignature: `v1,${sig}`,
      secret,
      nowSec,
    }),
    true
  );

  // Tampered body fails
  assert.equal(
    verifyResendWebhookSignature({
      rawBody: rawBody + " ",
      svixId,
      svixTimestamp: String(nowSec),
      svixSignature: `v1,${sig}`,
      secret,
      nowSec,
    }),
    false
  );

  // Expired timestamp (>5 min) fails
  assert.equal(
    verifyResendWebhookSignature({
      rawBody,
      svixId,
      svixTimestamp: String(nowSec - 600),
      svixSignature: `v1,${sig}`,
      secret,
      nowSec,
    }),
    false
  );
});
