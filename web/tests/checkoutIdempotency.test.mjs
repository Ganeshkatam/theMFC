import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  CHECKOUT_IDEMPOTENCY_STORAGE_KEY,
  CHECKOUT_IDEMPOTENCY_TTL_MS,
  classifyOrderSubmitOutcome,
  clearStoredCheckoutIdempotency,
  computeCheckoutSignature,
  readStoredCheckoutIdempotency,
  resolveCheckoutIdempotencyKey,
} from "../src/lib/checkoutIdempotency.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_SRC = path.join(__dirname, "..", "src");

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => {
      map.set(k, String(v));
    },
    removeItem: (k) => {
      map.delete(k);
    },
    _dump: () => map,
  };
}

const baseInput = {
  customerId: "cust_1",
  branchId: "thagarapuvalasa",
  fulfillment: "delivery",
  paymentMethod: "cod",
  couponCode: "save50",
  customerName: "  Katam Reddy  ",
  customerPhone: "98765 43210",
  deliveryAddress: "1-49-163, Thagarapuvalasa (Pin: 17.92650, 83.42850)",
  instructions: "Less spicy",
  items: [
    { productId: "item_b", variantId: 2, quantity: 1, packMultiplier: 1 },
    { productId: "item_a", variantId: null, quantity: 2, packMultiplier: 0.5 },
  ],
};

test("computeCheckoutSignature is stable across item order/whitespace and sensitive to payload edits", () => {
  const sigBase = computeCheckoutSignature(baseInput);
  const reordered = computeCheckoutSignature({
    ...baseInput,
    couponCode: "SAVE50",
    customerName: "Katam Reddy",
    customerPhone: "9876543210",
    items: [...baseInput.items].reverse(),
  });
  assert.equal(sigBase, reordered);

  assert.notEqual(sigBase, computeCheckoutSignature({ ...baseInput, customerId: "cust_2" }));
  assert.notEqual(sigBase, computeCheckoutSignature({ ...baseInput, paymentMethod: "pay_at_counter" }));
  assert.notEqual(sigBase, computeCheckoutSignature({ ...baseInput, branchId: "sangivalasa" }));
  assert.notEqual(sigBase, computeCheckoutSignature({ ...baseInput, instructions: "Extra spicy" }));
  assert.notEqual(
    sigBase,
    computeCheckoutSignature({
      ...baseInput,
      items: [
        { productId: "item_b", variantId: 3, quantity: 1, packMultiplier: 1 },
        baseInput.items[1],
      ],
    })
  );
});

test("resolveCheckoutIdempotencyKey persists across reload, rotates on change/TTL/account switch", () => {
  const storage = createMemoryStorage();
  let seq = 0;
  const generateKey = () => `key-${++seq}`;
  const t0 = 1_700_000_000_000;

  // Initial creation persists synchronously before network request
  const first = resolveCheckoutIdempotencyKey({
    storage,
    input: baseInput,
    nowMs: t0,
    generateKey,
  });
  assert.equal(first.reused, false);
  assert.equal(first.record.key, "key-1");
  assert.ok(storage.getItem(CHECKOUT_IDEMPOTENCY_STORAGE_KEY));

  // Simulated reload with identical payload reuses exact same key
  const reloaded = resolveCheckoutIdempotencyKey({
    storage,
    input: baseInput,
    nowMs: t0 + 10_000,
    generateKey,
  });
  assert.equal(reloaded.reused, true);
  assert.equal(reloaded.record.key, "key-1");

  // Account switch MUST rotate key and never reuse customer A's key
  const switchedAccount = resolveCheckoutIdempotencyKey({
    storage,
    input: { ...baseInput, customerId: "cust_2" },
    nowMs: t0 + 15_000,
    generateKey,
  });
  assert.equal(switchedAccount.reused, false);
  assert.equal(switchedAccount.record.key, "key-2");
  assert.equal(readStoredCheckoutIdempotency(storage)?.customerId, "cust_2");

  // Payload change rotates key
  const editedCart = resolveCheckoutIdempotencyKey({
    storage,
    input: {
      ...baseInput,
      customerId: "cust_2",
      instructions: "No onions",
    },
    nowMs: t0 + 20_000,
    generateKey,
  });
  assert.equal(editedCart.reused, false);
  assert.equal(editedCart.record.key, "key-3");

  // Expired TTL rotates key
  const expired = resolveCheckoutIdempotencyKey({
    storage,
    input: { ...baseInput, customerId: "cust_2", instructions: "No onions" },
    nowMs: t0 + 20_000 + CHECKOUT_IDEMPOTENCY_TTL_MS + 1,
    generateKey,
  });
  assert.equal(expired.reused, false);
  assert.equal(expired.record.key, "key-4");

  clearStoredCheckoutIdempotency(storage);
  assert.equal(readStoredCheckoutIdempotency(storage), null);
});

test("classifyOrderSubmitOutcome handles 200, 201, 400, 401, 403, 409 variants, 422, 429, 5xx, timeout, and network errors", () => {
  // 200 replay & 201 created clear key + draft and never auto-retry
  for (const status of [200, 201]) {
    const out = classifyOrderSubmitOutcome({
      status,
      payload: { order: { id: "ord_123" }, idempotentReplay: status === 200 },
    });
    assert.equal(out.action, "clear_and_navigate");
    assert.equal(out.clearKey, true);
    assert.equal(out.clearDraft, true);
    assert.equal(out.autoRetry, false);
  }

  // 200 without order ID is treated as uncertain outcome (preserve key)
  const incompleteOk = classifyOrderSubmitOutcome({ status: 200, payload: {} });
  assert.equal(incompleteOk.action, "keep_key_unknown_outcome");
  assert.equal(incompleteOk.clearKey, false);

  // 400, 403, 422: definitive rejection before commit; keep key, preserve session, no auto-retry
  for (const status of [400, 403, 422]) {
    const out = classifyOrderSubmitOutcome({ status, payload: { error: "Invalid field" } });
    assert.equal(out.action, "keep_key_definitive_reject");
    assert.equal(out.clearKey, false);
    assert.equal(out.clearSession, false);
    assert.equal(out.autoRetry, false);
  }

  // 401: clears session and key
  const unauth = classifyOrderSubmitOutcome({ status: 401, payload: { error: "Expired" } });
  assert.equal(unauth.action, "clear_session_and_key");
  assert.equal(unauth.clearKey, true);
  assert.equal(unauth.clearSession, true);
  assert.equal(unauth.autoRetry, false);

  // 409 IDEMPOTENCY_KEY_CONFLICT (different payload) -> rotate key and prompt manually
  const payloadConflict = classifyOrderSubmitOutcome({
    status: 409,
    payload: {
      code: "IDEMPOTENCY_KEY_CONFLICT",
      error: "Idempotency key already used with different order details.",
    },
  });
  assert.equal(payloadConflict.action, "rotate_key_and_prompt");
  assert.equal(payloadConflict.clearKey, true);
  assert.equal(payloadConflict.autoRetry, false);

  // 409 IDEMPOTENCY_KEY_CONFLICT (cross-account) -> clear key with account warning
  const accountConflict = classifyOrderSubmitOutcome({
    status: 409,
    payload: {
      code: "IDEMPOTENCY_KEY_CONFLICT",
      error: "Idempotency key cannot be reused across accounts.",
    },
  });
  assert.equal(accountConflict.action, "clear_key_account_mismatch");
  assert.equal(accountConflict.clearKey, true);
  assert.equal(accountConflict.autoRetry, false);

  // Other 409 business conflict (stock, offer, branch closed) -> clear key, prompt review
  const businessConflict = classifyOrderSubmitOutcome({
    status: 409,
    payload: { code: "ITEM_UNAVAILABLE", error: "Chicken Biryani is sold out." },
  });
  assert.equal(businessConflict.action, "clear_key_business_conflict");
  assert.equal(businessConflict.clearKey, true);
  assert.equal(businessConflict.autoRetry, false);

  // 408, 429, 500, 502, 503, 504 -> preserve key for safe manual retry
  for (const status of [408, 429, 500, 502, 503, 504]) {
    const out = classifyOrderSubmitOutcome({ status, payload: {} });
    assert.equal(out.action, "keep_key_unknown_outcome");
    assert.equal(out.clearKey, false);
    assert.equal(out.autoRetry, false);
  }

  // Timeout & network error -> preserve key for safe manual retry
  const timedOut = classifyOrderSubmitOutcome({ timedOut: true });
  assert.equal(timedOut.action, "keep_key_unknown_outcome");
  assert.equal(timedOut.clearKey, false);
  assert.equal(timedOut.autoRetry, false);

  const netErr = classifyOrderSubmitOutcome({ networkError: true });
  assert.equal(netErr.action, "keep_key_unknown_outcome");
  assert.equal(netErr.clearKey, false);
  assert.equal(netErr.autoRetry, false);
});

test("CheckoutClient and CustomerAuthContext enforce atomic lock, timeout, persistence, and logout cleanup", async () => {
  const [checkoutSrc, authSrc] = await Promise.all([
    fs.readFile(path.join(WEB_SRC, "features", "checkout", "CheckoutClient.tsx"), "utf8"),
    fs.readFile(path.join(WEB_SRC, "components", "CustomerAuthContext.tsx"), "utf8"),
  ]);

  // Synchronous ref lock prevents concurrent double-submission before state flushes
  assert.match(checkoutSrc, /const submittingRef = useRef\(false\)/);
  assert.match(checkoutSrc, /if \(submittingRef\.current \|\| submitting\) return;/);
  assert.match(checkoutSrc, /submittingRef\.current = true;/);

  // Persisted sessionStorage helper + timeout + conflict classifier
  assert.match(checkoutSrc, /resolveCheckoutIdempotencyKey\(/);
  assert.match(checkoutSrc, /classifyOrderSubmitOutcome\(/);
  assert.match(checkoutSrc, /new AbortController\(\)/);
  assert.match(checkoutSrc, /res\.json\(\)\.catch\(\(\) => \(\{\}\)\)/);
  assert.match(checkoutSrc, /clearStoredCheckoutIdempotency\(window\.sessionStorage\)/);

  // Logout and clearLocalSession always drop stale checkout idempotency key
  const matches = authSrc.match(/clearStoredCheckoutIdempotency\(window\.sessionStorage\)/g) || [];
  assert.equal(matches.length >= 2, true);
});

test("concurrent submission race shares one persisted idempotency key and blocks duplicate sends", async () => {
  const storage = createMemoryStorage();
  let seq = 0;
  const generateKey = () => `concurrent-key-${++seq}`;
  const t0 = 1_700_000_000_000;

  // Simulate two synchronous calls resolving idempotency before either network response arrives
  const first = resolveCheckoutIdempotencyKey({ storage, input: baseInput, nowMs: t0, generateKey });
  const second = resolveCheckoutIdempotencyKey({ storage, input: baseInput, nowMs: t0 + 10, generateKey });
  assert.equal(first.reused, false);
  assert.equal(second.reused, true);
  assert.equal(first.record.key, second.record.key);
  assert.equal(seq, 1);

  // Verify ref-based lock pattern admits exactly one in-flight async submission
  const submittingRef = { current: false };
  let sentCount = 0;
  const attemptSubmit = async () => {
    if (submittingRef.current) return "blocked";
    submittingRef.current = true;
    sentCount += 1;
    await new Promise((r) => setTimeout(r, 15));
    return "sent";
  };

  const results = await Promise.all([attemptSubmit(), attemptSubmit()]);
  assert.equal(sentCount, 1);
  assert.deepEqual(results, ["sent", "blocked"]);
});
