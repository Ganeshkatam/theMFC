import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  normalizeLatLngPair,
  parseCoordsFromAddress,
  validateRiderLocationInput,
} from "../lib/deliveryWorkflow.mjs";
import {
  RIDER_LOCATION_TTL_SECONDS,
  clearCachedRiderLocation,
  getCachedRiderLocation,
  riderLocationKey,
  setCachedRiderLocation,
} from "../lib/riderLocationCache.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..", "..");

test("normalizeLatLngPair and parseCoordsFromAddress handle valid, legacy, and invalid coordinates", () => {
  assert.deepEqual(normalizeLatLngPair(17.9264123, 83.4253345), {
    latitude: 17.926412,
    longitude: 83.425335,
  });
  assert.equal(normalizeLatLngPair(91, 83.4), null);
  assert.equal(normalizeLatLngPair(17.9, -181), null);
  assert.equal(normalizeLatLngPair(NaN, 83.4), null);

  assert.deepEqual(
    parseCoordsFromAddress(
      "Adarsanagar, Tagarapuvalasa, Visakhapatnam 531162 (Pin: 17.92641, 83.42533)"
    ),
    { latitude: 17.92641, longitude: 83.42533 }
  );
  assert.equal(parseCoordsFromAddress("Main Road, Sangivalasa 531162"), null);
  assert.equal(parseCoordsFromAddress("Bad (Pin: 120.0, 83.4)"), null);
});

test("validateRiderLocationInput accepts valid telemetry and rejects malformed values", () => {
  const ok = validateRiderLocationInput({
    latitude: 17.92641,
    longitude: 83.42533,
    heading: 185.4,
    accuracyM: 12.5,
  });
  assert.equal(ok.ok, true);
  assert.equal(ok.latitude, 17.92641);
  assert.equal(ok.longitude, 83.42533);
  assert.equal(ok.heading, 185.4);
  assert.equal(ok.accuracyM, 12.5);

  assert.equal(validateRiderLocationInput({ latitude: "17.9", longitude: 83.4 }).ok, false);
  assert.equal(validateRiderLocationInput({ latitude: 95, longitude: 83.4 }).ok, false);
  assert.equal(validateRiderLocationInput({ latitude: 17.9, longitude: 83.4, heading: 365 }).ok, false);
  assert.equal(validateRiderLocationInput({ latitude: 17.9, longitude: 83.4, accuracyM: -1 }).ok, false);
  assert.equal(validateRiderLocationInput({ latitude: 17.9, longitude: 83.4, accuracyM: 9000 }).ok, false);
});

test("live delivery location keeps durable drop-off in Postgres and ephemeral rider GPS strictly in Redis", async () => {
  const [migSql, rollbackSql, repoSrc, outboxSrc, serverSrc] = await Promise.all([
    fs.readFile(path.join(ROOT, "api/db/migrations/035_delivery_live_location.sql"), "utf8"),
    fs.readFile(path.join(ROOT, "api/db/migrations/035_delivery_live_location.rollback.sql"), "utf8"),
    fs.readFile(path.join(ROOT, "api/db/pickupDeliveryRepository.mjs"), "utf8"),
    fs.readFile(path.join(ROOT, "api/db/outboxRepository.mjs"), "utf8"),
    fs.readFile(path.join(ROOT, "api/server.mjs"), "utf8"),
  ]);

  // Migration stores ONLY durable order drop-off coordinates — zero rider GPS columns
  assert.match(migSql, /chk_orders_delivery_coords_pair/);
  assert.equal(migSql.includes("rider_latitude"), false);
  assert.equal(migSql.includes("rider_location_updated_at"), false);
  assert.match(rollbackSql, /DROP COLUMN IF EXISTS delivery_latitude/);

  // Endpoint auth + rate limit + validation
  assert.match(serverSrc, /riderLocationMatch = pathname\.match\([\s\S]{0,80}location/);
  assert.match(serverSrc, /riderLocationLimiter\.consume/);
  assert.match(serverSrc, /validateRiderLocationInput\(body\)/);

  // Zero PostgreSQL writes/reads for temporary rider GPS
  assert.equal(repoSrc.includes("rider_latitude"), false);
  assert.equal(outboxSrc.includes("rider_latitude"), false);
  assert.match(repoSrc, /setCachedRiderLocation\(/);
  assert.match(repoSrc, /clearCachedRiderLocation\(deliveryId\)/);
  assert.match(repoSrc, /LIVE_LOCATION_UNAVAILABLE/);

  // Customer projection gates destination and riderLocation behind authorized
  assert.match(outboxSrc, /authorized && o\.fulfillment === "delivery"/);
  assert.match(outboxSrc, /authorized && isActiveDelivery/);
  assert.match(outboxSrc, /getCachedRiderLocation\(delivery\.id\)/);
});

test("riderLocationCache stores ephemeral GPS in Redis with TTL and fails softly when Redis is unavailable", async () => {
  const store = new Map();
  const optionsLog = [];
  const fakeClient = {
    async set(key, value, opts) {
      optionsLog.push({ key, opts });
      store.set(key, value);
      return "OK";
    },
    async get(key) {
      return store.get(key) ?? null;
    },
    async del(key) {
      store.delete(key);
      return 1;
    },
  };
  const deps = { client: fakeClient, ready: true, namespace: "testmfc" };

  const saved = await setCachedRiderLocation(
    {
      deliveryId: "del_1",
      riderId: "rid_1",
      latitude: 17.9264,
      longitude: 83.4253,
      heading: 120,
      accuracyM: 10,
      updatedAt: "2026-12-29T15:00:00.000Z",
    },
    deps
  );
  assert.deepEqual(saved, { cached: true });
  assert.equal(optionsLog[0].opts.EX, RIDER_LOCATION_TTL_SECONDS);

  const readBack = await getCachedRiderLocation("del_1", deps);
  assert.equal(readBack.latitude, 17.9264);
  assert.equal(readBack.longitude, 83.4253);
  assert.equal(readBack.riderId, "rid_1");

  assert.equal(await clearCachedRiderLocation("del_1", deps), true);
  assert.equal(store.has(riderLocationKey("del_1", "testmfc")), false);
  assert.equal(await getCachedRiderLocation("del_1", deps), null);

  // When Redis is unavailable, never writes to PostgreSQL and reports cached: false
  const offline = await setCachedRiderLocation(
    { deliveryId: "del_1", riderId: "rid_1", latitude: 17.92, longitude: 83.42 },
    { client: null, ready: false, namespace: "testmfc" }
  );
  assert.deepEqual(offline, { cached: false });
});
