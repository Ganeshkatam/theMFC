import { getEmailIdentity } from "./emailIdentities.mjs";

/**
 * Distinct branded HTML + plain-text email templates for MFC identities.
 * Uses MFC's warm cream, terracotta, and espresso palette.
 * All dynamic fields are strictly HTML-escaped to prevent injection/XSS.
 */

const COLORS = Object.freeze({
  brandPrimary: "#C2410C",
  brandDark: "#431407",
  bgPage: "#FFF7ED",
  bgCard: "#FFFFFF",
  bgMuted: "#FFEDD5",
  border: "#FED7AA",
  textPrimary: "#1C1917",
  textSecondary: "#57534E",
  successBg: "#DCFCE7",
  successText: "#166534",
  dangerBg: "#FEE2E2",
  dangerText: "#991B1B",
  infoBg: "#E0F2FE",
  infoText: "#075985",
});

export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function sanitizeHref(url) {
  try {
    const u = new URL(String(url));
    if (u.protocol === "https:" || u.protocol === "http:") return u.toString();
  } catch {}
  return "#";
}

function wrapLayout({ headerTitle, headerSubtitle, badgeText, bodyHtml, footerHtml, accentColor = COLORS.brandPrimary }) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(headerTitle)}</title>
</head>
<body style="margin:0;padding:0;background:${COLORS.bgPage};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:${COLORS.textPrimary};">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:${COLORS.bgPage};padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:${COLORS.bgCard};border:1px solid ${COLORS.border};border-radius:14px;overflow:hidden;">
          <tr>
            <td style="background:${COLORS.brandDark};padding:22px 28px;border-bottom:4px solid ${accentColor};">
              <div style="font-size:11px;letter-spacing:0.12em;text-transform:uppercase;color:${COLORS.border};font-weight:700;">Sri Manikanta &bull; MFC</div>
              <div style="font-size:20px;font-weight:700;color:#FFFFFF;margin-top:4px;">${escapeHtml(headerTitle)}</div>
              ${headerSubtitle ? `<div style="font-size:13px;color:${COLORS.bgMuted};margin-top:4px;">${escapeHtml(headerSubtitle)}</div>` : ""}
              ${badgeText ? `<div style="display:inline-block;margin-top:12px;padding:4px 10px;border-radius:999px;background:${accentColor};color:#FFFFFF;font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;">${escapeHtml(badgeText)}</div>` : ""}
            </td>
          </tr>
          <tr>
            <td style="padding:28px;">
              ${bodyHtml}
            </td>
          </tr>
          <tr>
            <td style="padding:18px 28px;background:${COLORS.bgPage};border-top:1px solid ${COLORS.border};font-size:12px;line-height:1.55;color:${COLORS.textSecondary};">
              ${footerHtml}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

/**
 * Identity: MFC Notifications <noreply@mfc.grkone.in>
 * Automated account, verification, password reset, and security emails.
 */
export function renderNotificationEmail({
  title,
  greetingName,
  introLines = [],
  ctaLabel = null,
  ctaUrl = null,
  expiryText = null,
  securityNote = "If you did not request this action, you can safely ignore this email.",
}) {
  const support = getEmailIdentity("support");
  const safeName = escapeHtml(String(greetingName || "Customer").trim().slice(0, 80));
  const paragraphs = introLines
    .map(
      (line) =>
        `<p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:${COLORS.textPrimary};">${escapeHtml(line)}</p>`
    )
    .join("");

  const safeHref = ctaUrl ? escapeHtml(sanitizeHref(ctaUrl)) : null;
  const ctaBlock =
    ctaLabel && safeHref
      ? `<div style="margin:22px 0;">
          <a href="${safeHref}" style="display:inline-block;background:${COLORS.brandPrimary};color:#FFFFFF;text-decoration:none;font-size:14px;font-weight:700;padding:12px 24px;border-radius:8px;">${escapeHtml(ctaLabel)}</a>
        </div>
        <p style="margin:0 0 14px;font-size:12px;line-height:1.5;color:${COLORS.textSecondary};word-break:break-all;">Or copy this link into your browser:<br /><a href="${safeHref}" style="color:${COLORS.brandPrimary};">${safeHref}</a></p>`
      : "";

  const expiryBlock = expiryText
    ? `<p style="margin:0 0 14px;padding:10px 14px;background:${COLORS.bgPage};border:1px solid ${COLORS.border};border-radius:8px;font-size:13px;color:${COLORS.brandDark};"><strong>Expires:</strong> ${escapeHtml(expiryText)}</p>`
    : "";

  const bodyHtml = `
    <p style="margin:0 0 14px;font-size:15px;font-weight:600;color:${COLORS.brandDark};">Hello ${safeName},</p>
    ${paragraphs}
    ${ctaBlock}
    ${expiryBlock}
    <p style="margin:18px 0 0;font-size:12px;line-height:1.5;color:${COLORS.textSecondary};">${escapeHtml(securityNote)}</p>
  `;

  const footerHtml = `
    <div style="font-weight:700;color:${COLORS.brandDark};">MFC Notifications</div>
    <div>Sri Manikanta Sweets, Bakery &amp; Catering LLP</div>
    <div style="margin-top:8px;">This is an automated message from <strong>noreply@mfc.grkone.in</strong> &mdash; please do not reply directly.</div>
    <div>Need help with your account? Contact <a href="mailto:${escapeHtml(support.address)}" style="color:${COLORS.brandPrimary};text-decoration:none;font-weight:600;">${escapeHtml(support.address)}</a>.</div>
  `;

  return wrapLayout({
    headerTitle: "MFC Notifications",
    headerSubtitle: title,
    badgeText: "Automated Security Notice",
    bodyHtml,
    footerHtml,
    accentColor: "#9A3412",
  });
}

function getOrderStatusStyle(eventType) {
  if (eventType === "ORDER_ACCEPTED") {
    return { label: "Accepted", bg: COLORS.successBg, fg: COLORS.successText };
  }
  if (eventType === "DELIVERY_DELIVERED") {
    return { label: "Delivered", bg: COLORS.successBg, fg: COLORS.successText };
  }
  if (eventType === "ORDER_REJECTED") {
    return { label: "Unable to Fulfill", bg: COLORS.dangerBg, fg: COLORS.dangerText };
  }
  return { label: "Order Received", bg: COLORS.infoBg, fg: COLORS.infoText };
}

/**
 * Identity: MFC Orders <orders@mfc.grkone.in>
 * Replies route to MFC Customer Support <support@mfc.grkone.in>.
 */
export function renderOrderEmail({
  eventType,
  orderId,
  branchName,
  subject,
  message,
  reason = "",
}) {
  const support = getEmailIdentity("support");
  const accounts = getEmailIdentity("accounts");
  const pill = getOrderStatusStyle(eventType);

  const reasonBlock = reason
    ? `<div style="margin:16px 0 0;padding:12px 14px;background:${COLORS.dangerBg};border-radius:8px;font-size:13px;color:${COLORS.dangerText};"><strong>Reason:</strong> ${escapeHtml(reason)}</div>`
    : "";

  const bodyHtml = `
    <div style="margin-bottom:18px;">
      <span style="display:inline-block;padding:4px 10px;border-radius:999px;background:${pill.bg};color:${pill.fg};font-size:11px;font-weight:700;letter-spacing:0.05em;text-transform:uppercase;">${escapeHtml(pill.label)}</span>
    </div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 18px;border:1px solid ${COLORS.border};border-radius:10px;background:${COLORS.bgPage};">
      <tr>
        <td style="padding:12px 16px;border-bottom:1px solid ${COLORS.border};font-size:12px;color:${COLORS.textSecondary};">Order ID</td>
        <td align="right" style="padding:12px 16px;border-bottom:1px solid ${COLORS.border};font-size:14px;font-weight:700;color:${COLORS.brandDark};">${escapeHtml(orderId)}</td>
      </tr>
      <tr>
        <td style="padding:12px 16px;font-size:12px;color:${COLORS.textSecondary};">Branch</td>
        <td align="right" style="padding:12px 16px;font-size:13px;font-weight:600;color:${COLORS.textPrimary};">${escapeHtml(branchName || "MFC")}</td>
      </tr>
    </table>
    <p style="margin:0;font-size:14px;line-height:1.6;color:${COLORS.textPrimary};">${escapeHtml(message)}</p>
    ${reasonBlock}
    <p style="margin:22px 0 0;font-size:13px;line-height:1.5;color:${COLORS.textSecondary};">Thank you for choosing Sri Manikanta (MFC) &mdash; crafted fresh since 1996.</p>
  `;

  const footerHtml = `
    <div style="font-weight:700;color:${COLORS.brandDark};">MFC Orders</div>
    <div>Sri Manikanta Sweets, Bakery &amp; Catering LLP</div>
    <div style="margin-top:8px;">Questions or order issues? Reply to this email or write to <a href="mailto:${escapeHtml(support.address)}" style="color:${COLORS.brandPrimary};text-decoration:none;font-weight:600;">${escapeHtml(support.address)}</a>.</div>
    <div>Billing, refunds &amp; payment enquiries: <a href="mailto:${escapeHtml(accounts.address)}" style="color:${COLORS.brandPrimary};text-decoration:none;font-weight:600;">${escapeHtml(accounts.address)}</a>.</div>
  `;

  return wrapLayout({
    headerTitle: "MFC Orders",
    headerSubtitle: subject || `Order ${orderId} Update`,
    badgeText: `Order #${orderId}`,
    bodyHtml,
    footerHtml,
    accentColor: COLORS.brandPrimary,
  });
}
