import { getCacheConfig, getRedisClient, isRedisReady } from "./redisClient.mjs";
import { normalizeLatLngPair } from "./deliveryWorkflow.mjs";

export const RIDER_LOCATION_TTL_SECONDS = 180;
export const RIDER_LOCATION_DB_SYNC_SECONDS = 30;

function resolveDeps(deps = {}) {
  const client = deps.client !== undefined ? deps.client : getRedisClient();
  const ready = deps.ready !== undefined ? deps.ready : isRedisReady();
  const namespace = deps.namespace ?? getCacheConfig().namespace;
  return { client: ready ? client : null, namespace };
}

export function riderLocationKey(deliveryId, namespace = getCacheConfig().namespace) {
  return `${namespace}:rider-loc:${String(deliveryId || "").trim()}`;
}

export function riderLocationSyncKey(deliveryId, namespace = getCacheConfig().namespace) {
  return `${namespace}:rider-loc-sync:${String(deliveryId || "").trim()}`;
}

function parseCachedPayload(raw) {
  if (!raw || typeof raw !== "string") return null;
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  const coords = normalizeLatLngPair(parsed?.latitude, parsed?.longitude);
  if (!coords) return null;
  const heading =
    typeof parsed?.heading === "number" &&
    Number.isFinite(parsed.heading) &&
    parsed.heading >= 0 &&
    parsed.heading <= 360
      ? parsed.heading
      : null;
  const accuracyM =
    typeof parsed?.accuracyM === "number" &&
    Number.isFinite(parsed.accuracyM) &&
    parsed.accuracyM >= 0 &&
    parsed.accuracyM <= 5000
      ? parsed.accuracyM
      : null;
  return {
    riderId: typeof parsed?.riderId === "string" ? parsed.riderId : null,
    latitude: coords.latitude,
    longitude: coords.longitude,
    heading,
    accuracyM,
    updatedAt: typeof parsed?.updatedAt === "string" ? parsed.updatedAt : null,
  };
}

/**
 * Combined Redis + PostgreSQL strategy:
 *   - Writes every valid live GPS ping to Redis with a short TTL (180s).
 *   - Uses a Redis NX throttle key (30s) to decide whether this ping should
 *     also checkpoint to PostgreSQL as the durable fallback.
 *   - If Redis is unavailable, gracefully signals `shouldPersistDb: true`.
 */
export async function setCachedRiderLocation(
  { deliveryId, riderId, latitude, longitude, heading = null, accuracyM = null, updatedAt },
  deps = {}
) {
  const { client, namespace } = resolveDeps(deps);
  if (!client || !deliveryId) {
    return { cached: false, shouldPersistDb: true };
  }

  const key = riderLocationKey(deliveryId, namespace);
  const syncKey = riderLocationSyncKey(deliveryId, namespace);
  const payload = JSON.stringify({
    riderId: riderId ?? null,
    latitude,
    longitude,
    heading,
    accuracyM,
    updatedAt: updatedAt || new Date().toISOString(),
  });

  try {
    await client.set(key, payload, { EX: RIDER_LOCATION_TTL_SECONDS });
    const acquired = await client.set(syncKey, "1", {
      NX: true,
      EX: RIDER_LOCATION_DB_SYNC_SECONDS,
    });
    return { cached: true, shouldPersistDb: acquired === "OK" };
  } catch {
    return { cached: false, shouldPersistDb: true };
  }
}

export async function getCachedRiderLocation(deliveryId, deps = {}) {
  const { client, namespace } = resolveDeps(deps);
  if (!client || !deliveryId) return null;
  try {
    const raw = await client.get(riderLocationKey(deliveryId, namespace));
    return parseCachedPayload(raw);
  } catch {
    return null;
  }
}

export async function clearCachedRiderLocation(deliveryId, deps = {}) {
  const { client, namespace } = resolveDeps(deps);
  if (!client || !deliveryId) return false;
  try {
    await client.del([
      riderLocationKey(deliveryId, namespace),
      riderLocationSyncKey(deliveryId, namespace),
    ]);
    return true;
  } catch {
    return false;
  }
}
