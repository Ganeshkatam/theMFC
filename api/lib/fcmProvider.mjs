import crypto from "node:crypto";

const OAUTH_TOKEN_URL = "https://oauth2.googleapis.com/token";
const FCM_SCOPE = "https://www.googleapis.com/auth/firebase.messaging";
export const RIDER_NOTIFICATION_CHANNEL_ID = "mfc_rider_assignments";

function base64Url(input) {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export function getFcmConfig(env = process.env) {
  const jsonRaw = String(env.FCM_SERVICE_ACCOUNT_JSON || "").trim();
  if (jsonRaw) {
    try {
      const parsed = JSON.parse(jsonRaw);
      if (parsed.project_id && parsed.client_email && parsed.private_key) {
        return {
          configured: true,
          projectId: String(parsed.project_id).trim(),
          clientEmail: String(parsed.client_email).trim(),
          privateKey: String(parsed.private_key).replace(/\\n/g, "\n"),
        };
      }
    } catch {
      return { configured: false, projectId: "", clientEmail: "", privateKey: "" };
    }
  }

  const projectId = String(env.FCM_PROJECT_ID || "").trim();
  const clientEmail = String(env.FCM_CLIENT_EMAIL || "").trim();
  const privateKey = String(env.FCM_PRIVATE_KEY || "").replace(/\\n/g, "\n").trim();
  return {
    configured: Boolean(projectId && clientEmail && privateKey),
    projectId,
    clientEmail,
    privateKey,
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
 * Zero external Firebase SDK dependency; supports AbortSignal cancellation cleanly.
 */
export function createFcmPushProvider({
  config = getFcmConfig(),
  fetchImpl = fetch,
  oauthUrl = OAUTH_TOKEN_URL,
  fcmBaseUrl = "https://fcm.googleapis.com",
} = {}) {
  let cachedToken = null;
  let cachedExpiresAtMs = 0;

  async function getAccessToken(signal) {
    if (cachedToken && Date.now() < cachedExpiresAtMs - 60_000) {
      return cachedToken;
    }
    const assertion = signGoogleJwt({
      clientEmail: config.clientEmail,
      privateKey: config.privateKey,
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
      throw new Error(data?.error_description || data?.error || `OAuth HTTP ${res.status}`);
    }
    cachedToken = data.access_token;
    cachedExpiresAtMs = Date.now() + Number(data.expires_in || 3600) * 1000;
    return cachedToken;
  }

  return {
    name: config.configured ? "fcm-http-v1" : "fcm-unconfigured",
    supportsAbort: true,
    async send({ token, platform = "android", title, body, data = {}, link = "", signal }) {
      if (!config.configured) {
        return {
          ok: true,
          skipped: true,
          providerName: "fcm-unconfigured",
          reason: "FCM credentials not configured",
        };
      }
      if (!token || typeof token !== "string") {
        return {
          ok: false,
          providerName: "fcm-http-v1",
          error: "Device push token is required.",
          unregistered: false,
        };
      }

      const accessToken = await getAccessToken(signal);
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

      const res = await fetchImpl(endpoint, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        signal,
        body: JSON.stringify({ message }),
      });

      const resp = await res.json().catch(() => ({}));
      if (!res.ok) {
        const errCode =
          resp?.error?.details?.find?.((d) => d?.errorCode)?.errorCode ||
          resp?.error?.status ||
          "";
        const unregistered = errCode === "UNREGISTERED" || res.status === 404;
        return {
          ok: false,
          providerName: "fcm-http-v1",
          error: resp?.error?.message || `FCM HTTP ${res.status}`,
          unregistered,
        };
      }

      return {
        ok: true,
        providerName: "fcm-http-v1",
        providerMessageId: resp?.name ?? null,
      };
    },
  };
}
