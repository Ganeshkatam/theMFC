import { createResendEmailProvider } from "./resendProvider.mjs";

/**
 * Independently replaceable notification providers (Batch 7 + Batch 8 Remediation).
 *
 * V1 Decision:
 *   - Email: Resend REST API adapter (no hardcoded credentials).
 *   - SMS: Explicitly excluded from V1 (always skipped safely).
 *   - In-App: Persisted directly in PostgreSQL `notification_deliveries`.
 */

function withProviderTimeout(promise, timeoutMs = 5_000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Notification provider timeout after ${timeoutMs}ms`));
    }, timeoutMs);
    Promise.resolve(promise)
      .then((res) => {
        clearTimeout(timer);
        resolve(res);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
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
        const res = await withProviderTimeout(provider.send(message), timeoutMs);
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
