import assert from "node:assert/strict";
import test from "node:test";
import {
  buildAuthHref,
  buildQrCheckoutHref,
  sanitizeNextPath,
} from "../src/lib/safeRedirect.ts";

test("sanitizeNextPath allows safe same-origin paths and blocks open redirects", () => {
  assert.equal(
    sanitizeNextPath("/checkout?branch=thagarapuvalasa&table=T1"),
    "/checkout?branch=thagarapuvalasa&table=T1"
  );
  assert.equal(sanitizeNextPath("/qr/thagarapuvalasa?table=T4"), "/qr/thagarapuvalasa?table=T4");
  assert.equal(sanitizeNextPath("/account"), "/account");

  // Dangerous inputs must be rejected
  assert.equal(sanitizeNextPath("//evil.com/phish"), null);
  assert.equal(sanitizeNextPath("https://evil.com/checkout"), null);
  assert.equal(sanitizeNextPath("http://localhost:3000/checkout"), null);
  assert.equal(sanitizeNextPath("javascript:alert(1)"), null);
  assert.equal(sanitizeNextPath("/\\evil.com"), null);
  assert.equal(sanitizeNextPath("/checkout\r\nSet-Cookie: evil=1"), null);
  assert.equal(sanitizeNextPath(""), null);
  assert.equal(sanitizeNextPath("   "), null);
  assert.equal(sanitizeNextPath("/" + "a".repeat(600)), null);
});

test("buildAuthHref and buildQrCheckoutHref encode QR return context cleanly", () => {
  const checkoutHref = buildQrCheckoutHref("thagarapuvalasa", "T 1");
  assert.equal(checkoutHref, "/checkout?branch=thagarapuvalasa&table=T%201");
  assert.equal(
    buildAuthHref("/login", checkoutHref),
    "/login?next=%2Fcheckout%3Fbranch%3Dthagarapuvalasa%26table%3DT%25201"
  );
  assert.equal(buildAuthHref("/register", "https://evil.com"), "/register");
  assert.equal(buildAuthHref("/verify-email", "/checkout"), "/verify-email?next=%2Fcheckout");
  assert.equal(buildAuthHref("/reset-password", "/orders"), "/reset-password?next=%2Forders");
  assert.equal(
    buildAuthHref("/login", "/orders", { reason: "session-expired" }),
    "/login?next=%2Forders&reason=session-expired"
  );
});
