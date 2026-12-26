import crypto from "node:crypto";
import { createResendEmailProvider } from "./resendProvider.mjs";
import { createZeptoMailEmailProvider, resolveZeptoMailApiUrl } from "./zeptomailProvider.mjs";
import {
  getEmailIdentity,
  getEmailIdentityCredentials,
  getEmailProviderKind,
  getZeptoMailCredentials,
} from "./emailIdentities.mjs";
import { renderNotificationEmail } from "./emailTemplates.mjs";

export const AUTH_EMAIL_TYPES = Object.freeze({
  EMAIL_VERIFICATION: "CUSTOMER_EMAIL_VERIFICATION",
  PASSWORD_RESET: "CUSTOMER_PASSWORD_RESET",
});

function createDefaultAuthEmailProvider() {
  const notifications = getEmailIdentity("notifications");
  if (getEmailProviderKind() === "resend") {
    const { apiKey } = getEmailIdentityCredentials("notifications");
    return createResendEmailProvider({ apiKey, from: notifications.formatted });
  }
  const { apiKey, apiUrl, region, bounceAddress } = getZeptoMailCredentials("notifications");
  return createZeptoMailEmailProvider({
    apiKey,
    from: notifications.formatted,
    apiUrl: resolveZeptoMailApiUrl({ apiUrl, region }),
    bounceAddress,
  });
}

export function getStorefrontBaseUrl() {
  const configured =
    process.env.STOREFRONT_URL?.trim() ||
    process.env.PUBLIC_APP_URL?.trim() ||
    "";
  if (configured) {
    return configured.replace(/\/+$/, "");
  }
  const corsFirst = String(process.env.CORS_ORIGIN || "")
    .split(",")
    .map((s) => s.trim())
    .find((s) => /^https?:\/\//.test(s));
  return (corsFirst || "http://localhost:3000").replace(/\/+$/, "");
}

function buildActionUrl(pathname, token) {
  const url = new URL(pathname, `${getStorefrontBaseUrl()}/`);
  url.searchParams.set("token", String(token));
  return url.toString();
}

function hashForIdempotency(value) {
  return crypto.createHash("sha256").update(String(value)).digest("hex").slice(0, 24);
}

/**
 * Dispatches transactional customer auth emails directly through the email provider
 * (ZeptoMail primary, Resend legacy fallback)
 * WITHOUT writing plaintext tokens into `outbox_events` or logs.
 */
export function buildCustomerAuthEmail({
  type,
  name,
  to,
  rawToken,
  expiresAt,
}) {
  const safeName = String(name || "Customer").trim().slice(0, 80);
  const expText = expiresAt
    ? new Date(expiresAt).toUTCString()
    : type === AUTH_EMAIL_TYPES.EMAIL_VERIFICATION
      ? "24 hours"
      : "30 minutes";

  const notifications = getEmailIdentity("notifications");
  const support = getEmailIdentity("support");

  if (type === AUTH_EMAIL_TYPES.EMAIL_VERIFICATION) {
    const link = buildActionUrl("/verify-email", rawToken);
    return {
      type,
      from: notifications.formatted,
      to,
      subject: "Verify your MFC account email",
      body: [
        `Hello ${safeName},`,
        "",
        "Please verify your email address to activate your Manikanta Food Court (MFC) account:",
        link,
        "",
        `This single-use link expires at ${expText}.`,
        "If you did not create this account, you can safely ignore this email.",
        "",
        "—",
        "MFC Notifications",
        "Manikanta Food Court (MFC)",
        `This is an automated message from ${notifications.address}. Do not reply directly.`,
        `Need help? Contact ${support.address}.`,
      ].join("\n"),
      html: renderNotificationEmail({
        title: "Email Verification",
        greetingName: safeName,
        introLines: [
          "Please verify your email address to activate your Manikanta Food Court (MFC) account.",
        ],
        ctaLabel: "Verify Email Address",
        ctaUrl: link,
        expiryText: expText,
        securityNote: "If you did not create this account, you can safely ignore this email.",
      }),
      // Derived from SHA-256 of the token so raw secrets are never placed in headers
      idempotencyKey: `auth_verify:${hashForIdempotency(rawToken)}`,
    };
  }

  if (type === AUTH_EMAIL_TYPES.PASSWORD_RESET) {
    const link = buildActionUrl("/reset-password", rawToken);
    return {
      type,
      from: notifications.formatted,
      to,
      subject: "Reset your MFC account password",
      body: [
        `Hello ${safeName},`,
        "",
        "We received a request to reset the password for your Manikanta Food Court (MFC) account.",
        "Use the single-use link below to choose a new password:",
        link,
        "",
        `This link expires at ${expText}.`,
        "If you did not request a password reset, you can safely ignore this email.",
        "",
        "—",
        "MFC Notifications",
        "Manikanta Food Court (MFC)",
        `This is an automated message from ${notifications.address}. Do not reply directly.`,
        `Need help? Contact ${support.address}.`,
      ].join("\n"),
      html: renderNotificationEmail({
        title: "Password Reset Request",
        greetingName: safeName,
        introLines: [
          "We received a request to reset the password for your Manikanta Food Court (MFC) account.",
          "Click the button below to choose a new password.",
        ],
        ctaLabel: "Reset Password",
        ctaUrl: link,
        expiryText: expText,
        securityNote: "If you did not request a password reset, you can safely ignore this email.",
      }),
      idempotencyKey: `auth_reset:${hashForIdempotency(rawToken)}`,
    };
  }

  throw new Error(`Unsupported customer auth email type: ${type}`);
}

export async function sendCustomerAuthEmail(
  { type, name, to, rawToken, expiresAt, requestId = null },
  { provider = createDefaultAuthEmailProvider(), timeoutMs = 5_000 } = {}
) {
  const email = buildCustomerAuthEmail({ type, name, to, rawToken, expiresAt });
  const controller = new AbortController();
  // Do NOT unref() request-scoped timeout timers; clearTimeout() in finally cleans them up.
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await provider.send({
      to: email.to,
      subject: email.subject,
      body: email.body,
      html: email.html,
      idempotencyKey: email.idempotencyKey,
      signal: controller.signal,
    });
    if (!res?.ok) {
      console.error(
        JSON.stringify({
          ts: new Date().toISOString(),
          level: "error",
          component: "customer-auth-email",
          event: "auth_email_failed",
          type,
          requestId,
          providerName: res?.providerName || provider?.name || "unknown",
          error: res?.error || "Email dispatch failed",
        })
      );
      return {
        ok: false,
        skipped: false,
        providerName: res?.providerName || provider?.name || "unknown",
        error: res?.error || "Email dispatch failed",
      };
    }
    return {
      ok: true,
      skipped: Boolean(res?.skipped),
      providerName: res?.providerName || provider?.name || "unknown",
      providerMessageId: res?.providerMessageId ?? null,
    };
  } catch (err) {
    const msg =
      err?.name === "AbortError"
        ? `Auth email timeout after ${timeoutMs}ms`
        : err instanceof Error
          ? err.message
          : "Auth email dispatch error";
    console.error(
      JSON.stringify({
        ts: new Date().toISOString(),
        level: "error",
        component: "customer-auth-email",
        event: "auth_email_exception",
        type,
        requestId,
        error: msg,
      })
    );
    return {
      ok: false,
      skipped: false,
      providerName: provider?.name || "unknown",
      error: msg,
    };
  } finally {
    clearTimeout(timer);
  }
}
