import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const { Pool } = pg;
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SUPABASE_ROOT_CA_PATH = path.join(__dirname, "certs", "supabase-root-2021.crt");

let pool = null;
let migrationPool = null;

function isSupabaseHost(connectionString) {
  try {
    const host = new URL(connectionString).hostname.toLowerCase();
    return host.endsWith(".supabase.com") || host.endsWith(".supabase.co");
  } catch {
    return false;
  }
}

function loadBundledSupabaseCa() {
  try {
    if (fs.existsSync(SUPABASE_ROOT_CA_PATH)) {
      return fs.readFileSync(SUPABASE_ROOT_CA_PATH, "utf-8");
    }
  } catch {
    // Fall back to default system CA bundle
  }
  return null;
}

export function buildPoolConfig(connectionString, { max = 10 } = {}) {
  const isLocal =
    connectionString.includes("localhost") ||
    connectionString.includes("127.0.0.1");

  const caCert = process.env.DATABASE_SSL_CA?.trim();
  const disableSsl =
    isLocal || process.env.DATABASE_SSL_MODE?.trim().toLowerCase() === "disable";
  const bundledSupabaseCa =
    !disableSsl && !caCert && isSupabaseHost(connectionString)
      ? loadBundledSupabaseCa()
      : null;
  const sslConfig = disableSsl
    ? false
    : caCert
      ? { ca: caCert.replace(/\\n/g, "\n"), rejectUnauthorized: true }
      : bundledSupabaseCa
        ? { ca: bundledSupabaseCa, rejectUnauthorized: true }
        : { rejectUnauthorized: true };

  return {
    connectionString,
    max,
    idleTimeoutMillis: 20_000,
    connectionTimeoutMillis: 10_000,
    keepAlive: true,
    ssl: sslConfig,
  };
}

export function hasDatabase() {
  return Boolean(process.env.DATABASE_URL?.trim());
}

export function getMigrationConnectionString() {
  return (
    process.env.MIGRATION_DATABASE_URL?.trim() ||
    process.env.DATABASE_URL?.trim() ||
    ""
  );
}

export function hasMigrationDatabase() {
  return Boolean(getMigrationConnectionString());
}

export function isHostedDeployment() {
  return Boolean(
    process.env.NODE_ENV === "production" ||
      process.env.RENDER ||
      process.env.RENDER_EXTERNAL_URL ||
      process.env.VERCEL ||
      process.env.RAILWAY_ENVIRONMENT ||
      process.env.FLY_APP_NAME
  );
}

export function getDeploymentProvider() {
  if (process.env.RENDER || process.env.RENDER_EXTERNAL_URL) return "render";
  if (process.env.VERCEL) return "vercel";
  if (process.env.RAILWAY_ENVIRONMENT) return "railway";
  if (process.env.FLY_APP_NAME) return "fly";
  return process.env.NODE_ENV === "production" ? "production" : "local";
}

export function getPool() {
  if (!hasDatabase()) {
    throw new Error("DATABASE_URL environment variable is required.");
  }
  if (!pool) {
    const connectionString = process.env.DATABASE_URL.trim();
    pool = new Pool(buildPoolConfig(connectionString, { max: 10 }));
    pool.on("error", (err) => {
      console.error("PostgreSQL pool idle client error:", err?.message || err);
    });
  }
  return pool;
}

/**
 * Dedicated connection pool for schema migrations and controlled seeding.
 * Uses MIGRATION_DATABASE_URL when set so runtime DATABASE_URL can use least-privilege `mfc_app_role`.
 */
export function getMigrationPool() {
  const connectionString = getMigrationConnectionString();
  if (!connectionString) {
    throw new Error(
      "MIGRATION_DATABASE_URL (or DATABASE_URL fallback) is required for migrations."
    );
  }
  if (!migrationPool) {
    migrationPool = new Pool(buildPoolConfig(connectionString, { max: 4 }));
    migrationPool.on("error", (err) => {
      console.error(
        "PostgreSQL migration pool idle client error:",
        err?.message || err
      );
    });
  }
  return migrationPool;
}

export async function closePools() {
  const tasks = [];
  if (pool) {
    const p = pool;
    pool = null;
    tasks.push(p.end().catch(() => {}));
  }
  if (migrationPool) {
    const mp = migrationPool;
    migrationPool = null;
    tasks.push(mp.end().catch(() => {}));
  }
  await Promise.all(tasks);
}
