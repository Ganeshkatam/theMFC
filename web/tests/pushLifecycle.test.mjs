import assert from "node:assert/strict";
import test from "node:test";
import {
  PUSH_TOKEN_KEY,
  flushPendingCustomerPushCleanups,
  getPendingCustomerCleanups,
  getSavedCustomerPushToken,
  registerCustomerWebPush,
  unregisterCustomerWebPush,
} from "../src/lib/pushNotifications.ts";

function makeMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

test("NEW-001: unregisterCustomerWebPush retains token and queues cleanup on 401, 403, 500, and network error", async () => {
  for (const mode of [401, 403, 500, "network"]) {
    const storage = makeMemoryStorage({ [PUSH_TOKEN_KEY]: "tok_customer_abc12345" });
    const fakeFetch = async () => {
      if (mode === "network") throw new Error("Offline");
      return new Response(JSON.stringify({ error: `HTTP ${mode}` }), { status: mode });
    };

    const res = await unregisterCustomerWebPush(fakeFetch, storage);
    assert.equal(res.ok, false, `Expected failure for ${mode}`);
    assert.equal(res.pendingCleanup, true, `Expected pendingCleanup for ${mode}`);
    assert.equal(
      getSavedCustomerPushToken(storage),
      "tok_customer_abc12345",
      `Saved token must NOT be cleared on ${mode}`
    );
    assert.deepEqual(getPendingCustomerCleanups(storage), ["tok_customer_abc12345"]);
  }
});

test("NEW-001: unregisterCustomerWebPush clears token only after 200 OK and flush retries queued cleanups", async () => {
  const storage = makeMemoryStorage({ [PUSH_TOKEN_KEY]: "tok_customer_xyz98765" });

  // First attempt fails with 500
  const failRes = await unregisterCustomerWebPush(
    async () => new Response(JSON.stringify({ error: "Server error" }), { status: 500 }),
    storage
  );
  assert.equal(failRes.ok, false);
  assert.equal(getSavedCustomerPushToken(storage), "tok_customer_xyz98765");
  assert.deepEqual(getPendingCustomerCleanups(storage), ["tok_customer_xyz98765"]);

  // Retry after login succeeds with 200 OK
  const flushed = await flushPendingCustomerPushCleanups(
    async () => new Response(JSON.stringify({ ok: true }), { status: 200 }),
    storage
  );
  assert.deepEqual(flushed, { cleared: 1, remaining: 0 });
  assert.equal(getSavedCustomerPushToken(storage), "");
  assert.deepEqual(getPendingCustomerCleanups(storage), []);

  // Direct successful deletion clears immediately
  const storage2 = makeMemoryStorage({ [PUSH_TOKEN_KEY]: "tok_customer_direct" });
  const okRes = await unregisterCustomerWebPush(
    async () => new Response(JSON.stringify({ ok: true }), { status: 200 }),
    storage2
  );
  assert.equal(okRes.ok, true);
  assert.equal(getSavedCustomerPushToken(storage2), "");
});

test("NEW-003: registerCustomerWebPush catches Notification.requestPermission rejection and returns structured failure", async () => {
  const origWindow = globalThis.window;
  const origNavigator = globalThis.navigator;
  const origNotification = globalThis.Notification;
  const origEnv = { ...process.env };

  try {
    process.env.NEXT_PUBLIC_FIREBASE_API_KEY = "k";
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = "p";
    process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID = "s";
    process.env.NEXT_PUBLIC_FIREBASE_APP_ID = "a";
    process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY = "v";

    globalThis.window = { Notification: {}, PushManager: {} };
    Object.defineProperty(globalThis, "navigator", {
      value: { serviceWorker: {} },
      configurable: true,
    });
    globalThis.Notification = {
      permission: "default",
      requestPermission: async () => {
        throw new Error("Permission API crashed");
      },
    };

    const res = await registerCustomerWebPush(async () => new Response("{}", { status: 200 }));
    assert.equal(res.ok, false);
    assert.match(res.error || "", /Permission API crashed/);
  } finally {
    globalThis.window = origWindow;
    Object.defineProperty(globalThis, "navigator", {
      value: origNavigator,
      configurable: true,
    });
    globalThis.Notification = origNotification;
    process.env = origEnv;
  }
});
