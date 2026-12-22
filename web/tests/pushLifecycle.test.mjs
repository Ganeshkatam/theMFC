import assert from "node:assert/strict";
import test from "node:test";
import {
  PUSH_TOKEN_KEY,
  PUSH_PENDING_CLEANUP_KEY,
  flushPendingCustomerPushCleanupsWithApi,
  getPendingCustomerCleanups,
  getSavedCustomerPushToken,
  requestWebPushPermissionSafe,
  syncCustomerPushTokenWithApi,
  unregisterCustomerPushTokenWithApi,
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

const okJson = () => new Response(JSON.stringify({ ok: true }), { status: 200 });
const failJson = (status) => new Response(JSON.stringify({ error: `HTTP ${status}` }), { status });

test("NEW-001: unregister retains token & queues cleanup on 401/403/500/network, clears only on 200 { ok: true }", async () => {
  for (const mode of [401, 403, 500, "network"]) {
    const storage = makeMemoryStorage({ [PUSH_TOKEN_KEY]: "tok_customer_abc" });
    const res = await unregisterCustomerPushTokenWithApi(async () => {
      if (mode === "network") throw new Error("Offline");
      return failJson(mode);
    }, storage);
    assert.equal(res.ok, false);
    assert.equal(res.serverOk, false);
    assert.equal(res.pendingCleanup, true);
    assert.equal(getSavedCustomerPushToken(storage), "tok_customer_abc");
    assert.deepEqual(getPendingCustomerCleanups(storage), ["tok_customer_abc"]);
  }

  const storage = makeMemoryStorage({ [PUSH_TOKEN_KEY]: "tok_customer_ok" });
  const okRes = await unregisterCustomerPushTokenWithApi(okJson, storage);
  assert.equal(okRes.ok, true);
  assert.equal(okRes.serverOk, true);
  assert.equal(okRes.localPersisted, true);
  assert.equal(getSavedCustomerPushToken(storage), "");
});

test("15A: concurrent cleanup queue mutations and repeated requests preserve all unique tokens", async () => {
  const storage = makeMemoryStorage();
  await Promise.all([
    unregisterCustomerPushTokenWithApi(() => failJson(500), storage, "tok_a"),
    unregisterCustomerPushTokenWithApi(() => failJson(500), storage, "tok_b"),
    unregisterCustomerPushTokenWithApi(() => failJson(500), storage, "tok_a"),
    unregisterCustomerPushTokenWithApi(() => failJson(500), storage, "tok_c"),
  ]);
  const pending = getPendingCustomerCleanups(storage).sort();
  assert.deepEqual(pending, ["tok_a", "tok_b", "tok_c"]);
});

test("15A: cleanup entries created or re-enqueued while flush is running are preserved", async () => {
  const storage = makeMemoryStorage({
    [PUSH_PENDING_CLEANUP_KEY]: JSON.stringify(["tok_1"]),
  });
  let releaseDelete;
  const deleteGate = new Promise((resolve) => {
    releaseDelete = resolve;
  });

  const flushPromise = flushPendingCustomerPushCleanupsWithApi(async (_path, init) => {
    const body = JSON.parse(init.body);
    if (body.token === "tok_1") {
      await deleteGate;
      return okJson();
    }
    return failJson(500);
  }, storage);

  // Wait one tick so flush has issued DELETE for tok_1
  await Promise.resolve();
  // Enqueue tok_2 AND re-enqueue tok_1 while flush is in flight
  await unregisterCustomerPushTokenWithApi(() => failJson(500), storage, "tok_2");
  await unregisterCustomerPushTokenWithApi(() => failJson(500), storage, "tok_1");
  releaseDelete();

  const result = await flushPromise;
  assert.equal(result.cleared, 0, "tok_1 epoch bumped during flush so it must remain queued");
  assert.deepEqual(getPendingCustomerCleanups(storage).sort(), ["tok_1", "tok_2"]);
});

test("15A: storage read/write/remove failures are reported explicitly", async () => {
  const readFail = await unregisterCustomerPushTokenWithApi(
    okJson,
    makeMemoryStorage({}, { throwOnGet: true })
  );
  assert.equal(readFail.ok, false);
  assert.equal(readFail.localPersisted, false);
  assert.match(readFail.storageError || "", /read denied/);

  // Server succeeds on register, local set fails
  const writeFail = await syncCustomerPushTokenWithApi(
    "tok_srv_ok_local_fail",
    okJson,
    makeMemoryStorage({}, { throwOnSet: true })
  );
  assert.equal(writeFail.ok, false);
  assert.equal(writeFail.serverOk, true);
  assert.equal(writeFail.localPersisted, false);
  assert.match(writeFail.storageError || "", /quota exceeded/);

  // Server succeeds on unregister, local remove fails
  const rmFail = await unregisterCustomerPushTokenWithApi(
    okJson,
    makeMemoryStorage({ [PUSH_TOKEN_KEY]: "tok_rm_fail" }, { throwOnRemove: true })
  );
  assert.equal(rmFail.ok, false);
  assert.equal(rmFail.serverOk, true);
  assert.equal(rmFail.localPersisted, false);
  assert.match(rmFail.storageError || "", /remove denied/);
});

test("15A: malformed API responses are rejected strictly", async () => {
  const badResponses = [
    () => new Response("not-json", { status: 200 }),
    () => new Response("null", { status: 200 }),
    () => new Response("[]", { status: 200 }),
    () => new Response("{}", { status: 200 }),
    () => new Response(JSON.stringify({ ok: "true" }), { status: 200 }),
    () => new Response(JSON.stringify({ ok: false }), { status: 200 }),
  ];

  for (const makeRes of badResponses) {
    const storage = makeMemoryStorage();
    const res = await syncCustomerPushTokenWithApi("tok_bad_resp", makeRes, storage);
    assert.equal(res.ok, false);
    assert.equal(res.serverOk, false);
    assert.equal(getSavedCustomerPushToken(storage), "");
  }
});

test("15A: concurrent registration and cleanup lets cleanup win without resurrecting token", async () => {
  const storage = makeMemoryStorage({ [PUSH_TOKEN_KEY]: "tok_race" });
  let releasePost;
  const postGate = new Promise((resolve) => {
    releasePost = resolve;
  });

  const regPromise = syncCustomerPushTokenWithApi(
    "tok_race",
    async () => {
      await postGate;
      return okJson();
    },
    storage
  );

  await Promise.resolve();
  const logoutRes = await unregisterCustomerPushTokenWithApi(okJson, storage);
  assert.equal(logoutRes.ok, true);
  releasePost();

  const regRes = await regPromise;
  assert.equal(regRes.ok, false);
  assert.equal(regRes.serverOk, true);
  assert.equal(regRes.localPersisted, false);
  assert.equal(getSavedCustomerPushToken(storage), "");
});

test("15A: authentication followed by cleanup retry clears queued token with fresh CSRF header", async () => {
  const storage = makeMemoryStorage({
    [PUSH_TOKEN_KEY]: "tok_retry_after_login",
    [PUSH_PENDING_CLEANUP_KEY]: JSON.stringify(["tok_retry_after_login"]),
  });
  const seenHeaders = [];
  const flushed = await flushPendingCustomerPushCleanupsWithApi(async (_path, init) => {
    seenHeaders.push(new Headers(init.headers).get("X-CSRF-Token"));
    return okJson();
  }, storage);
  assert.equal(flushed.cleared, 1);
  assert.equal(flushed.remaining, 0);
  assert.equal(getSavedCustomerPushToken(storage), "");
  assert.equal(seenHeaders.length, 1);
});

test("NEW-003: requestWebPushPermissionSafe catches Notification.requestPermission rejection deterministically", async () => {
  const crashed = await requestWebPushPermissionSafe({
    permission: "default",
    requestPermission: async () => {
      throw new Error("Permission API crashed");
    },
  });
  assert.equal(crashed.granted, false);
  assert.match(crashed.error || "", /Permission API crashed/);

  const getterCrash = await requestWebPushPermissionSafe({
    get permission() {
      throw new Error("Permission getter denied");
    },
    requestPermission: async () => "granted",
  });
  assert.equal(getterCrash.granted, false);
  assert.match(getterCrash.error || "", /Permission getter denied/);

  const denied = await requestWebPushPermissionSafe({
    permission: "denied",
    requestPermission: async () => "denied",
  });
  assert.equal(denied.granted, false);

  const granted = await requestWebPushPermissionSafe({
    permission: "default",
    requestPermission: async () => "granted",
  });
  assert.equal(granted.granted, true);
});
