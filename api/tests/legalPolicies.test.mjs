import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_LEGAL_POLICIES,
  LEGAL_POLICY_SLUGS,
  isValidLegalPolicySlug,
  validatePolicyPublishInput,
} from "../lib/legalPolicies.mjs";

test("all 5 required legal policies exist and contain no sweets, bakery, or catering copy", () => {
  const expectedSlugs = [
    "privacy-policy",
    "terms-and-conditions",
    "refund-and-cancellation-policy",
    "delivery-policy",
    "cookie-policy",
  ];
  assert.deepEqual([...LEGAL_POLICY_SLUGS].sort(), expectedSlugs.sort());
  assert.equal(DEFAULT_LEGAL_POLICIES.length, 5);

  const forbidden = /\b(sweets?|bakery|catering|cakes?|pootharekulu|halwa)\b/i;
  for (const policy of DEFAULT_LEGAL_POLICIES) {
    assert.equal(isValidLegalPolicySlug(policy.slug), true);
    assert.match(policy.version, /^\d+\.\d+\.\d+$/);
    assert.ok(policy.sections.length >= 3, `${policy.slug} should have structured sections`);
    const serialized = JSON.stringify(policy);
    assert.doesNotMatch(
      serialized,
      forbidden,
      `${policy.slug} must describe restaurant operations only`
    );
  }
});

test("delivery policy mentions Thagarapuvalasa and Sangivalasa branches", () => {
  const delivery = DEFAULT_LEGAL_POLICIES.find((p) => p.slug === "delivery-policy");
  assert.ok(delivery);
  const text = JSON.stringify(delivery);
  assert.match(text, /Thagarapuvalasa/);
  assert.match(text, /Sangivalasa/);
});

test("validatePolicyPublishInput rejects invalid versions and accepts valid payload", () => {
  const bad = validatePolicyPublishInput({
    version: "v2",
    title: "Privacy",
    summary: "Short",
    effectiveDate: "27-12-2026",
    sections: [],
  });
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.length >= 4);

  const good = validatePolicyPublishInput({
    version: "1.1.0",
    title: "Privacy Policy",
    eyebrow: "Legal & Privacy",
    summary: "Updated privacy disclosures for Manikanta Food Court.",
    effectiveDate: "2026-12-28",
    lastUpdated: "2026-12-28",
    changeNote: "Clarified contact details",
    sections: [{ id: "overview", heading: "Overview", paragraphs: ["Updated text."] }],
  });
  assert.equal(good.ok, true);
  assert.equal(good.value.version, "1.1.0");
  assert.equal(good.value.published, true);
});
