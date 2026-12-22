import assert from "node:assert/strict";
import test from "node:test";
import {
  getEmailIdentity,
  listPublicEmailIdentities,
} from "../lib/emailIdentities.mjs";
import {
  renderNotificationEmail,
  renderOrderEmail,
} from "../lib/emailTemplates.mjs";
import { createResendEmailProvider } from "../lib/resendProvider.mjs";

test("MFC email directory defines exactly 4 business accounts and excludes personal owner inbox", () => {
  const all = listPublicEmailIdentities({});
  assert.equal(all.length, 4);
  assert.deepEqual(
    all.map((i) => i.formatted),
    [
      "MFC Notifications <noreply@mfc.grkone.in>",
      "MFC Orders <orders@mfc.grkone.in>",
      "MFC Customer Support <support@mfc.grkone.in>",
      "MFC Accounts <accounts@mfc.grkone.in>",
    ]
  );
  assert.equal(getEmailIdentity("notifications", {}).allowReply, false);
  assert.equal(getEmailIdentity("orders", {}).allowReply, true);
  assert.equal(getEmailIdentity("support", {}).allowReply, true);
  assert.equal(getEmailIdentity("accounts", {}).allowReply, true);
  assert.ok(!JSON.stringify(all).includes("zohomail.in"));
});

test("Notification and Order HTML templates are distinctly branded and escape untrusted input", () => {
  const authHtml = renderNotificationEmail({
    title: "Email Verification",
    greetingName: '<script>alert("xss")</script>',
    introLines: ["Verify your email"],
    ctaLabel: "Verify",
    ctaUrl: "https://mfc.grkone.in/verify-email?token=tok123",
    expiryText: "24 hours",
  });
  assert.ok(authHtml.includes("MFC Notifications"));
  assert.ok(authHtml.includes("Automated Security Notice"));
  assert.ok(authHtml.includes("noreply@mfc.grkone.in"));
  assert.ok(authHtml.includes("support@mfc.grkone.in"));
  assert.ok(!authHtml.includes("<script>alert"));
  assert.ok(authHtml.includes("&lt;script&gt;"));
  assert.ok(!authHtml.includes("zohomail.in"));

  const orderHtml = renderOrderEmail({
    eventType: "ORDER_REJECTED",
    orderId: "T-20261222-001",
    branchName: "<b>Thagarapuvalasa</b>",
    subject: "Order Update",
    message: "Your order could not be fulfilled.",
    reason: 'Out of stock <img src=x onerror=alert(1)>',
  });
  assert.ok(orderHtml.includes("MFC Orders"));
  assert.ok(orderHtml.includes("Unable to Fulfill"));
  assert.ok(orderHtml.includes("T-20261222-001"));
  assert.ok(orderHtml.includes("support@mfc.grkone.in"));
  assert.ok(orderHtml.includes("accounts@mfc.grkone.in"));
  assert.ok(!orderHtml.includes("<img src=x"));
  assert.ok(!orderHtml.includes("zohomail.in"));

  const deliveredHtml = renderOrderEmail({
    eventType: "DELIVERY_DELIVERED",
    orderId: "T-20261222-002",
    branchName: "Thagarapuvalasa",
    subject: "MFC Order T-20261222-002 Delivered",
    message: "Your order T-20261222-002 from Thagarapuvalasa has been delivered. Enjoy your meal!",
  });
  assert.ok(deliveredHtml.includes("Delivered"));
  assert.ok(deliveredHtml.includes("T-20261222-002"));
  assert.ok(!deliveredHtml.includes("Order Received"));
});

test("Resend adapter sends html + reply_to and fails closed with no default sender", async () => {
  const prevDefault = process.env.RESEND_FROM_EMAIL;
  process.env.RESEND_FROM_EMAIL = "orders@mfc.grkone.in";
  try {
    const omittedFrom = createResendEmailProvider({ apiKey: "re_test" });
    const omittedRes = await omittedFrom.send({
      to: "cust@example.com",
      subject: "Hi",
      body: "Body",
    });
    assert.equal(omittedRes.ok, false);
    assert.match(omittedRes.error, /Sender email address/i);
  } finally {
    if (prevDefault === undefined) delete process.env.RESEND_FROM_EMAIL;
    else process.env.RESEND_FROM_EMAIL = prevDefault;
  }

  const missingFrom = createResendEmailProvider({ apiKey: "re_test", from: "" });
  const failRes = await missingFrom.send({
    to: "cust@example.com",
    subject: "Hi",
    body: "Body",
  });
  assert.equal(failRes.ok, false);
  assert.match(failRes.error, /Sender email address/i);

  let sentPayload = null;
  const okProvider = createResendEmailProvider({
    apiKey: "re_test",
    from: "MFC Orders <orders@mfc.grkone.in>",
    fetchImpl: async (_url, opts) => {
      sentPayload = JSON.parse(opts.body);
      return {
        ok: true,
        status: 200,
        async json() {
          return { id: "re_branded_1" };
        },
      };
    },
  });
  const okRes = await okProvider.send({
    to: "cust@example.com",
    subject: "Order Accepted",
    body: "Accepted",
    html: "<p>Accepted</p>",
    replyTo: "support@mfc.grkone.in",
    idempotencyKey: "obx_1:email",
  });
  assert.equal(okRes.ok, true);
  assert.equal(sentPayload.from, "MFC Orders <orders@mfc.grkone.in>");
  assert.equal(sentPayload.html, "<p>Accepted</p>");
  assert.equal(sentPayload.reply_to, "support@mfc.grkone.in");
});
