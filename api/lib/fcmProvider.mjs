import crypto from "node:crypto";

const OAUTH_TOKEN_URL = "https://oauth2.googleapis.com/token";
const FCM_SCOPE = "https://www.googleapis.com/auth/firebase.messaging";
export const RIDER_NOTIFICATION_CHANNEL_ID = "mfc_rider_assignments";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function base64Url(input) {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

/**
 * Redacts credentials, bearer/OAuth tokens, PEM blocks, and FCM device-token-like
 * strings before storing error text in PostgreSQL or emitting operational logs.
 */
export function sanitizeFcmError(raw) {
  const text = String(raw ?? "Unknown FCM error")
    .replace(/-----BEGIN [A-Z ]+-----[\s\S]*?-----END [A-Z ]+-----/g, "[REDACTED_KEY]")
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, "Bearer [REDACTED]")
    .replace(/ya29\.[A-Za-z0-9\-._]+/g, "[REDACTED_OAUTH]")
    .replace(/[A-Za-z0-9_-]{32,}(?::[A-Za-z0-9_-]+)?/g, "[REDACTED_TOKEN]")
    .replace(/\s+/g, " ")
    .trim();
  return (text || "Unknown FCM error").slice(0, 240);
}

/**
 * Classifies FCM HTTP v1 errors into permanent-unregistered, non-retryable, or retryable.
 */
export function classifyFcmError({ httpStatus = 0, errorCode = "", message = "" } = {}) {
  const code = String(errorCode || "").toUpperCase();
  const msg = String(message || "");

  if (code === "UNREGISTERED" || httpStatus === 404) {
    return { unregistered: true, retryable: false, errorCode: code || "UNREGISTERED" };
  }
  if (
    (httpStatus === 400 || code === "INVALID_ARGUMENT") &&
    /registration token|not a valid fcm/i.test(msg)
  ) {
    return { unregistered: true, retryable: false, errorCode: code || "INVALID_TOKEN" };
  }
  if (httpStatus === 401 || code === "UNAUTHENTICATED") {
    return { unregistered: false, retryable: true, errorCode: code || "UNAUTHENTICATED" };
  }
  if (
    httpStatus === 429 ||
    httpStatus === 500 ||
    httpStatus === 502 ||
    httpStatus === 503 ||
    httpStatus === 504 ||
    code === "QUOTA_EXCEEDED" ||
    code === "UNAVAILABLE" ||
    code === "INTERNAL"
  ) {
    return {
      unregistered: false,
      retryable: true,
      errorCode: code || `HTTP_${httpStatus}`,
    };
  }
  return {
    unregistered: false,
    retryable: false,
    errorCode: code || (httpStatus ? `HTTP_${httpStatus}` : "PERMANENT_ERROR"),
  };
}

function isValidServiceAccount({ projectId, clientEmail, privateKey }) {
  return Boolean(
    projectId &&
      clientEmail &&
      EMAIL_RE.test(clientEmail) &&
      privateKey &&
      privateKey.includes("PRIVATE KEY")
  );
}

export function getFcmConfig(env = process.env) {
  const jsonRaw = String(env.FCM_SERVICE_ACCOUNT_JSON || "").trim();
  if (jsonRaw) {
    try {
      const parsed = JSON.parse(jsonRaw);
      const projectId = String(parsed.project_id || "").trim();
      const clientEmail = String(parsed.client_email || "").trim();
      const privateKey = String(parsed.private_key || "").replace(/\\n/g, "\n").trim();
      if (isValidServiceAccount({ projectId, clientEmail, privateKey })) {
        return { configured: true, projectId, clientEmail, privateKey };
      }
      return { configured: false, projectId: "", clientEmail: "", privateKey: "" };
    } catch {
      return { configured: false, projectId: "", clientEmail: "", privateKey: "" };
    }
  }

  const projectId = String(env.FCM_PROJECT_ID || "").trim();
  const clientEmail = String(env.FCM_CLIENT_EMAIL || "").trim();
  const privateKey = String(env.FCM_PRIVATE_KEY || "").replace(/\\n/g, "\n").trim();
  const valid = isValidServiceAccount({ projectId, clientEmail, privateKey });
  return {
    configured: valid,
    projectId: valid ? projectId : "",
    clientEmail: valid ? clientEmail : "",
    privateKey: valid ? privateKey : "",
  };
}

function signGoogleJwt({ clientEmail, privateKey, nowSec = Math.floor(Date.now() / 1000) }) {
  const header = base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = base64Url(
    JSON.stringify({
      iss: clientEmail,
      scope: FCM_SCOPE,
      aud: OAUTH_TOKEN_URL,
      iat: nowSec,
      exp: nowSec + 3600,
    })
  );
  const signingInput = `${header}.${claim}`;
  const signature = crypto
    .createSign("RSA-SHA256")
    .update(signingInput)
    .sign(privateKey);
  return `${signingInput}.${base64Url(signature)}`;
}

/**
 * Firebase Cloud Messaging HTTP v1 adapter using native `node:crypto` + `fetch`.
 * Zero external Firebase SDK dependency; supports AbortSignal cancellation,
 * single-flight OAuth2 caching, HTTP 401 token invalidation, error classification,
 * and credential/token redaction.
 */
export function createFcmPushProvider({
  config = getFcmConfig(),
  fetchImpl = fetch,
  oauthUrl = OAUTH_TOKEN_URL,
  fcmBaseUrl = "https://fcm.googleapis.com",
  now = () => Date.now(),
} = {}) {
  let cachedToken = null;
  let cachedExpiresAtMs = 0;
  let pendingTokenPromise = null;

  function invalidateCachedToken() {
    cachedToken = null;
    cachedExpiresAtMs = 0;
  }

  async function getAccessToken(signal) {
    if (cachedToken && now() < cachedExpiresAtMs - 60_000) {
      return cachedToken;
    }
    if (pendingTokenPromise) {
      return pendingTokenPromise;
    }

    pendingTokenPromise = (async () => {
      const assertion = signGoogleJwt({
        clientEmail: config.clientEmail,
        privateKey: config.privateKey,
        nowSec: Math.floor(now() / 1000),
      });
      const res = await fetchImpl(oauthUrl, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
          assertion,
        }).toString(),
        signal,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.access_token) {
        const rawErr = data?.error_description || data?.error || `OAuth HTTP ${res.status}`;
        const err = new Error(sanitizeFcmError(rawErr));
        err.httpStatus = res.status;
        err.retryable = res.status >= 500 || res.status === 429 || res.status === 0;
        throw err;
      }
      const ttlSec = Math.max(60, Math.min(86_400, Number(data.expires_in) || 3600));
      cachedToken = data.access_token;
      cachedExpiresAtMs = now() + ttlSec * 1000;
      return cachedToken;
    })().finally(() => {
      pendingTokenPromise = null;
    });

    return pendingTokenPromise;
  }

  return {
    name: config.configured ? "fcm-http-v1" : "fcm-unconfigured",
    supportsAbort: true,
    invalidateCachedToken,
    async send({ token, platform = "android", title, body, data = {}, link = "", signal }) {
      if (!config.configured) {
        return {
          ok: true,
          skipped: true,
          retryable: false,
          unregistered: false,
          providerName: "fcm-unconfigured",
          reason: "FCM credentials not configured",
        };
      }
      if (!token || typeof token !== "string") {
        return {
          ok: false,
          retryable: false,
          unregistered: false,
          errorCode: "INVALID_TOKEN",
          providerName: "fcm-http-v1",
          error: "Device push token is required.",
        };
      }

      let accessToken;
      try {
        accessToken = await getAccessToken(signal);
      } catch (err) {
        const retryable =
          err?.name === "AbortError" ||
          err?.retryable !== false;
        return {
          ok: false,
          retryable: Boolean(retryable),
          unregistered: false,
          httpStatus: Number(err?.httpStatus || 0),
          errorCode: err?.name === "AbortError" ? "TIMEOUT" : "OAUTH_ERROR",
          providerName: "fcm-http-v1",
          error: sanitizeFcmError(err?.message || "OAuth token acquisition failed"),
        };
      }

      const endpoint = `${fcmBaseUrl}/v1/projects/${encodeURIComponent(config.projectId)}/messages:send`;
      const stringData = {};
      for (const [k, v] of Object.entries(data || {})) {
        stringData[k] = String(v ?? "");
      }
      if (link) {
        stringData.url = String(link);
      }

      const message = {
        token,
        notification: {
          title: String(title || "MFC"),
          body: String(body || ""),
        },
        data: stringData,
      };

      if (platform === "web") {
        message.webpush = {
          headers: { Urgency: "high" },
          notification: {
            title: String(title || "MFC"),
            body: String(body || ""),
            icon: "/images/mfc-logo.webp",
            badge: "/images/mfc-logo.webp",
            data: stringData,
          },
          ...(link ? { fcm_options: { link: String(link) } } : {}),
        };
      } else {
        message.android = {
          priority: "HIGH",
          notification: {
            channel_id: RIDER_NOTIFICATION_CHANNEL_ID,
            sound: "default",
            default_vibrate_timings: true,
          },
        };
      }

      let res;
      try {
        res = await fetchImpl(endpoint, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json",
          },
          signal,
          body: JSON.stringify({ message }),
        });
      } catch (err) {
        const isAbort = err?.name === "AbortError";
        return {
          ok: false,
          retryable: true,
          unregistered: false,
          errorCode: isAbort ? "TIMEOUT" : "NETWORK_ERROR",
          providerName: "fcm-http-v1",
          error: sanitizeFcmError(isAbort ? "FCM request timed out" : err?.message || "Network error"),
        };
      }

      const resp = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 401) {
          invalidateCachedToken();
        }
        const errCode =
          resp?.error?.details?.find?.((d) => d?.errorCode)?.errorCode ||
          resp?.error?.status ||
          "";
        const rawMessage = resp?.error?.message || `FCM HTTP ${res.status}`;
        const classification = classifyFcmError({
          httpStatus: res.status,
          errorCode: errCode,
          message: rawMessage,
        });
        return {
          ok: false,
          providerName: "fcm-http-v1",
          httpStatus: res.status,
          errorCode: classification.errorCode,
          error: sanitizeFcmError(rawMessage),
          unregistered: classification.unregistered,
          retryable: classification.retryable,
        };
      }

      return {
        ok: true,
        skipped: false,
        retryable: false,
        unregistered: false,
        providerName: "fcm-http-v1",
        providerMessageId: resp?.name ?? null,
      };
    },
  };
}
