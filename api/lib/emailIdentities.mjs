/**
 * Centralized MFC Public Email Identity Registry.
 *
 * Directory:
 *   - notifications : MFC Notifications <noreply@mfc.grkone.in>       (verification, password reset, security alerts)
 *   - orders        : MFC Orders <orders@mfc.grkone.in>               (order confirmations, updates, cancellations)
 *   - support       : MFC Customer Support <support@mfc.grkone.in>    (complaints, queries, customer assistance)
 *   - accounts      : MFC Accounts <accounts@mfc.grkone.in>           (billing, payments, refunds, financial enquiries)
 *
 * NOTE: The private owner account (MFC Administrator) is intentionally excluded from
 * public outgoing senders and customer-facing templates.
 */

const DEFAULT_IDENTITIES = Object.freeze({
  notifications: Object.freeze({
    key: "notifications",
    displayName: "MFC Notifications",
    defaultAddress: "noreply@mfc.grkone.in",
    envKeys: ["MFC_EMAIL_NOTIFICATIONS"],
    apiKeyEnv: "RESEND_API_KEY_NOTIFICATIONS",
    zeptoApiKeyEnv: "ZEPTOMAIL_API_KEY_NOTIFICATIONS",
    webhookSecretEnv: "RESEND_WEBHOOK_SECRET_NOTIFICATIONS",
    allowReply: false,
  }),
  orders: Object.freeze({
    key: "orders",
    displayName: "MFC Orders",
    defaultAddress: "orders@mfc.grkone.in",
    envKeys: ["MFC_EMAIL_ORDERS"],
    apiKeyEnv: "RESEND_API_KEY_ORDERS",
    zeptoApiKeyEnv: "ZEPTOMAIL_API_KEY_ORDERS",
    webhookSecretEnv: "RESEND_WEBHOOK_SECRET_ORDERS",
    allowReply: true,
  }),
  support: Object.freeze({
    key: "support",
    displayName: "MFC Customer Support",
    defaultAddress: "support@mfc.grkone.in",
    envKeys: ["MFC_EMAIL_SUPPORT"],
    apiKeyEnv: "RESEND_API_KEY_SUPPORT",
    zeptoApiKeyEnv: "ZEPTOMAIL_API_KEY_SUPPORT",
    webhookSecretEnv: "RESEND_WEBHOOK_SECRET_SUPPORT",
    allowReply: true,
  }),
  accounts: Object.freeze({
    key: "accounts",
    displayName: "MFC Accounts",
    defaultAddress: "accounts@mfc.grkone.in",
    envKeys: ["MFC_EMAIL_ACCOUNTS"],
    apiKeyEnv: "RESEND_API_KEY_ACCOUNTS",
    zeptoApiKeyEnv: "ZEPTOMAIL_API_KEY_ACCOUNTS",
    webhookSecretEnv: "RESEND_WEBHOOK_SECRET_ACCOUNTS",
    allowReply: true,
  }),
});

/**
 * Strips any existing display-name wrapper (`Name <addr>`) to extract bare email address.
 */
function extractAddress(raw) {
  const s = String(raw || "").trim();
  const match = s.match(/<([^>]+)>/);
  return (match ? match[1] : s).trim().toLowerCase();
}

export function getEmailIdentity(key, env = process.env) {
  const def = DEFAULT_IDENTITIES[key];
  if (!def) {
    throw new Error(`Unknown MFC email identity '${key}'.`);
  }

  let configured = "";
  for (const envKey of def.envKeys) {
    const val = String(env[envKey] || "").trim();
    if (val) {
      configured = val;
      break;
    }
  }

  const address = extractAddress(configured || def.defaultAddress);
  const formatted = configured.includes("<")
    ? configured
    : `${def.displayName} <${address}>`;

  return {
    key: def.key,
    displayName: def.displayName,
    address,
    formatted,
    allowReply: def.allowReply,
    apiKeyEnv: def.apiKeyEnv,
    webhookSecretEnv: def.webhookSecretEnv,
  };
}

/**
 * Resolves independent Resend API key and webhook secret for a specific identity.
 * Falls back to legacy shared RESEND_API_KEY / RESEND_WEBHOOK_SECRET only if the
 * identity-specific variable is unset. Never log or return these values in responses.
 */
export function getEmailIdentityCredentials(key, env = process.env) {
  const def = DEFAULT_IDENTITIES[key];
  if (!def) {
    throw new Error(`Unknown MFC email identity '${key}'.`);
  }
  const apiKey =
    String(env[def.apiKeyEnv] || "").trim() ||
    String(env.RESEND_API_KEY || "").trim();
  const webhookSecret =
    String(env[def.webhookSecretEnv] || "").trim() ||
    String(env.RESEND_WEBHOOK_SECRET || "").trim();
  return { apiKey, webhookSecret };
}

export function listConfiguredWebhookSecrets(env = process.env) {
  const secrets = new Set();
  for (const def of Object.values(DEFAULT_IDENTITIES)) {
    const val = String(env[def.webhookSecretEnv] || "").trim();
    if (val) secrets.add(val);
  }
  const shared = String(env.RESEND_WEBHOOK_SECRET || "").trim();
  if (shared) secrets.add(shared);
  return [...secrets];
}

export function listPublicEmailIdentities(env = process.env) {
  return Object.keys(DEFAULT_IDENTITIES).map((key) => getEmailIdentity(key, env));
}

/**
 * Selects the active transactional email provider.
 *   - Explicit `EMAIL_PROVIDER=zeptomail` or `EMAIL_PROVIDER=resend` always wins.
 *   - Auto-selects `"zeptomail"` when any `ZEPTOMAIL_API_KEY*` / `ZEPTOMAIL_TOKEN` is configured.
 *   - Falls back to `"resend"` only if Resend credentials are present and ZeptoMail is absent.
 *   - Defaults to `"zeptomail"` when unconfigured.
 */
export function getEmailProviderKind(env = process.env) {
  const explicit = String(env.EMAIL_PROVIDER || "").trim().toLowerCase();
  if (explicit === "zeptomail" || explicit === "resend") {
    return explicit;
  }

  const hasZepto =
    Boolean(String(env.ZEPTOMAIL_API_KEY || "").trim()) ||
    Boolean(String(env.ZEPTOMAIL_TOKEN || "").trim()) ||
    Object.values(DEFAULT_IDENTITIES).some((def) =>
      Boolean(String(env[def.zeptoApiKeyEnv] || "").trim())
    );
  if (hasZepto) return "zeptomail";

  const hasResend =
    Boolean(String(env.RESEND_API_KEY || "").trim()) ||
    Object.values(DEFAULT_IDENTITIES).some((def) =>
      Boolean(String(env[def.apiKeyEnv] || "").trim())
    );
  if (hasResend) return "resend";

  return "zeptomail";
}

/**
 * Resolves ZeptoMail Send Mail Token, API URL, and optional bounce address for an identity.
 * Supports either a single shared Mail Agent token (`ZEPTOMAIL_API_KEY` / `ZEPTOMAIL_TOKEN`)
 * or independent per-identity tokens (`ZEPTOMAIL_API_KEY_<IDENTITY>`).
 */
export function getZeptoMailCredentials(key, env = process.env) {
  const def = DEFAULT_IDENTITIES[key];
  if (!def) {
    throw new Error(`Unknown MFC email identity '${key}'.`);
  }
  const apiKey =
    String(env[def.zeptoApiKeyEnv] || "").trim() ||
    String(env.ZEPTOMAIL_API_KEY || "").trim() ||
    String(env.ZEPTOMAIL_TOKEN || "").trim();
  const apiUrl = String(env.ZEPTOMAIL_API_URL || "").trim();
  const region = String(env.ZEPTOMAIL_REGION || "").trim();
  const bounceAddress = String(env.ZEPTOMAIL_BOUNCE_ADDRESS || "").trim();
  return { apiKey, apiUrl, region, bounceAddress };
}
