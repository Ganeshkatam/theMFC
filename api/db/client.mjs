import pg from "pg";

const { Pool } = pg;

let pool = null;

export function hasDatabase() {
  return Boolean(process.env.DATABASE_URL?.trim());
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
    const isLocal =
      connectionString.includes("localhost") ||
      connectionString.includes("127.0.0.1");

    const caCert = process.env.DATABASE_SSL_CA?.trim();
    const disableSsl =
      isLocal || process.env.DATABASE_SSL_MODE?.trim().toLowerCase() === "disable";
    const sslConfig = disableSsl
      ? false
      : caCert
        ? { ca: caCert.replace(/\\n/g, "\n"), rejectUnauthorized: true }
        : { rejectUnauthorized: true };

    pool = new Pool({
      connectionString,
      max: 10,
      idleTimeoutMillis: 20_000,
      connectionTimeoutMillis: 10_000,
      keepAlive: true,
      ssl: sslConfig,
    });

    pool.on("error", (err) => {
      console.error("PostgreSQL pool idle client error:", err?.message || err);
    });
  }
  return pool;
}
