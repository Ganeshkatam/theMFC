import assert from "node:assert/strict";
import test from "node:test";
import {
  canReloadForChunkError,
  CHECKOUT_DRAFT_TTL_MS,
  checkDeploymentVersions,
  evaluateDeploymentUpdate,
  parseCheckoutDraft,
  serializeCheckoutDraft,
} from "../src/lib/deploymentUpdateCore.ts";

test("evaluateDeploymentUpdate detects build mismatch, API release change, and 426 required upgrade", () => {
  // Local dev ignores build mismatch
  assert.deepEqual(
    evaluateDeploymentUpdate({
      clientBuildId: "local-123",
      serverBuildId: "abc12345",
      apiStatus: 200,
      apiReleaseId: "rel-1",
      initialApiReleaseId: "rel-1",
    }),
    { status: "noop", reason: "none", nextInitialApiReleaseId: "rel-1" }
  );

  // First API release seeds baseline without false update
  assert.deepEqual(
    evaluateDeploymentUpdate({
      clientBuildId: "abc12345",
      serverBuildId: "abc12345",
      apiStatus: 200,
      apiReleaseId: "rel-1",
      initialApiReleaseId: null,
    }),
    { status: "noop", reason: "none", nextInitialApiReleaseId: "rel-1" }
  );

  // Build mismatch triggers optional update
  assert.deepEqual(
    evaluateDeploymentUpdate({
      clientBuildId: "abc12345",
      serverBuildId: "def67890",
      apiStatus: 200,
      apiReleaseId: "rel-1",
      initialApiReleaseId: "rel-1",
    }),
    { status: "optional", reason: "build_mismatch", nextInitialApiReleaseId: "rel-1" }
  );

  // API release drift triggers optional update
  assert.deepEqual(
    evaluateDeploymentUpdate({
      clientBuildId: "abc12345",
      serverBuildId: "abc12345",
      apiStatus: 200,
      apiReleaseId: "rel-2",
      initialApiReleaseId: "rel-1",
    }),
    { status: "optional", reason: "api_release_changed", nextInitialApiReleaseId: "rel-1" }
  );

  // HTTP 426 triggers required update
  assert.deepEqual(
    evaluateDeploymentUpdate({
      clientBuildId: "abc12345",
      serverBuildId: "abc12345",
      apiStatus: 426,
      apiReleaseId: "rel-2",
      initialApiReleaseId: "rel-1",
    }),
    { status: "required", reason: "api_upgrade_required", nextInitialApiReleaseId: "rel-1" }
  );
});

test("checkout draft serialization preserves non-sensitive fields, strips extras, and enforces TTL", () => {
  const now = 1_700_000_000_000;
  const raw = serializeCheckoutDraft(
    {
      customerName: "Ravi Kumar",
      customerPhone: "9876543210",
      deliveryAddress: "12 Main Road, Thagarapuvalasa",
      instructions: "Less spicy",
      couponInput: "SAVE50",
      appliedCouponCode: "SAVE50",
    },
    now
  );

  const parsed = parseCheckoutDraft(raw, now + 1_000);
  assert.equal(parsed?.customerName, "Ravi Kumar");
  assert.equal(parsed?.customerPhone, "9876543210");
  assert.equal(parsed?.deliveryAddress, "12 Main Road, Thagarapuvalasa");
  assert.equal(parsed?.instructions, "Less spicy");
  assert.equal(parsed?.appliedCouponCode, "SAVE50");

  // Expired draft is rejected cleanly
  assert.equal(parseCheckoutDraft(raw, now + CHECKOUT_DRAFT_TTL_MS + 1), null);
  // Malformed JSON is rejected cleanly
  assert.equal(parseCheckoutDraft("{not json", now), null);
  // Extra sensitive keys are never returned
  const injected = JSON.stringify({
    customerName: "Ravi",
    accessToken: "secret",
    password: "pw",
    savedAt: now,
  });
  const safe = parseCheckoutDraft(injected, now);
  assert.equal("accessToken" in (safe || {}), false);
  assert.equal("password" in (safe || {}), false);
});

test("canReloadForChunkError enforces cooldown loop breaker", () => {
  assert.equal(canReloadForChunkError(null, 100_000, 30_000), true);
  assert.equal(canReloadForChunkError("90000", 100_000, 30_000), false);
  assert.equal(canReloadForChunkError("60000", 100_000, 30_000), true);
});

test("checkDeploymentVersions still detects frontend build mismatch when API /version fails", async () => {
  const res = await checkDeploymentVersions({
    clientBuildId: "abc12345",
    apiBase: "https://api.mfc.grkone.in",
    canCallApiVersion: true,
    initialApiReleaseId: "rel-1",
    timeoutMs: 2_000,
    fetchImpl: async (url) => {
      if (String(url) === "/version") {
        return new Response(JSON.stringify({ buildId: "def67890" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      throw new Error("Render cold start timeout");
    },
  });

  assert.deepEqual(res, {
    status: "optional",
    reason: "build_mismatch",
    nextInitialApiReleaseId: "rel-1",
  });
});

test("checkDeploymentVersions still detects API 426 or release change when /version fails", async () => {
  const res = await checkDeploymentVersions({
    clientBuildId: "abc12345",
    apiBase: "https://api.mfc.grkone.in",
    canCallApiVersion: true,
    initialApiReleaseId: "rel-1",
    timeoutMs: 2_000,
    fetchImpl: async (url) => {
      if (String(url) === "/version") {
        throw new Error("Transient edge failure");
      }
      return new Response(JSON.stringify({ releaseId: "rel-2" }), {
        status: 426,
        headers: { "Content-Type": "application/json" },
      });
    },
  });

  assert.deepEqual(res, {
    status: "required",
    reason: "api_upgrade_required",
    nextInitialApiReleaseId: "rel-1",
  });
});
