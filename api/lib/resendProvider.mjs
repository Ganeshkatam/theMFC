import crypto from "node:crypto";

const RESEND_API_URL = "https://api.resend.com/emails";
const MAX_WEBHOOK_AGE_SEC = 300; // 5-minute replay tolerance

/**
 * Transactional email provider adapter backed by Resend REST API.
 * - API key read exclusively from process.env.RESEND_API_KEY.
 * - Uses Idempotency-Key header for safe retries.
 * - Never logs secrets or API keys.
 */
export function createResendEmailProvider({
  apiKey = process.env.RESEND_API_KEY?.trim() || "",
  from = "",
  apiUrl = RESEND_API_URL,
  fetchImpl = fetch,
} = {}) {
  const configured = Boolean(apiKey);
  return {
    name: configured ? "resend" : "resend-unconfigured",
    supportsAbort: true,
    async send({ to, subject, body, html, replyTo, idempotencyKey, signal }) {
      if (!configured) {
        return {
          ok: true,
          skipped: true,
          providerName: "resend-unconfigured",
          providerMessageId: null,
          reason: "RESEND_API_KEY not configured",
        };
      }
      if (!from || typeof from !== "string" || !from.includes("@")) {
        return {
          ok: false,
          providerName: "resend",
          providerMessageId: null,
          error: "Sender email address (from) is required.",
        };
      }
      if (!to || typeof to !== "string" || !to.includes("@")) {
        return {
          ok: false,
          providerName: "resend",
          providerMessageId: null,
          error: "Valid recipient email address is required.",
        };
      }

      const headers = {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      };
      if (idempotencyKey) {
        headers["Idempotency-Key"] = String(idempotencyKey).slice(0, 256);
      }

      const payload = {
        from,
        to: [to],
        subject: String(subject || "MFC Notification"),
        text: String(body || ""),
      };
      if (html && typeof html === "string") {
        payload.html = html;
      }
      if (replyTo && typeof replyTo === "string" && replyTo.includes("@")) {
        payload.reply_to = replyTo.trim();
      }

      const res = await fetchImpl(apiUrl, {
        method: "POST",
        headers,
        signal,
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return {
          ok: false,
          providerName: "resend",
          providerMessageId: null,
          error: data?.message || `Resend HTTP ${res.status}`,
        };
      }

      return {
        ok: true,
        providerName: "resend",
        providerMessageId: data?.id ?? null,
      };
    },
  };
}

/**
 * Verifies Resend (Svix) webhook signatures with constant-time comparison
 * and replay window enforcement.
 */
export function verifyResendWebhookSignature({
  rawBody,
  svixId,
  svixTimestamp,
  svixSignature,
  secret = process.env.RESEND_WEBHOOK_SECRET?.trim() || "",
  nowSec = Math.floor(Date.now() / 1000),
}) {
  if (!secret || !svixId || !svixTimestamp || !svixSignature) {
    return false;
  }
  const ts = Number(svixTimestamp);
  if (!Number.isFinite(ts) || Math.abs(nowSec - ts) > MAX_WEBHOOK_AGE_SEC) {
    return false;
  }

  const secretRaw = secret.startsWith("whsec_") ? secret.slice(6) : secret;
  const key = Buffer.from(secretRaw, "base64");
  const signedContent = `${svixId}.${svixTimestamp}.${rawBody}`;
  const expected = crypto
    .createHmac("sha256", key)
    .update(signedContent)
    .digest("base64");
  const expectedBuf = Buffer.from(expected);

  // svix-signature may contain multiple space-separated `v1,<sig>` entries
  const candidates = String(svixSignature)
    .split(/\s+/)
    .filter(Boolean)
    .map((entry) => (entry.startsWith("v1,") ? entry.slice(3) : entry));

  for (const cand of candidates) {
    const candBuf = Buffer.from(cand);
    if (
      candBuf.length === expectedBuf.length &&
      crypto.timingSafeEqual(candBuf, expectedBuf)
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Verifies a Resend/Svix webhook against any configured identity webhook secret
 * using constant-time HMAC comparison.
 */
export function verifyResendWebhookWithSecrets({
  rawBody,
  svixId,
  svixTimestamp,
  svixSignature,
  secrets = [],
  nowSec = Math.floor(Date.now() / 1000),
}) {
  if (!Array.isArray(secrets) || secrets.length === 0) return false;
  for (const secret of secrets) {
    if (
      verifyResendWebhookSignature({
        rawBody,
        svixId,
        svixTimestamp,
        svixSignature,
        secret,
        nowSec,
      })
    ) {
      return true;
    }
  }
  return false;
}
