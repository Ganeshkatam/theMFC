import assert from "node:assert/strict";
import http from "node:http";
import test from "node:test";
import {
  DEFAULT_ZEPTOMAIL_API_URL,
  createZeptoMailEmailProvider,
  normalizeZeptoMailToken,
  parseZeptoMailAddress,
  resolveZeptoMailApiUrl,
} from "../lib/zeptomailProvider.mjs";
import {
  getEmailProviderKind,
  getZeptoMailCredentials,
} from "../lib/emailIdentities.mjs";
import {
  createDefaultEmailProvider,
  createNotificationDispatcher,
} from "../lib/notificationProviders.mjs";

test("ZeptoMail helpers normalize tokens, parse addresses, and resolve region URLs", () => {
  assert.equal(normalizeZeptoMailToken("  abc123token  "), "abc123token");
  assert.equal(normalizeZeptoMailToken("Zoho-enczapikey abc123token"), "abc123token");
  assert.equal(normalizeZeptoMailToken("zoho-enczapikey   xyz789"), "xyz789");
  assert.equal(normalizeZeptoMailToken(""), "");

  assert.deepEqual(
    parseZeptoMailAddress("MFC Notifications <noreply@mfc.grkone.in>"),
    { address: "noreply@mfc.grkone.in", name: "MFC Notifications" }
  );
  assert.deepEqual(
    parseZeptoMailAddress('"MFC Orders" <orders@mfc.grkone.in>'),
    { address: "orders@mfc.grkone.in", name: "MFC Orders" }
  );
  assert.deepEqual(
    parseZeptoMailAddress("support@mfc.grkone.in"),
    { address: "support@mfc.grkone.in" }
  );

  assert.equal(resolveZeptoMailApiUrl({}), DEFAULT_ZEPTOMAIL_API_URL);
  assert.equal(resolveZeptoMailApiUrl({ region: "com" }), "https://api.zeptomail.com/v1.1/email");
  assert.equal(resolveZeptoMailApiUrl({ region: "eu" }), "https://api.zeptomail.eu/v1.1/email");
  assert.equal(
    resolveZeptoMailApiUrl({ apiUrl: "https://custom.zeptomail.example/v1.1/email", region: "eu" }),
    "https://custom.zeptomail.example/v1.1/email"
  );
});

test("ZeptoMail adapter skips safely when unconfigured and fails closed without sender or recipient", async () => {
  const unconf = createZeptoMailEmailProvider({ apiKey: "", from: "" });
  assert.equal(unconf.name, "zeptomail-unconfigured");
  assert.equal(unconf.supportsAbort, true);
  const skipRes = await unconf.send({ to: "a@b.com", subject: "Hi", body: "Test" });
  assert.equal(skipRes.ok, true);
  assert.equal(skipRes.skipped, true);

  const missingFrom = createZeptoMailEmailProvider({ apiKey: "zm_tok", from: "" });
  const noFromRes = await missingFrom.send({ to: "a@b.com", subject: "Hi", body: "Test" });
  assert.equal(noFromRes.ok, false);
  assert.match(noFromRes.error, /Sender email address/i);

  const missingTo = createZeptoMailEmailProvider({
    apiKey: "zm_tok",
    from: "MFC Orders <orders@mfc.grkone.in>",
  });
  const noToRes = await missingTo.send({ to: "invalid", subject: "Hi", body: "Test" });
  assert.equal(noToRes.ok, false);
  assert.match(noToRes.error, /recipient email address/i);
});

test("ZeptoMail adapter sends Zoho-enczapikey header, v1.1 payload fields, and extracts request_id", async () => {
  let captured = null;
  const provider = createZeptoMailEmailProvider({
    apiKey: "Zoho-enczapikey test_send_mail_token",
    from: "MFC Orders <orders@mfc.grkone.in>",
    apiUrl: "https://api.zeptomail.in/v1.1/email",
    bounceAddress: "bounce@bounce.mfc.grkone.in",
    fetchImpl: async (url, opts) => {
      captured = { url, headers: opts.headers, body: JSON.parse(opts.body) };
      return {
        ok: true,
        status: 201,
        async json() {
          return {
            data: [{ code: "EM_104", message: "Email request received" }],
            message: "OK",
            request_id: "2d6f.req.12345",
          };
        },
      };
    },
  });

  const sent = await provider.send({
    to: "Asha <asha@example.com>",
    subject: "Order Accepted",
    body: "Your order is confirmed.",
    html: "<p>Your order is confirmed.</p>",
    replyTo: "MFC Customer Support <support@mfc.grkone.in>",
    idempotencyKey: "obx_42:email",
  });

  assert.equal(sent.ok, true);
  assert.equal(sent.providerName, "zeptomail");
  assert.equal(sent.providerMessageId, "2d6f.req.12345");
  assert.equal(captured.url, "https://api.zeptomail.in/v1.1/email");
  assert.equal(captured.headers.Authorization, "Zoho-enczapikey test_send_mail_token");
  assert.equal(captured.headers.Accept, "application/json");
  assert.equal(captured.headers["Content-Type"], "application/json");
  assert.deepEqual(captured.body.from, {
    address: "orders@mfc.grkone.in",
    name: "MFC Orders",
  });
  assert.deepEqual(captured.body.to, [
    { email_address: { address: "asha@example.com", name: "Asha" } },
  ]);
  assert.equal(captured.body.subject, "Order Accepted");
  assert.equal(captured.body.textbody, "Your order is confirmed.");
  assert.equal(captured.body.htmlbody, "<p>Your order is confirmed.</p>");
  assert.deepEqual(captured.body.reply_to, [
    { address: "support@mfc.grkone.in", name: "MFC Customer Support" },
  ]);
  assert.equal(captured.body.client_reference, "obx_42:email");
  assert.equal(captured.body.bounce_address, "bounce@bounce.mfc.grkone.in");
});

test("ZeptoMail adapter parses structured API errors without leaking token", async () => {
  const provider = createZeptoMailEmailProvider({
    apiKey: "super_secret_zm_token",
    from: "MFC Notifications <noreply@mfc.grkone.in>",
    fetchImpl: async () => ({
      ok: false,
      status: 400,
      async json() {
        return {
          error: {
            code: "TM_4001",
            message: "Domain not verified",
            details: [{ code: "SM_111", message: "From address is not verified", target: "from" }],
          },
        };
      },
    }),
  });

  const res = await provider.send({
    to: "user@example.com",
    subject: "Verify",
    body: "Verify link",
  });
  assert.equal(res.ok, false);
  assert.equal(res.providerName, "zeptomail");
  assert.equal(res.error, "TM_4001: From address is not verified (from)");
  assert.ok(!res.error.includes("super_secret_zm_token"));
});

test("ZeptoMail timeout terminates actual underlying HTTP request via AbortSignal", async () => {
  let serverClosed = false;
  const srv = http.createServer((req, res) => {
    req.on("close", () => {
      serverClosed = true;
    });
    // Intentionally hang past dispatcher timeout
    setTimeout(() => {
      if (!res.writableEnded) res.end(JSON.stringify({ request_id: "late" }));
    }, 2000).unref();
  });

  await new Promise((resolve) => srv.listen(0, "127.0.0.1", resolve));
  const addr = srv.address();
  const apiUrl = `http://127.0.0.1:${addr.port}/v1.1/email`;

  try {
    const provider = createZeptoMailEmailProvider({
      apiKey: "zm_timeout_test",
      from: "MFC Notifications <noreply@mfc.grkone.in>",
      apiUrl,
    });
    const dispatcher = createNotificationDispatcher({ email: provider, timeoutMs: 50 });
    const res = await dispatcher.dispatch("email", {
      to: "user@example.com",
      subject: "Slow",
      body: "Slow body",
    });
    assert.equal(res.ok, false);
    assert.equal(res.code, "PROVIDER_TIMEOUT");
    assert.equal(res.cancellable, true);
    await new Promise((r) => setTimeout(r, 80));
    assert.equal(serverClosed, true);
  } finally {
    await new Promise((resolve) => srv.close(resolve));
  }
});

test("Email provider selection and ZeptoMail credential resolution prioritize ZeptoMail over legacy Resend", () => {
  assert.equal(getEmailProviderKind({}), "zeptomail");
  assert.equal(getEmailProviderKind({ RESEND_API_KEY: "re_old" }), "resend");
  assert.equal(
    getEmailProviderKind({ RESEND_API_KEY: "re_old", ZEPTOMAIL_API_KEY: "zm_new" }),
    "zeptomail"
  );
  assert.equal(
    getEmailProviderKind({ ZEPTOMAIL_API_KEY: "zm_new", EMAIL_PROVIDER: "resend" }),
    "resend"
  );
  assert.equal(
    getEmailProviderKind({ RESEND_API_KEY: "re_old", EMAIL_PROVIDER: "zeptomail" }),
    "zeptomail"
  );

  const env = {
    ZEPTOMAIL_API_KEY: "zm_shared",
    ZEPTOMAIL_API_KEY_ORDERS: "zm_orders",
    ZEPTOMAIL_REGION: "in",
    ZEPTOMAIL_BOUNCE_ADDRESS: "bounce@mfc.grkone.in",
  };
  assert.equal(getZeptoMailCredentials("orders", env).apiKey, "zm_orders");
  assert.equal(getZeptoMailCredentials("notifications", env).apiKey, "zm_shared");
  assert.equal(getZeptoMailCredentials("notifications", env).region, "in");
  assert.equal(getZeptoMailCredentials("notifications", env).bounceAddress, "bounce@mfc.grkone.in");

  // Default provider picks ZeptoMail when ZEPTOMAIL_API_KEY is set
  const prevEmailProvider = process.env.EMAIL_PROVIDER;
  const prevZeptoKey = process.env.ZEPTOMAIL_API_KEY;
  try {
    delete process.env.EMAIL_PROVIDER;
    process.env.ZEPTOMAIL_API_KEY = "zm_test_default";
    const defaultProvider = createDefaultEmailProvider();
    assert.equal(defaultProvider.name, "zeptomail");
  } finally {
    if (prevEmailProvider === undefined) delete process.env.EMAIL_PROVIDER;
    else process.env.EMAIL_PROVIDER = prevEmailProvider;
    if (prevZeptoKey === undefined) delete process.env.ZEPTOMAIL_API_KEY;
    else process.env.ZEPTOMAIL_API_KEY = prevZeptoKey;
  }
});
