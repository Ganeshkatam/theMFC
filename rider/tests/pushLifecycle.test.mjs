import assert from "node:assert/strict";
import test from "node:test";
import {
  PUSH_TOKEN_KEY,
  flushPendingRiderPushCleanupsWithApi,
  getPendingCleanups,
  getPendingRegister,
  getSavedPushToken,
  syncRiderPushTokenWithApi,
  unregisterRiderPushTokenWithApi,
} from "../src/lib/pushTokenCore.ts";

function makeMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

test("NEW-002: rider token is NOT persisted locally when API registration fails and IS persisted after success", async () => {
  const storage = makeMemoryStorage();

  const failRes = await syncRiderPushTokenWithApi(
    "rider_fcm_tok_123456",
    "android",
    async () => {
      throw new Error("Network down");
    },
    storage
  );
  assert.equal(failRes.ok, false);
  assert.equal(failRes.pendingRegister, true);
  assert.equal(getSavedPushToken(storage), "", "Token must NOT be saved before server confirms");
  assert.deepEqual(getPendingRegister(storage), {
    token: "rider_fcm_tok_123456",
    platform: "android",
  });

  // Server declines with { ok: false }
  const declineRes = await syncRiderPushTokenWithApi(
    "rider_fcm_tok_123456",
    "android",
    async () => ({ ok: false }),
    storage
  );
  assert.equal(declineRes.ok, false);
  assert.equal(getSavedPushToken(storage), "");

  // Retry succeeds
  const okRes = await syncRiderPushTokenWithApi(
    "rider_fcm_tok_123456",
    "android",
    async () => ({ ok: true }),
    storage
  );
  assert.equal(okRes.ok, true);
  assert.equal(getSavedPushToken(storage), "rider_fcm_tok_123456");
  assert.equal(getPendingRegister(storage), null);
});

test("NEW-001: unregisterRiderPushTokenWithApi retains token on failure (401/403/500/network) and clears after flush succeeds", async () => {
  for (const errMsg of ["401 Unauthorized", "403 Forbidden", "500 Server Error", "Offline"]) {
    const storage = makeMemoryStorage({ [PUSH_TOKEN_KEY]: "rider_tok_logout_123" });
    const res = await unregisterRiderPushTokenWithApi(async () => {
      throw new Error(errMsg);
    }, storage);
    assert.equal(res.ok, false);
    assert.equal(res.pendingCleanup, true);
    assert.equal(getSavedPushToken(storage), "rider_tok_logout_123");
    assert.deepEqual(getPendingCleanups(storage), ["rider_tok_logout_123"]);
  }

  const storage = makeMemoryStorage({ [PUSH_TOKEN_KEY]: "rider_tok_retry_456" });
  await unregisterRiderPushTokenWithApi(async () => {
    throw new Error("500");
  }, storage);
  const flushed = await flushPendingRiderPushCleanupsWithApi(async () => ({ ok: true }), storage);
  assert.deepEqual(flushed, { cleared: 1, remaining: 0 });
  assert.equal(getSavedPushToken(storage), "");
  assert.deepEqual(getPendingCleanups(storage), []);
});
