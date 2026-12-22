/**
 * Independently replaceable notification providers (Batch 7).
 *
 * No hardcoded credentials. External providers stay inert/non-fatal until
 * real credentials/adapters are injected via environment or factory options.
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
      // In-app notifications are persisted directly in `notification_deliveries`.
      return {
        ok: true,
        providerName: "mfc-in-app-db",
        providerMessageId: `inapp_${Date.now().toString(36)}`,
      };
    },
  };
}

export function createDefaultEmailProvider() {
  const configured = Boolean(process.env.EMAIL_PROVIDER_API_KEY?.trim());
  return {
    name: configured ? process.env.EMAIL_PROVIDER || "configured-email" : "unconfigured-email",
    async send({ to, subject }) {
      if (!configured) {
        return {
          ok: true,
          skipped: true,
          providerName: "unconfigured-email",
          providerMessageId: null,
          reason: "EMAIL_PROVIDER_API_KEY not configured",
        };
      }
      // Placeholder hook for configured external provider adapter
      return {
        ok: true,
        providerName: process.env.EMAIL_PROVIDER || "configured-email",
        providerMessageId: `email_${Date.now().toString(36)}_${String(to || "").length}`,
        subject,
      };
    },
  };
}

export function createDefaultSmsProvider() {
  const configured = Boolean(process.env.SMS_PROVIDER_API_KEY?.trim());
  return {
    name: configured ? process.env.SMS_PROVIDER || "configured-sms" : "unconfigured-sms",
    async send() {
      if (!configured) {
        return {
          ok: true,
          skipped: true,
          providerName: "unconfigured-sms",
          providerMessageId: null,
          reason: "SMS_PROVIDER_API_KEY not configured",
        };
      }
      return {
        ok: true,
        providerName: process.env.SMS_PROVIDER || "configured-sms",
        providerMessageId: `sms_${Date.now().toString(36)}`,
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
