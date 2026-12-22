import { createResendEmailProvider } from "./resendProvider.mjs";

/**
 * Independently replaceable notification providers (Batch 7 + Batch 8 Remediation).
 *
 * V1 Decision:
 *   - Email: Resend REST API adapter (no hardcoded credentials).
 *   - SMS: Explicitly excluded from V1 (always skipped safely).
 *   - In-App: Persisted directly in PostgreSQL `notification_deliveries`.
 */

async function callProviderWithAbort(provider, message, timeoutMs = 5_000) {
  const controller = new AbortController();
  let timer = null;

  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const err = new Error(`Notification provider timeout after ${timeoutMs}ms`);
      controller.abort(err);
      reject(err);
    }, timeoutMs);
    timer.unref?.();
  });

  try {
    return await Promise.race([
      Promise.resolve().then(() => provider.send({ ...message, signal: controller.signal })),
      timeoutPromise,
    ]);
  } catch (err) {
    if (controller.signal.aborted || err?.name === "AbortError") {
      throw new Error(`Notification provider timeout after ${timeoutMs}ms`);
    }
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function createInAppProvider() {
  return {
    name: "mfc-in-app-db",
    async send() {
      return {
        ok: true,
        providerName: "mfc-in-app-db",
        providerMessageId: `inapp_${Date.now().toString(36)}`,
      };
    },
  };
}

export function createDefaultEmailProvider() {
  return createResendEmailProvider();
}

export function createDefaultSmsProvider() {
  return {
    name: "sms-disabled-v1",
    async send() {
      return {
        ok: true,
        skipped: true,
        providerName: "sms-disabled-v1",
        providerMessageId: null,
        reason: "SMS notifications are excluded from V1.",
      };
    },
  };
}

export function createNotificationDispatcher({
  email = createDefaultEmailProvider(),
  sms = createDefaultSmsProvider(),
  inApp = createInAppProvider(),
  timeoutMs = 5_000,
} = {}) {
  const providers = {
    email,
    sms,
    in_app: inApp,
  };

  return {
    async dispatch(channel, message) {
      const provider = providers[channel];
      if (!provider) {
        return {
          ok: false,
          providerName: "unknown",
          error: `Unsupported notification channel '${channel}'.`,
        };
      }
      try {
        const res = await callProviderWithAbort(provider, message, timeoutMs);
        return {
          ok: Boolean(res?.ok),
          skipped: Boolean(res?.skipped),
          providerName: res?.providerName || provider.name,
          providerMessageId: res?.providerMessageId ?? null,
          error: res?.ok ? null : res?.error || "Provider reported failure",
        };
      } catch (err) {
        return {
          ok: false,
          providerName: provider.name,
          providerMessageId: null,
          error: err instanceof Error ? err.message : "Provider error",
        };
      }
    },
  };
}

export const defaultDispatcher = createNotificationDispatcher();
