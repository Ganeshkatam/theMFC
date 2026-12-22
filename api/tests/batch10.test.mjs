import assert from "node:assert/strict";
import test from "node:test";
import {
  AUTH_EMAIL_TYPES,
  buildCustomerAuthEmail,
  sendCustomerAuthEmail,
} from "../lib/customerAuthEmail.mjs";

test("DEF-017: verification and reset email builders produce safe links and hashed idempotency keys", () => {
  const prevUrl = process.env.STOREFRONT_URL;
  process.env.STOREFRONT_URL = "https://mfc.grkone.in/";
  try {
    const rawVerify = "secret_verify_tok_12345";
    const verify = buildCustomerAuthEmail({
      type: AUTH_EMAIL_TYPES.EMAIL_VERIFICATION,
      name: "Asha",
      to: "asha@example.com",
      rawToken: rawVerify,
      expiresAt: "2026-12-23T12:00:00.000Z",
    });
    assert.equal(verify.type, "CUSTOMER_EMAIL_VERIFICATION");
    assert.equal(verify.to, "asha@example.com");
    assert.ok(verify.body.includes("https://mfc.grkone.in/verify-email?token=secret_verify_tok_12345"));
    assert.ok(
      !verify.idempotencyKey.includes(rawVerify),
      "Idempotency-Key must never contain raw token"
    );

    const rawReset = "secret_reset_tok_67890";
    const reset = buildCustomerAuthEmail({
      type: AUTH_EMAIL_TYPES.PASSWORD_RESET,
      name: "Asha",
      to: "asha@example.com",
      rawToken: rawReset,
      expiresAt: "2026-12-22T12:30:00.000Z",
    });
    assert.equal(reset.type, "CUSTOMER_PASSWORD_RESET");
    assert.ok(reset.body.includes("https://mfc.grkone.in/reset-password?token=secret_reset_tok_67890"));
    assert.ok(
      !reset.idempotencyKey.includes(rawReset),
      "Idempotency-Key must never contain raw token"
    );
  } finally {
    if (prevUrl === undefined) delete process.env.STOREFRONT_URL;
    else process.env.STOREFRONT_URL = prevUrl;
  }
});

test("DEF-017: sendCustomerAuthEmail handles provider failure and timeout without throwing or leaking token", async () => {
  const failing = await sendCustomerAuthEmail(
    {
      type: AUTH_EMAIL_TYPES.EMAIL_VERIFICATION,
      name: "Asha",
      to: "asha@example.com",
      rawToken: "super_secret_raw_token",
    },
    {
      provider: {
        name: "mock-fail",
        async send() {
          return { ok: false, providerName: "mock-fail", error: "Resend 503" };
        },
      },
    }
  );
  assert.equal(failing.ok, false);
  assert.equal(failing.error, "Resend 503");

  let aborted = false;
  const timedOut = await sendCustomerAuthEmail(
    {
      type: AUTH_EMAIL_TYPES.PASSWORD_RESET,
      name: "Asha",
      to: "asha@example.com",
      rawToken: "another_secret_token",
    },
    {
      timeoutMs: 30,
      provider: {
        name: "mock-hang",
        async send({ signal }) {
          return new Promise((_, reject) => {
            signal.addEventListener("abort", () => {
              aborted = true;
              const err = new Error("aborted");
              err.name = "AbortError";
              reject(err);
            });
          });
        },
      },
    }
  );
  assert.equal(timedOut.ok, false);
  assert.equal(aborted, true, "AbortSignal must cancel slow auth email request");
  assert.match(timedOut.error, /timeout/i);
});
