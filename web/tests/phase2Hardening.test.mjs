import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { resolvePrimaryBranch, serializeJsonLd } from "../src/lib/branchSelection.ts";
import { getPublicApiBase } from "../src/lib/env/index.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_SRC = path.join(__dirname, "..", "src");

test("getPublicApiBase returns empty string in production when unset, never localhost", () => {
  const prevNodeEnv = process.env.NODE_ENV;
  const prevUrl = process.env.NEXT_PUBLIC_MFC_API_URL;
  try {
    process.env.NODE_ENV = "production";
    delete process.env.NEXT_PUBLIC_MFC_API_URL;
    assert.equal(getPublicApiBase(), "");

    process.env.NEXT_PUBLIC_MFC_API_URL = "https://api.mfc.grkone.in///";
    assert.equal(getPublicApiBase(), "https://api.mfc.grkone.in");

    process.env.NODE_ENV = "development";
    delete process.env.NEXT_PUBLIC_MFC_API_URL;
    assert.equal(getPublicApiBase(), "http://localhost:4000");
  } finally {
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNodeEnv;
    if (prevUrl === undefined) delete process.env.NEXT_PUBLIC_MFC_API_URL;
    else process.env.NEXT_PUBLIC_MFC_API_URL = prevUrl;
  }
});

test("resolvePrimaryBranch uses explicit active/config semantics and never selects inactive branches", () => {
  const branches = [
    { id: "sangivalasa", slug: "sangivalasa", active: true, address: "Sangivalasa Rd" },
    { id: "thagarapuvalasa", slug: "thagarapuvalasa", active: true, address: "Bheemili Rd" },
  ];

  // Canonical default selects thagarapuvalasa regardless of input order
  assert.equal(resolvePrimaryBranch(branches, undefined)?.id, "thagarapuvalasa");

  // Explicit env preference overrides default when active
  assert.equal(resolvePrimaryBranch(branches, "sangivalasa")?.id, "sangivalasa");

  // Inactive preferred branch is ignored in favor of active canonical branch
  const withInactive = [
    { id: "sangivalasa", slug: "sangivalasa", active: false },
    { id: "thagarapuvalasa", slug: "thagarapuvalasa", active: true },
  ];
  assert.equal(resolvePrimaryBranch(withInactive, "sangivalasa")?.id, "thagarapuvalasa");

  // Canonical inactive falls back to first remaining active branch
  const canonicalInactive = [
    { id: "thagarapuvalasa", slug: "thagarapuvalasa", active: false },
    { id: "sangivalasa", slug: "sangivalasa", active: true },
  ];
  assert.equal(resolvePrimaryBranch(canonicalInactive, undefined)?.id, "sangivalasa");

  // All inactive branches MUST return null (never silently select an inactive branch)
  const allInactive = [
    { id: "thagarapuvalasa", slug: "thagarapuvalasa", active: false },
    { id: "sangivalasa", slug: "sangivalasa", active: false },
  ];
  assert.equal(resolvePrimaryBranch(allInactive, undefined), null);
  assert.equal(resolvePrimaryBranch(allInactive, "thagarapuvalasa"), null);

  // Empty array / nullish input returns null
  assert.equal(resolvePrimaryBranch([]), null);
  assert.equal(resolvePrimaryBranch(null), null);
  assert.equal(resolvePrimaryBranch(undefined), null);
});

test("serializeJsonLd escapes '<' to prevent inline script tag breakout", () => {
  const input = {
    name: "MFC </script><script>alert(1)</script>",
    email: "ops@example.com",
  };
  const serialized = serializeJsonLd(input);
  assert.doesNotMatch(serialized, /<\/script/i);
  assert.match(serialized, /\\u003c\/script>/i);
  assert.deepEqual(JSON.parse(serialized), input);
});

test("layout.tsx, page.tsx, FinalCtaSection.tsx, and ManagerDashboard.tsx remove unsafe defaults", async () => {
  const [layoutSrc, homeSrc, ctaSrc, managerSrc, authSrc, globalErrorSrc, proxySrc] = await Promise.all([
    fs.readFile(path.join(WEB_SRC, "app", "layout.tsx"), "utf8"),
    fs.readFile(path.join(WEB_SRC, "app", "page.tsx"), "utf8"),
    fs.readFile(path.join(WEB_SRC, "components", "home", "FinalCtaSection.tsx"), "utf8"),
    fs.readFile(path.join(WEB_SRC, "components", "ManagerDashboard.tsx"), "utf8"),
    fs.readFile(path.join(WEB_SRC, "components", "CustomerAuthContext.tsx"), "utf8"),
    fs.readFile(path.join(WEB_SRC, "app", "global-error.tsx"), "utf8"),
    fs.readFile(path.join(WEB_SRC, "proxy.ts"), "utf8"),
  ]);

  assert.doesNotMatch(layoutSrc, /\+918083444888|Door No\. 1-49-163/);
  assert.match(layoutSrc, /resolvePrimaryBranch\(store\.branches\)/);
  assert.match(layoutSrc, /serializeJsonLd\(jsonLd\)/);
  assert.match(layoutSrc, /headerStore\.get\("x-nonce"\)\s*\|\|\s*undefined/);
  assert.match(layoutSrc, /nonce=\{nonce\}/);
  // Confirm x-nonce is not yet claimed as active CSP enforcement inside proxy.ts (Phase 5 scope)
  assert.doesNotMatch(proxySrc, /Content-Security-Policy/i);

  // HomePage must never fall back to store.branches[0] when no active branch exists
  assert.match(homeSrc, /resolvePrimaryBranch\(store\.branches\)/);
  assert.doesNotMatch(homeSrc, /store\.branches\[0\]/);
  assert.match(homeSrc, /!primaryBranch/);

  assert.doesNotMatch(ctaSrc, /\+91 80834 44888|918083444888/);

  assert.match(managerSrc, /NODE_ENV !== "production"/);

  // authedFetch clears local session on 401 only (never generic 403)
  assert.match(authSrc, /if \(res\.status === 401\)[\s\S]*?setCustomer\(null\)[\s\S]*?persistCsrf\(""\)/);
  assert.doesNotMatch(authSrc, /res\.status === 403[\s\S]*?setCustomer\(null\)/);

  // global-error.tsx exists as self-contained HTML boundary without auth/store providers
  assert.match(globalErrorSrc, /<html/);
  assert.match(globalErrorSrc, /ServiceUnavailableView/);
  assert.doesNotMatch(globalErrorSrc, /useCustomerAuth|useCart/);
});
