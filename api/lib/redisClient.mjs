import { createClient } from "redis";

const DEFAULT_NAMESPACE = "mfc";
const DEFAULT_VERSION = "v1";
const CONNECT_TIMEOUT_MS = 3000;
const MAX_RETRIES = 5;

let sharedClient = null;
let initialized = false;
let lastErrorLoggedAt = 0;

export function getCacheConfig(env = process.env) {
  const redisUrl = String(env.REDIS_URL || "").trim();
  const rawEnabled = String(env.CACHE_ENABLED ?? "auto").trim().toLowerCase();
  const enabled =
    rawEnabled === "" || rawEnabled === "auto"
      ? Boolean(redisUrl)
      : rawEnabled !== "false" && rawEnabled !== "0";
  const namespace =
    String(env.CACHE_NAMESPACE || DEFAULT_NAMESPACE)
      .trim()
      .replace(/[^a-zA-Z0-9_-]/g, "") || DEFAULT_NAMESPACE;
  const rawVersion = String(env.CACHE_VERSION || "auto").trim();
  const deployCommit = String(
    env.RENDER_GIT_COMMIT || env.VERCEL_GIT_COMMIT_SHA || ""
  )
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 8);
  const version =
    !rawVersion || rawVersion.toLowerCase() === "auto"
      ? deployCommit
        ? `v-${deployCommit}`
        : DEFAULT_VERSION
      : rawVersion.replace(/[^a-zA-Z0-9._-]/g, "") || DEFAULT_VERSION;

  const isTls = redisUrl.startsWith("rediss://");
  return {
    enabled,
    redisUrl,
    namespace,
    version,
    isTls,
    configured: Boolean(enabled && redisUrl),
  };
}

function logEvent(level, event, meta = {}) {
  const payload = JSON.stringify({
    ts: new Date().toISOString(),
    level,
    component: "redis",
    event,
    ...meta,
  });
  if (level === "error") {
    console.error(payload);
  } else {
    console.log(payload);
  }
}

export async function initRedis(env = process.env) {
  if (initialized) return sharedClient;
  initialized = true;

  const cfg = getCacheConfig(env);
  if (!cfg.enabled) {
    logEvent("info", "cache_disabled", { namespace: cfg.namespace, version: cfg.version });
    return null;
  }

  if (!cfg.redisUrl) {
    logEvent("info", "redis_url_missing_fallback_db", {
      namespace: cfg.namespace,
      version: cfg.version,
    });
    return null;
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(cfg.redisUrl);
    if (parsedUrl.protocol !== "redis:" && parsedUrl.protocol !== "rediss:") {
      throw new Error("Unsupported protocol");
    }
  } catch {
    logEvent("error", "redis_url_invalid", {
      namespace: cfg.namespace,
      version: cfg.version,
    });
    return null;
  }

  const client = createClient({
    url: cfg.redisUrl,
    socket: {
      tls: cfg.isTls || undefined,
      connectTimeout: CONNECT_TIMEOUT_MS,
      reconnectStrategy(retries) {
        if (retries >= MAX_RETRIES) {
          logEvent("error", "redis_reconnect_exhausted", { retries });
          return false; // Stop unbounded retries; app continues on PostgreSQL fallback
        }
        return Math.min((retries + 1) * 200, 2000);
      },
    },
  });

  client.on("ready", () => {
    logEvent("info", "redis_ready", {
      host: parsedUrl.hostname,
      tls: cfg.isTls,
      namespace: cfg.namespace,
      version: cfg.version,
    });
  });

  client.on("end", () => {
    logEvent("info", "redis_connection_closed");
  });

  client.on("error", (err) => {
    const now = Date.now();
    if (now - lastErrorLoggedAt < 5000) return;
    lastErrorLoggedAt = now;
    // Never log credentials, tokens, or full connection URL
    logEvent("error", "redis_error", {
      code: err?.code || "UNKNOWN",
      message: err instanceof Error ? err.message : "Redis error",
    });
  });

  sharedClient = client;

  try {
    await Promise.race([
      client.connect().catch((err) => {
        // Swallow late rejection after timeout race so it never triggers unhandledRejection
        throw err;
      }),
      new Promise((_, reject) => {
        const t = setTimeout(
          () => reject(new Error("Redis initial connect timeout")),
          CONNECT_TIMEOUT_MS
        );
        t.unref?.();
      }),
    ]);
  } catch (err) {
    logEvent("error", "redis_startup_unavailable_fallback_db", {
      message: err instanceof Error ? err.message : "Connect failed",
    });
    // Non-fatal: app stays healthy using controlled PostgreSQL fallback
  }

  return sharedClient;
}

export function getRedisClient() {
  return sharedClient;
}

export function isRedisReady() {
  return Boolean(sharedClient && sharedClient.isReady);
}

export async function closeRedis() {
  if (!sharedClient) return;
  const client = sharedClient;
  sharedClient = null;
  initialized = false;
  try {
    if (client.isOpen) {
      await client.quit();
    }
  } catch {
    try {
      client.destroy();
    } catch {
      // Ignore during shutdown
    }
  }
}
