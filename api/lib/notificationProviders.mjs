import { createResendEmailProvider } from "./resendProvider.mjs";
import { createZeptoMailEmailProvider, resolveZeptoMailApiUrl } from "./zeptomailProvider.mjs";
import {
  getEmailIdentity,
  getEmailIdentityCredentials,
  getEmailProviderKind,
  getZeptoMailCredentials,
} from "./emailIdentities.mjs";

/**
 * Independently replaceable notification providers (Batch 7 + Batch 8 Remediation).
 *
 * V1 Decision:
 *   - Email: Zoho ZeptoMail REST API v1.1 (primary) or Resend REST API (legacy fallback).
 *   - SMS: Explicitly excluded from V1 (always skipped safely).
 *   - In-App: Persisted directly in PostgreSQL `notification_deliveries`.
 */

/**
 * Provider interface contract (DEF-023 / DEF-025):
 *   - `name: string`
 *   - `supportsAbort?: boolean` — true ONLY when the adapter genuinely forwards `signal`
 *     into its underlying I/O (e.g., `fetch(..., { signal })` in `resendProvider.mjs`).
 *   - `send(message & { signal: AbortSignal }): Promise<{ ok, skipped?, providerName?, providerMessageId?, error? }>`
 *
 * IMPORTANT (DEF-025):
 *   `Promise.race` only bounds how long the caller waits; it does NOT cancel a non-cooperative
 *   provider that ignores `signal`. To prevent unbounded leaked operations:
 *     1. Every in-flight call is tracked until its *actual* underlying promise settles.
 *     2. Late rejections from timed-out non-cooperative promises are swallowed safely (no unhandledRejection).
 *     3. New dispatches are rejected with `TOO_MANY_INFLIGHT` once `maxInFlight` is reached.
 */
async function callProviderWithAbort(provider, message, timeoutMs = 5_000, tracker) {
  const controller = new AbortController();
  let timer = null;
  let timedOut = false;

  tracker.inFlight += 1;
  const opPromise = Promise.resolve().then(() =>
    provider.send({ ...message, signal: controller.signal })
  );
  // Track true settlement of the underlying promise even if timeout wins the race
  opPromise.then(
    () => {
      tracker.inFlight = Math.max(0, tracker.inFlight - 1);
    },
    () => {
      tracker.inFlight = Math.max(0, tracker.inFlight - 1);
    }
  );

  const timeoutPromise = new Promise((_, reject) => {
    // Do NOT unref() request-scoped timeout timers; clearTimeout() in finally cleans them up.
    timer = setTimeout(() => {
      timedOut = true;
      const err = new Error(
        provider.supportsAbort
          ? `Notification provider timeout after ${timeoutMs}ms (abort signal sent)`
          : `Notification provider timeout after ${timeoutMs}ms (adapter is non-cooperative; underlying operation still tracked)`
      );
      err.code = "PROVIDER_TIMEOUT";
      controller.abort(err);
      reject(err);
    }, timeoutMs);
  });

  try {
    return await Promise.race([opPromise, timeoutPromise]);
  } catch (err) {
    if (timedOut || controller.signal.aborted || err?.name === "AbortError") {
      if (!provider.supportsAbort) {
        tracker.leakedTimeouts += 1;
      }
      const timeoutErr = new Error(
        err?.message || `Notification provider timeout after ${timeoutMs}ms`
      );
      timeoutErr.code = "PROVIDER_TIMEOUT";
      timeoutErr.cancellable = Boolean(provider.supportsAbort);
      throw timeoutErr;
    }
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function createInAppProvider() {
  return {
    name: "mfc-in-app-db",
    supportsAbort: true,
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
  const orders = getEmailIdentity("orders");
  if (getEmailProviderKind() === "resend") {
    const { apiKey } = getEmailIdentityCredentials("orders");
    return createResendEmailProvider({ apiKey, from: orders.formatted });
  }
  const { apiKey, apiUrl, region, bounceAddress } = getZeptoMailCredentials("orders");
  return createZeptoMailEmailProvider({
    apiKey,
    from: orders.formatted,
    apiUrl: resolveZeptoMailApiUrl({ apiUrl, region }),
    bounceAddress,
  });
}

export function createDefaultSmsProvider() {
  return {
    name: "sms-disabled-v1",
    supportsAbort: true,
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
  maxInFlight = 20,
} = {}) {
  const providers = {
    email,
    sms,
    in_app: inApp,
  };
  const tracker = {
    inFlight: 0,
    leakedTimeouts: 0,
    maxInFlight: Math.max(1, Number(maxInFlight) || 20),
  };

  return {
    getStats() {
      return {
        inFlight: tracker.inFlight,
        leakedTimeouts: tracker.leakedTimeouts,
        maxInFlight: tracker.maxInFlight,
      };
    },
    async dispatch(channel, message) {
      const provider = providers[channel];
      if (!provider) {
        return {
          ok: false,
          providerName: "unknown",
          error: `Unsupported notification channel '${channel}'.`,
        };
      }
      if (tracker.inFlight >= tracker.maxInFlight) {
        return {
          ok: false,
          code: "TOO_MANY_INFLIGHT",
          providerName: provider.name,
          providerMessageId: null,
          error: `Notification dispatch backpressure: ${tracker.inFlight}/${tracker.maxInFlight} operations still in flight.`,
        };
      }
      try {
        const res = await callProviderWithAbort(provider, message, timeoutMs, tracker);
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
          code: err?.code || "PROVIDER_ERROR",
          cancellable: err?.cancellable ?? Boolean(provider.supportsAbort),
          providerName: provider.name,
          providerMessageId: null,
          error: err instanceof Error ? err.message : "Provider error",
        };
      }
    },
  };
}

export const defaultDispatcher = createNotificationDispatcher();
