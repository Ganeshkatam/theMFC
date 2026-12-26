/**
 * Transactional email provider adapter backed by Zoho ZeptoMail REST API v1.1.
 *
 * Auth header: `Authorization: Zoho-enczapikey <SEND_MAIL_TOKEN>`
 * Endpoints by region:
 *   - India (default): https://api.zeptomail.in/v1.1/email
 *   - Global/US:       https://api.zeptomail.com/v1.1/email
 *   - EU:              https://api.zeptomail.eu/v1.1/email
 *   - AU:              https://api.zeptomail.com.au/v1.1/email
 *   - JP:              https://api.zeptomail.jp/v1.1/email
 *   - CA:              https://api.zeptomail.ca/v1.1/email
 *   - SA:              https://api.zeptomail.sa/v1.1/email
 *
 * Never logs secrets, tokens, or raw credentials.
 */

export const DEFAULT_ZEPTOMAIL_API_URL = "https://api.zeptomail.in/v1.1/email";

const REGION_API_URLS = Object.freeze({
  in: "https://api.zeptomail.in/v1.1/email",
  com: "https://api.zeptomail.com/v1.1/email",
  us: "https://api.zeptomail.com/v1.1/email",
  eu: "https://api.zeptomail.eu/v1.1/email",
  au: "https://api.zeptomail.com.au/v1.1/email",
  jp: "https://api.zeptomail.jp/v1.1/email",
  ca: "https://api.zeptomail.ca/v1.1/email",
  sa: "https://api.zeptomail.sa/v1.1/email",
});

export function resolveZeptoMailApiUrl({ apiUrl = "", region = "" } = {}) {
  const explicit = String(apiUrl || "").trim();
  if (explicit) return explicit;
  const key = String(region || "").trim().toLowerCase();
  if (key && REGION_API_URLS[key]) return REGION_API_URLS[key];
  return DEFAULT_ZEPTOMAIL_API_URL;
}

/**
 * Accepts either a raw Send Mail Token or a pasted `Zoho-enczapikey <token>` header value.
 */
export function normalizeZeptoMailToken(raw) {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return "";
  return trimmed.replace(/^zoho-enczapikey\s+/i, "").trim();
}

/**
 * Parses `"Display Name <addr@domain>"` or `"addr@domain"` into ZeptoMail address object.
 */
export function parseZeptoMailAddress(raw) {
  const s = String(raw || "").trim();
  const match = s.match(/^(.*?)<([^>]+)>$/);
  if (match) {
    const name = match[1].trim().replace(/^["']|["']$/g, "");
    const address = match[2].trim();
    return name ? { address, name } : { address };
  }
  return { address: s };
}

function extractZeptoMailError(data, status) {
  const code = data?.error?.code ? String(data.error.code).trim() : "";
  const detailMsg = data?.error?.details?.[0]?.message
    ? String(data.error.details[0].message).trim()
    : "";
  const detailTarget = data?.error?.details?.[0]?.target
    ? String(data.error.details[0].target).trim()
    : "";
  const baseMsg = data?.error?.message
    ? String(data.error.message).trim()
    : data?.message
      ? String(data.message).trim()
      : `ZeptoMail HTTP ${status}`;

  const msg = detailMsg
    ? detailTarget
      ? `${detailMsg} (${detailTarget})`
      : detailMsg
    : baseMsg;

  return code ? `${code}: ${msg}` : msg;
}

export function createZeptoMailEmailProvider({
  apiKey = process.env.ZEPTOMAIL_API_KEY || process.env.ZEPTOMAIL_TOKEN || "",
  from = "",
  apiUrl = resolveZeptoMailApiUrl({
    apiUrl: process.env.ZEPTOMAIL_API_URL,
    region: process.env.ZEPTOMAIL_REGION,
  }),
  bounceAddress = process.env.ZEPTOMAIL_BOUNCE_ADDRESS || "",
  fetchImpl = fetch,
} = {}) {
  const token = normalizeZeptoMailToken(apiKey);
  const configured = Boolean(token);
  const resolvedUrl = resolveZeptoMailApiUrl({ apiUrl });
  const trimmedBounce = String(bounceAddress || "").trim();

  return {
    name: configured ? "zeptomail" : "zeptomail-unconfigured",
    supportsAbort: true,
    async send({ to, subject, body, html, replyTo, idempotencyKey, signal }) {
      if (!configured) {
        return {
          ok: true,
          skipped: true,
          providerName: "zeptomail-unconfigured",
          providerMessageId: null,
          reason: "ZEPTOMAIL_API_KEY not configured",
        };
      }
      if (!from || typeof from !== "string" || !from.includes("@")) {
        return {
          ok: false,
          providerName: "zeptomail",
          providerMessageId: null,
          error: "Sender email address (from) is required.",
        };
      }
      if (!to || typeof to !== "string" || !to.includes("@")) {
        return {
          ok: false,
          providerName: "zeptomail",
          providerMessageId: null,
          error: "Valid recipient email address is required.",
        };
      }

      const parsedFrom = parseZeptoMailAddress(from);
      const parsedTo = parseZeptoMailAddress(to);
      if (!parsedFrom.address.includes("@")) {
        return {
          ok: false,
          providerName: "zeptomail",
          providerMessageId: null,
          error: "Sender email address (from) is required.",
        };
      }
      if (!parsedTo.address.includes("@")) {
        return {
          ok: false,
          providerName: "zeptomail",
          providerMessageId: null,
          error: "Valid recipient email address is required.",
        };
      }

      const payload = {
        from: parsedFrom,
        to: [{ email_address: parsedTo }],
        subject: String(subject || "MFC Notification"),
        textbody: String(body || ""),
      };
      if (html && typeof html === "string") {
        payload.htmlbody = html;
      }
      if (replyTo && typeof replyTo === "string" && replyTo.includes("@")) {
        payload.reply_to = [parseZeptoMailAddress(replyTo)];
      }
      if (idempotencyKey) {
        payload.client_reference = String(idempotencyKey).slice(0, 128);
      }
      if (trimmedBounce && trimmedBounce.includes("@")) {
        payload.bounce_address = trimmedBounce;
      }

      const res = await fetchImpl(resolvedUrl, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Authorization: `Zoho-enczapikey ${token}`,
        },
        signal,
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return {
          ok: false,
          providerName: "zeptomail",
          providerMessageId: null,
          error: extractZeptoMailError(data, res.status),
        };
      }

      return {
        ok: true,
        providerName: "zeptomail",
        providerMessageId: data?.request_id ?? data?.data?.[0]?.request_id ?? null,
      };
    },
  };
}
