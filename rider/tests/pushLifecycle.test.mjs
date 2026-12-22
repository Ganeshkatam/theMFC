import assert from "node:assert/strict";
import test from "node:test";
import {
  PUSH_PENDING_CLEANUP_KEY,
  PUSH_PENDING_REGISTER_KEY,
  PUSH_TOKEN_KEY,
  flushPendingRiderPushCleanupsWithApi,
  getPendingCleanups,
  getPendingRegister,
  getSavedPushToken,
  syncRiderPushTokenWithApi,
  unregisterRiderPushTokenWithApi,
} from "../src/lib/pushTokenCore.ts";

function makeMemoryStorage(initial = {}, { throwOnGet = false, throwOnSet = false, throwOnRemove = false } = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => {
      if (throwOnGet) throw new Error("read denied");
      return map.has(k) ? map.get(k) : null;
    },
    setItem: (k, v) => {
      if (throwOnSet) throw new Error("quota exceeded");
      map.set(k, String(v));
    },
    removeItem: (k) => {
      if (throwOnRemove) throw new Error("remove denied");
      map.delete(k);
    },
  };
}

test("NEW-002: rider token persists locally ONLY after strict { ok: true } server confirmation", async () => {
  const storage = makeMemoryStorage();

  const failRes = await syncRiderPushTokenWithApi(
    "rider_tok_1",
    "android",
    async () => {
      throw new Error("Network down");
    },
    storage
  );
  assert.equal(failRes.ok, false);
  assert.equal(failRes.serverOk, false);
  assert.equal(failRes.pendingRegister, true);
  assert.equal(getSavedPushToken(storage), "");
  assert.deepEqual(getPendingRegister(storage), { token: "rider_tok_1", platform: "android" });

  // Malformed responses rejected strictly
  for (const bad of [null, undefined, [], {}, { ok: "true" }, { ok: 1 }, { ok: false }, "ok"]) {
    const badRes = await syncRiderPushTokenWithApi("rider_tok_1", "android", async () => bad, storage);
    assert.equal(badRes.ok, false);
    assert.equal(badRes.serverOk, false);
    assert.equal(getSavedPushToken(storage), "");
  }

  const okRes = await syncRiderPushTokenWithApi("rider_tok_1", "android", async () => ({ ok: true }), storage);
  assert.equal(okRes.ok, true);
  assert.equal(okRes.serverOk, true);
  assert.equal(okRes.localPersisted, true);
  assert.equal(getSavedPushToken(storage), "rider_tok_1");
  assert.equal(getPendingRegister(storage), null);
});

test("15A: logout during pending registration preserves pendingRegister if server AND storage write fail", async () => {
  const storage = makeMemoryStorage(
    { [PUSH_PENDING_REGISTER_KEY]: JSON.stringify({ token: "rider_pending_tok", platform: "android" }) },
    { throwOnSet: true }
  );
  const res = await unregisterRiderPushTokenWithApi(
    async () => {
      throw new Error("500");
    },
    storage
  );
  assert.equal(res.ok, false);
  assert.equal(res.serverOk, false);
  assert.equal(res.localPersisted, false);
  assert.equal(res.pendingRegister, true);
  assert.match(res.storageError || "", /quota exceeded/);
  // Pending registration must remain intact because neither DELETE nor cleanup queue succeeded!
  assert.deepEqual(getPendingRegister(storage), { token: "rider_pending_tok", platform: "android" });

  // When storage write succeeds on DELETE failure, token moves cleanly to pendingCleanup
  const storage2 = makeMemoryStorage({
    [PUSH_PENDING_REGISTER_KEY]: JSON.stringify({ token: "rider_pending_tok2", platform: "android" }),
  });
  const res2 = await unregisterRiderPushTokenWithApi(
    async () => {
      throw new Error("500");
    },
    storage2
  );
  assert.equal(res2.ok, false);
  assert.equal(res2.localPersisted, true);
  assert.equal(getPendingRegister(storage2), null);
  assert.deepEqual(getPendingCleanups(storage2), ["rider_pending_tok2"]);
});

test("15A: concurrent cleanup mutations, repeated requests, and mid-flush re-enqueue are safe", async () => {
  const storage = makeMemoryStorage();
  await Promise.all([
    unregisterRiderPushTokenWithApi(async () => ({ ok: false }), storage, "r_a"),
    unregisterRiderPushTokenWithApi(async () => ({ ok: false }), storage, "r_b"),
    unregisterRiderPushTokenWithApi(async () => ({ ok: false }), storage, "r_a"),
  ]);
  assert.deepEqual(getPendingCleanups(storage).sort(), ["r_a", "r_b"]);

  let release;
  const gate = new Promise((r) => {
    release = r;
  });
  const flushP = flushPendingRiderPushCleanupsWithApi(async (_path, init) => {
    const body = JSON.parse(init.body);
    if (body.token === "r_a") {
      await gate;
      return { ok: true };
    }
    return { ok: false };
  }, storage);

  await Promise.resolve();
  await unregisterRiderPushTokenWithApi(async () => ({ ok: false }), storage, "r_c");
  await unregisterRiderPushTokenWithApi(async () => ({ ok: false }), storage, "r_a");
  release();

  const summary = await flushP;
  assert.equal(summary.cleared, 0);
  assert.deepEqual(getPendingCleanups(storage).sort(), ["r_a", "r_b", "r_c"]);
});

test("15A: concurrent registration and logout lets logout win", async () => {
  const storage = makeMemoryStorage({ [PUSH_TOKEN_KEY]: "r_race" });
  let release;
  const gate = new Promise((r) => {
    release = r;
  });
  const regP = syncRiderPushTokenWithApi(
    "r_race",
    "android",
    async () => {
      await gate;
      return { ok: true };
    },
    storage
  );
  await Promise.resolve();
  const out = await unregisterRiderPushTokenWithApi(async () => ({ ok: true }), storage);
  assert.equal(out.ok, true);
  release();

  const reg = await regP;
  assert.equal(reg.ok, false);
  assert.equal(reg.serverOk, true);
  assert.equal(reg.localPersisted, false);
  assert.equal(getSavedPushToken(storage), "");
});

test("15A: server success followed by local persistence failure is reported explicitly", async () => {
  const writeFail = await syncRiderPushTokenWithApi(
    "r_srv_ok",
    "android",
    async () => ({ ok: true }),
    makeMemoryStorage({}, { throwOnSet: true })
  );
  assert.equal(writeFail.ok, false);
  assert.equal(writeFail.serverOk, true);
  assert.equal(writeFail.localPersisted, false);
  assert.match(writeFail.storageError || "", /quota exceeded/);

  const rmFail = await unregisterRiderPushTokenWithApi(
    async () => ({ ok: true }),
    makeMemoryStorage({ [PUSH_TOKEN_KEY]: "r_rm_fail" }, { throwOnRemove: true })
  );
  assert.equal(rmFail.ok, false);
  assert.equal(rmFail.serverOk, true);
  assert.equal(rmFail.localPersisted, false);
  assert.match(rmFail.storageError || "", /remove denied/);

  const storage = makeMemoryStorage({
    [PUSH_PENDING_CLEANUP_KEY]: JSON.stringify(["r_retry_ok"]),
  });
  const flushed = await flushPendingRiderPushCleanupsWithApi(async () => ({ ok: true }), storage);
  assert.deepEqual(flushed, { cleared: 1, remaining: 0 });
});
