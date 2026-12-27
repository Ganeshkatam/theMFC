import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";

const WEB_ROOT = path.resolve(import.meta.dirname, "..");

const CANONICAL_ROUTES = [
  "privacy-policy",
  "terms-and-conditions",
  "refund-and-cancellation-policy",
  "delivery-policy",
  "cookie-policy",
];

test("all 5 canonical legal policy routes exist and old aliases are removed", async () => {
  for (const slug of CANONICAL_ROUTES) {
    const file = path.join(WEB_ROOT, "src/app", slug, "page.tsx");
    const content = await fs.readFile(file, "utf-8");
    assert.match(content, new RegExp(`slug="${slug}"`));
    assert.doesNotMatch(content, /\b(sweets?|bakery|catering)\b/i);
  }

  for (const oldSlug of ["privacy", "terms", "refund-policy"]) {
    const exists = await fs
      .access(path.join(WEB_ROOT, "src/app", oldSlug))
      .then(() => true)
      .catch(() => false);
    assert.equal(exists, false, `Legacy route /${oldSlug} should be removed`);
  }
});

test("footer, registration, checkout, and cookie banner link canonical legal routes", async () => {
  const [footer, registerView, checkoutClient, cookieBanner] = await Promise.all([
    fs.readFile(path.join(WEB_ROOT, "src/components/SiteFooter.tsx"), "utf-8"),
    fs.readFile(path.join(WEB_ROOT, "src/components/auth/RegisterView.tsx"), "utf-8"),
    fs.readFile(path.join(WEB_ROOT, "src/features/checkout/CheckoutClient.tsx"), "utf-8"),
    fs.readFile(path.join(WEB_ROOT, "src/components/CookieBanner.tsx"), "utf-8"),
  ]);

  for (const slug of CANONICAL_ROUTES) {
    assert.match(footer, new RegExp(`"/${slug}"`), `Footer must link /${slug}`);
  }
  assert.match(footer, /"\/faq"/);

  assert.match(registerView, /href="\/terms-and-conditions"/);
  assert.match(registerView, /href="\/privacy-policy"/);
  assert.match(registerView, /register\(name\.trim\(\),\s*clean,\s*password,\s*true\)/);

  assert.match(checkoutClient, /href="\/terms-and-conditions"/);
  assert.match(checkoutClient, /href="\/refund-and-cancellation-policy"/);
  assert.match(checkoutClient, /href="\/delivery-policy"/);

  assert.match(cookieBanner, /href="\/cookie-policy"/);
});
