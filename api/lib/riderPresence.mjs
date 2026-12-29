import { getCacheConfig, getRedisClient, isRedisReady } from "./redisClient.mjs";
import { normalizeLatLngPair } from "./deliveryWorkflow.mjs";

export const RIDER_PRESENCE_POLICY = Object.freeze({
  heartbeatIntervalSeconds: 30,
  connectedMaxAgeSeconds: 90,
  locationStaleSeconds: 120,
  inactiveMaxAgeSeconds: 900, // 15 minutes without heartbeat/activity
  redisTtlSeconds: 86_400, // 24h retention for last-seen telemetry
});

export const RIDER_PRESENCE_STATES = Object.freeze({
  OFFLINE: "OFFLINE",
  ONLINE_AVAILABLE: "ONLINE_AVAILABLE",
  ONLINE_BUSY: "ONLINE_BUSY",
  CONNECTION_LOST: "CONNECTION_LOST",
  LOCATION_STALE: "LOCATION_STALE",
  INACTIVE: "INACTIVE",
});

const PRESENCE_LABELS = Object.freeze({
  OFFLINE: "Offline",
  ONLINE_AVAILABLE: "Available",
  ONLINE_BUSY: "Delivering",
  CONNECTION_LOST: "Connection lost",
  LOCATION_STALE: "Location stale",
  INACTIVE: "Inactive",
});

function resolveDeps(deps = {}) {
  const client = deps.client !== undefined ? deps.client : getRedisClient();
  const ready = deps.ready !== undefined ? deps.ready : isRedisReady();
  const namespace = deps.namespace ?? getCacheConfig().namespace;
  return { client: ready ? client : null, namespace };
}

export function riderPresenceKey(riderId, namespace = getCacheConfig().namespace) {
  return `${namespace}:rider-presence:${String(riderId || "").trim()}`;
}

function parseIsoMs(iso) {
  if (!iso || typeof iso !== "string") return NaN;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : NaN;
}

function ageSecondsFrom(iso, nowMs) {
  const ms = parseIsoMs(iso);
  if (!Number.isFinite(ms)) return null;
  return Math.max(0, Math.floor((nowMs - ms) / 1000));
}

function parsePresencePayload(raw) {
  if (!raw || typeof raw !== "string") return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const coords = normalizeLatLngPair(parsed.latitude, parsed.longitude);
    return {
      lastHeartbeatAt:
        typeof parsed.lastHeartbeatAt === "string" ? parsed.lastHeartbeatAt : null,
      lastLocationAt:
        typeof parsed.lastLocationAt === "string" ? parsed.lastLocationAt : null,
      lastActivityAt:
        typeof parsed.lastActivityAt === "string" ? parsed.lastActivityAt : null,
      appState:
        parsed.appState === "foreground" || parsed.appState === "background"
          ? parsed.appState
          : "foreground",
      latitude: coords?.latitude ?? null,
      longitude: coords?.longitude ?? null,
      heading:
        typeof parsed.heading === "number" &&
        Number.isFinite(parsed.heading) &&
        parsed.heading >= 0 &&
        parsed.heading <= 360
          ? parsed.heading
          : null,
      accuracyM:
        typeof parsed.accuracyM === "number" &&
        Number.isFinite(parsed.accuracyM) &&
        parsed.accuracyM >= 0 &&
        parsed.accuracyM <= 5000
          ? parsed.accuracyM
          : null,
    };
  } catch {
    return null;
  }
}

/**
 * Pure server-authoritative resolver distinguishing:
 *   OFFLINE | ONLINE_AVAILABLE | ONLINE_BUSY | CONNECTION_LOST | LOCATION_STALE | INACTIVE
 *
 * Uses ONLY server timestamps (`nowMs` + Redis server-stamped ISO strings).
 * Never auto-cancels active deliveries on missed heartbeats.
 */
export function resolveRiderPresence({
  rider,
  presenceRecord = null,
  activeDeliveryCount = 0,
  nowMs = Date.now(),
  policy = RIDER_PRESENCE_POLICY,
}) {
  const activeCount = Math.max(0, Math.floor(Number(activeDeliveryCount) || 0));
  const hasActiveDelivery = activeCount > 0;
  const lastHeartbeatAt = presenceRecord?.lastHeartbeatAt ?? null;
  const lastLocationAt = presenceRecord?.lastLocationAt ?? null;
  const lastActivityAt = presenceRecord?.lastActivityAt ?? lastHeartbeatAt ?? null;

  const heartbeatAgeSec = ageSecondsFrom(lastHeartbeatAt, nowMs);
  const locationAgeSec = ageSecondsFrom(lastLocationAt, nowMs);
  const activityAgeSec = ageSecondsFrom(lastActivityAt, nowMs);

  const locationFresh =
    locationAgeSec !== null && locationAgeSec <= policy.locationStaleSeconds;

  const base = {
    activeDeliveryCount: activeCount,
    hasActiveDelivery,
    lastHeartbeatAt,
    heartbeatAgeSec,
    lastLocationAt,
    locationAgeSec,
    locationFresh,
    lastActivityAt,
    appState: presenceRecord?.appState ?? null,
    policy: {
      heartbeatIntervalSeconds: policy.heartbeatIntervalSeconds,
      connectedMaxAgeSeconds: policy.connectedMaxAgeSeconds,
      locationStaleSeconds: policy.locationStaleSeconds,
      inactiveMaxAgeSeconds: policy.inactiveMaxAgeSeconds,
    },
  };

  // 1. Explicitly offline or disabled/revoked in PostgreSQL
  if (!rider || rider.status !== "active" || rider.available !== true) {
    return {
      ...base,
      state: RIDER_PRESENCE_STATES.OFFLINE,
      label: PRESENCE_LABELS.OFFLINE,
      connected: false,
      availableForAssignment: false,
    };
  }

  // 2. No heartbeat recorded yet or extended inactivity with no active delivery
  if (
    heartbeatAgeSec === null ||
    (!hasActiveDelivery &&
      activityAgeSec !== null &&
      activityAgeSec > policy.inactiveMaxAgeSeconds)
  ) {
    return {
      ...base,
      state: RIDER_PRESENCE_STATES.INACTIVE,
      label: PRESENCE_LABELS.INACTIVE,
      connected: false,
      availableForAssignment: false,
    };
  }

  // 3. Missed heartbeat window (> 90s): distinct from explicit OFFLINE
  //    Active deliveries remain intact and are never auto-cancelled.
  if (heartbeatAgeSec > policy.connectedMaxAgeSeconds) {
    return {
      ...base,
      state: RIDER_PRESENCE_STATES.CONNECTION_LOST,
      label: PRESENCE_LABELS.CONNECTION_LOST,
      connected: false,
      availableForAssignment: false,
    };
  }

  // 4. Connected with an active delivery
  if (hasActiveDelivery) {
    if (!locationFresh) {
      return {
        ...base,
        state: RIDER_PRESENCE_STATES.LOCATION_STALE,
        label: PRESENCE_LABELS.LOCATION_STALE,
        connected: true,
        availableForAssignment: false,
      };
    }
    return {
      ...base,
      state: RIDER_PRESENCE_STATES.ONLINE_BUSY,
      label: PRESENCE_LABELS.ONLINE_BUSY,
      connected: true,
      availableForAssignment: false,
    };
  }

  // 5. Connected, available, no active delivery
  return {
    ...base,
    state: RIDER_PRESENCE_STATES.ONLINE_AVAILABLE,
    label: PRESENCE_LABELS.ONLINE_AVAILABLE,
    connected: true,
    availableForAssignment: true,
  };
}

/**
 * Records a server-timestamped heartbeat (and optional valid GPS fix) in Redis.
 * Merges with existing presence fields so a heartbeat never wipes `lastLocationAt`.
 */
export async function recordRiderHeartbeat(
  {
    riderId,
    appState = "foreground",
    latitude = undefined,
    longitude = undefined,
    heading = null,
    accuracyM = null,
    isLocationUpdate = false,
    nowIso = null,
  },
  deps = {}
) {
  const { client, namespace } = resolveDeps(deps);
  if (!client || !riderId) {
    return { stored: false, record: null };
  }

  const serverIso = nowIso || new Date().toISOString();
  const key = riderPresenceKey(riderId, namespace);

  try {
    const existingRaw = await client.get(key);
    const existing = parsePresencePayload(existingRaw) || {};
    const coords = normalizeLatLngPair(latitude, longitude);
    const hasLocation = Boolean(coords || isLocationUpdate);

    const record = {
      lastHeartbeatAt: serverIso,
      lastLocationAt: hasLocation ? serverIso : existing.lastLocationAt ?? null,
      lastActivityAt: serverIso,
      appState:
        appState === "background" || appState === "foreground"
          ? appState
          : existing.appState ?? "foreground",
      latitude: coords ? coords.latitude : existing.latitude ?? null,
      longitude: coords ? coords.longitude : existing.longitude ?? null,
      heading:
        coords &&
        typeof heading === "number" &&
        Number.isFinite(heading) &&
        heading >= 0 &&
        heading <= 360
          ? heading
          : existing.heading ?? null,
      accuracyM:
        coords &&
        typeof accuracyM === "number" &&
        Number.isFinite(accuracyM) &&
        accuracyM >= 0 &&
        accuracyM <= 5000
          ? accuracyM
          : existing.accuracyM ?? null,
    };

    await client.set(key, JSON.stringify(record), {
      EX: RIDER_PRESENCE_POLICY.redisTtlSeconds,
    });
    return { stored: true, record };
  } catch {
    return { stored: false, record: null };
  }
}

export async function getRiderPresenceRecord(riderId, deps = {}) {
  const { client, namespace } = resolveDeps(deps);
  if (!client || !riderId) return null;
  try {
    const raw = await client.get(riderPresenceKey(riderId, namespace));
    return parsePresencePayload(raw);
  } catch {
    return null;
  }
}

export async function getRiderPresenceBatch(riderIds = [], deps = {}) {
  const result = new Map();
  const { client, namespace } = resolveDeps(deps);
  const uniqueIds = [...new Set(riderIds.filter(Boolean).map(String))];
  if (!client || uniqueIds.length === 0) return result;

  const keys = uniqueIds.map((id) => riderPresenceKey(id, namespace));
  try {
    const values =
      typeof client.mGet === "function"
        ? await client.mGet(keys)
        : await Promise.all(keys.map((k) => client.get(k)));
    for (let i = 0; i < uniqueIds.length; i += 1) {
      const parsed = parsePresencePayload(values[i]);
      if (parsed) result.set(uniqueIds[i], parsed);
    }
  } catch {
    // Graceful degradation on Redis outage
  }
  return result;
}

export async function clearRiderPresence(riderId, deps = {}) {
  const { client, namespace } = resolveDeps(deps);
  if (!client || !riderId) return false;
  try {
    await client.del(riderPresenceKey(riderId, namespace));
    return true;
  } catch {
    return false;
  }
}
