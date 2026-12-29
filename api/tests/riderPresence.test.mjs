import assert from "node:assert/strict";
import test from "node:test";
import {
  clearRiderPresence,
  getRiderPresenceBatch,
  recordRiderHeartbeat,
  resolveRiderPresence,
  RIDER_PRESENCE_POLICY,
  RIDER_PRESENCE_STATES,
} from "../lib/riderPresence.mjs";

function createFakeRedis() {
  const store = new Map();
  const ttls = new Map();
  return {
    store,
    ttls,
    async get(key) {
      return store.get(key) ?? null;
    },
    async mGet(keys) {
      return keys.map((k) => store.get(k) ?? null);
    },
    async set(key, value, opts) {
      store.set(key, value);
      if (opts?.EX) ttls.set(key, opts.EX);
      return "OK";
    },
    async del(key) {
      ttls.delete(key);
      return store.delete(key) ? 1 : 0;
    },
  };
}

test("resolveRiderPresence distinguishes OFFLINE, INACTIVE, CONNECTION_LOST, ONLINE_AVAILABLE, ONLINE_BUSY, and LOCATION_STALE", () => {
  const nowMs = Date.parse("2026-12-30T12:00:00.000Z");
  const isoAgo = (sec) => new Date(nowMs - sec * 1000).toISOString();

  // 1. Explicitly offline (even with fresh heartbeat)
  const offline = resolveRiderPresence({
    rider: { status: "active", available: false },
    presenceRecord: { lastHeartbeatAt: isoAgo(5), lastLocationAt: isoAgo(5) },
    activeDeliveryCount: 0,
    nowMs,
  });
  assert.equal(offline.state, RIDER_PRESENCE_STATES.OFFLINE);
  assert.equal(offline.availableForAssignment, false);
  assert.equal(offline.connected, false);

  // 2. Suspended rider is always OFFLINE
  const suspended = resolveRiderPresence({
    rider: { status: "suspended", available: true },
    presenceRecord: { lastHeartbeatAt: isoAgo(5) },
    nowMs,
  });
  assert.equal(suspended.state, RIDER_PRESENCE_STATES.OFFLINE);

  // 3. Available in DB, no heartbeat ever recorded -> INACTIVE (not fake online)
  const noHb = resolveRiderPresence({
    rider: { status: "active", available: true },
    presenceRecord: null,
    activeDeliveryCount: 0,
    nowMs,
  });
  assert.equal(noHb.state, RIDER_PRESENCE_STATES.INACTIVE);
  assert.equal(noHb.availableForAssignment, false);

  // 4. Available, connected within 90s, no active delivery -> ONLINE_AVAILABLE
  const avail = resolveRiderPresence({
    rider: { status: "active", available: true },
    presenceRecord: { lastHeartbeatAt: isoAgo(12), lastLocationAt: isoAgo(20) },
    activeDeliveryCount: 0,
    nowMs,
  });
  assert.equal(avail.state, RIDER_PRESENCE_STATES.ONLINE_AVAILABLE);
  assert.equal(avail.availableForAssignment, true);
  assert.equal(avail.connected, true);
  assert.equal(avail.locationFresh, true);
  assert.equal(avail.heartbeatAgeSec, 12);

  // 5. Connected, active delivery, fresh location (<= 120s) -> ONLINE_BUSY
  const busy = resolveRiderPresence({
    rider: { status: "active", available: true },
    presenceRecord: { lastHeartbeatAt: isoAgo(15), lastLocationAt: isoAgo(30) },
    activeDeliveryCount: 1,
    nowMs,
  });
  assert.equal(busy.state, RIDER_PRESENCE_STATES.ONLINE_BUSY);
  assert.equal(busy.connected, true);
  assert.equal(busy.hasActiveDelivery, true);
  assert.equal(busy.availableForAssignment, false);
  assert.equal(busy.locationFresh, true);

  // 6. Connected, active delivery, stale location (> 120s) -> LOCATION_STALE
  const locStale = resolveRiderPresence({
    rider: { status: "active", available: true },
    presenceRecord: { lastHeartbeatAt: isoAgo(15), lastLocationAt: isoAgo(125) },
    activeDeliveryCount: 1,
    nowMs,
  });
  assert.equal(locStale.state, RIDER_PRESENCE_STATES.LOCATION_STALE);
  assert.equal(locStale.connected, true);
  assert.equal(locStale.locationFresh, false);
  assert.equal(locStale.hasActiveDelivery, true);

  // 7. Heartbeat expired (> 90s) during active delivery -> CONNECTION_LOST (NOT OFFLINE)
  const connLost = resolveRiderPresence({
    rider: { status: "active", available: true },
    presenceRecord: { lastHeartbeatAt: isoAgo(180), lastLocationAt: isoAgo(180) },
    activeDeliveryCount: 1,
    nowMs,
  });
  assert.equal(connLost.state, RIDER_PRESENCE_STATES.CONNECTION_LOST);
  assert.equal(connLost.connected, false);
  assert.equal(connLost.hasActiveDelivery, true);
  assert.equal(connLost.availableForAssignment, false);
  assert.equal(connLost.locationFresh, false);

  // 8. Idle > 15m with no active delivery -> INACTIVE
  const inactive = resolveRiderPresence({
    rider: { status: "active", available: true },
    presenceRecord: { lastHeartbeatAt: isoAgo(950), lastActivityAt: isoAgo(950) },
    activeDeliveryCount: 0,
    nowMs,
  });
  assert.equal(inactive.state, RIDER_PRESENCE_STATES.INACTIVE);
  assert.equal(inactive.availableForAssignment, false);
});

test("recordRiderHeartbeat merges location + heartbeat timestamps in Redis and handles clear", async () => {
  const fake = createFakeRedis();
  const deps = { client: fake, ready: true, namespace: "mfc-test" };

  const t1 = "2026-12-30T12:00:00.000Z";
  const t2 = "2026-12-30T12:00:30.000Z";

  // Location update stamps both heartbeat and location
  const r1 = await recordRiderHeartbeat(
    { riderId: "rdr_1", latitude: 17.9264, longitude: 83.4253, isLocationUpdate: true, nowIso: t1 },
    deps
  );
  assert.equal(r1.stored, true);
  assert.equal(fake.ttls.get("mfc-test:rider-presence:rdr_1"), RIDER_PRESENCE_POLICY.redisTtlSeconds);

  // Subsequent plain heartbeat refreshes lastHeartbeatAt without wiping lastLocationAt
  const r2 = await recordRiderHeartbeat({ riderId: "rdr_1", appState: "background", nowIso: t2 }, deps);
  assert.equal(r2.stored, true);
  assert.equal(r2.record.lastHeartbeatAt, t2);
  assert.equal(r2.record.lastLocationAt, t1);
  assert.equal(r2.record.appState, "background");

  const batch = await getRiderPresenceBatch(["rdr_1", "rdr_missing"], deps);
  assert.equal(batch.size, 1);
  assert.equal(batch.get("rdr_1").lastHeartbeatAt, t2);

  await clearRiderPresence("rdr_1", deps);
  const afterClear = await getRiderPresenceBatch(["rdr_1"], deps);
  assert.equal(afterClear.size, 0);
});

test("riderPresence gracefully degrades when Redis is unavailable", async () => {
  const deps = { client: null, ready: false, namespace: "mfc-down" };
  assert.equal((await recordRiderHeartbeat({ riderId: "rdr_1" }, deps)).stored, false);
  assert.equal((await getRiderPresenceBatch(["rdr_1"], deps)).size, 0);
  assert.equal(await clearRiderPresence("rdr_1", deps), false);
});
