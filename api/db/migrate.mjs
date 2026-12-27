import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { closePools, getMigrationPool, hasMigrationDatabase } from "./client.mjs";
import { V1_EXCLUDED_BRANCH_IDS, isV1ParticipatingBranch } from "../lib/v1BranchScope.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCHEMA_PATH = path.join(__dirname, "schema.sql");
const MIGRATIONS_DIR = path.join(__dirname, "migrations");
const SEED_STORE_PATH = path.join(__dirname, "..", "data", "mfc-store.json");
const MIGRATION_ADVISORY_LOCK_KEY = 726190201;

export function computeMigrationChecksum(sql) {
  const normalized = String(sql || "").replace(/\r\n/g, "\n");
  return crypto.createHash("sha256").update(normalized, "utf8").digest("hex");
}

export async function loadVersionedMigrations(migrationsDir = MIGRATIONS_DIR) {
  const entries = await fs.readdir(migrationsDir);
  const files = entries
    .filter((f) => /^\d{3}_.+\.sql$/.test(f) && !f.includes(".rollback."))
    .sort();

  const migrations = [];
  for (const filename of files) {
    const version = filename.slice(0, 3);
    const sql = await fs.readFile(path.join(migrationsDir, filename), "utf-8");
    migrations.push({
      version,
      filename,
      sql,
      checksum: computeMigrationChecksum(sql),
    });
  }
  return migrations;
}

async function ensureMigrationLedger(client) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS public.schema_migrations (
      version TEXT PRIMARY KEY,
      filename TEXT NOT NULL UNIQUE,
      checksum TEXT NOT NULL CHECK (checksum ~ '^[0-9a-f]{64}$'),
      status TEXT NOT NULL DEFAULT 'applied' CHECK (status IN ('applied', 'failed')),
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    ALTER TABLE public.schema_migrations ENABLE ROW LEVEL SECURITY;
  `);
}

export async function getMigrationStatus() {
  if (!hasMigrationDatabase()) {
    throw new Error("MIGRATION_DATABASE_URL / DATABASE_URL not set.");
  }
  const pool = getMigrationPool();
  const client = await pool.connect();
  try {
    const migrations = await loadVersionedMigrations();
    const existsRes = await client.query(
      `SELECT to_regclass('public.schema_migrations') AS oid`
    );
    const ledger = new Map();
    if (existsRes.rows[0]?.oid) {
      const { rows } = await client.query(
        `SELECT version, filename, checksum, status, applied_at FROM public.schema_migrations ORDER BY version ASC`
      );
      for (const r of rows) ledger.set(r.version, r);
    }
    return migrations.map((m) => {
      const rec = ledger.get(m.version);
      return {
        version: m.version,
        filename: m.filename,
        status: rec ? rec.status : "pending",
        checksumMatch: rec ? rec.checksum === m.checksum : null,
        appliedAt: rec?.applied_at instanceof Date ? rec.applied_at.toISOString() : rec?.applied_at ?? null,
      };
    });
  } finally {
    client.release();
  }
}

export async function runMigrationsAndSeed() {
  if (!hasMigrationDatabase()) {
    console.log("MIGRATION_DATABASE_URL / DATABASE_URL not set; skipping Postgres migration.");
    return false;
  }

  const pool = getMigrationPool();
  const client = await pool.connect();
  let lockHeld = false;

  try {
    // Prevent concurrent migration execution across deploy jobs / processes
    await client.query("SELECT pg_advisory_lock($1)", [MIGRATION_ADVISORY_LOCK_KEY]);
    lockHeld = true;

    const schemaSql = await fs.readFile(SCHEMA_PATH, "utf-8");
    await client.query(schemaSql);
    await client.query("ALTER TABLE branches ADD COLUMN IF NOT EXISTS image_url TEXT;");
    await client.query("ALTER TABLE branches ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION;");
    await client.query("ALTER TABLE branches ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION;");
    await client.query(`
      UPDATE branches SET latitude = 17.9265, longitude = 83.4285
      WHERE id = 'thagarapuvalasa' AND (latitude IS NULL OR longitude IS NULL);
      UPDATE branches SET latitude = 17.9128, longitude = 83.4045
      WHERE id = 'sangivalasa' AND (latitude IS NULL OR longitude IS NULL);
      UPDATE branches SET latitude = 18.1469, longitude = 83.6352
      WHERE id = 'pydibhimavaram' AND (latitude IS NULL OR longitude IS NULL);
    `);
    await client.query("ALTER TABLE orders ADD COLUMN IF NOT EXISTS idempotency_key TEXT;");
    await client.query("ALTER TABLE orders ADD COLUMN IF NOT EXISTS idempotency_fingerprint TEXT;");
    await client.query(
      "CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_idempotency_key ON orders(idempotency_key) WHERE idempotency_key IS NOT NULL;"
    );
    await client.query("ALTER TABLE orders ADD COLUMN IF NOT EXISTS access_token_hash TEXT;");

    // DB-GAP-013: Checksum-verified versioned migration ledger
    await ensureMigrationLedger(client);
    const existingLedgerRes = await client.query(
      `SELECT version, filename, checksum, status FROM public.schema_migrations`
    );
    const ledger = new Map(existingLedgerRes.rows.map((r) => [r.version, r]));

    const migrations = await loadVersionedMigrations();
    for (const m of migrations) {
      const recorded = ledger.get(m.version);
      if (recorded) {
        if (recorded.checksum !== m.checksum) {
          throw new Error(
            `Migration checksum mismatch for ${m.filename} (recorded=${recorded.checksum}, file=${m.checksum}). Refusing to proceed.`
          );
        }
        if (recorded.status === "applied") {
          continue;
        }
      }

      try {
        await client.query(m.sql);
        await client.query(
          `INSERT INTO public.schema_migrations (version, filename, checksum, status, applied_at)
           VALUES ($1, $2, $3, 'applied', NOW())
           ON CONFLICT (version)
           DO UPDATE SET
             filename = EXCLUDED.filename,
             checksum = EXCLUDED.checksum,
             status = 'applied',
             applied_at = NOW()`,
          [m.version, m.filename, m.checksum]
        );
      } catch (migErr) {
        // Record failure state without masking the original error
        await client.query("ROLLBACK").catch(() => {});
        await client
          .query(
            `INSERT INTO public.schema_migrations (version, filename, checksum, status, applied_at)
             VALUES ($1, $2, $3, 'failed', NOW())
             ON CONFLICT (version)
             DO UPDATE SET status = 'failed', applied_at = NOW()`,
            [m.version, m.filename, m.checksum]
          )
          .catch(() => {});
        throw migErr;
      }
    }

    // Seed initial store data only if branches table is empty
    const { rows: existingBranches } = await client.query(
      "SELECT COUNT(*)::int AS count FROM branches"
    );

    if (existingBranches[0].count === 0) {
      const raw = await fs.readFile(SEED_STORE_PATH, "utf-8");
      const seed = JSON.parse(raw);

      await client.query(
        `INSERT INTO brand_settings (id, data, updated_at)
         VALUES ('default', $1::jsonb, $2::timestamptz)
         ON CONFLICT (id) DO NOTHING`,
        [
          JSON.stringify({
            brand: seed.brand,
            floorShowcase: seed.floorShowcase,
          }),
          seed.updatedAt || new Date().toISOString(),
        ]
      );

      for (const b of seed.branches || []) {
        await client.query(
          `INSERT INTO branches (
            id, slug, name, short_name, badge, address, pin,
            primary_phone, whatsapp_phone, secondary_phones,
            hours_summary, hours_detail, is_hours_verified,
            open_hour, open_minute, close_hour, close_minute,
            floors, ratings_summary, google_maps_query, image_url, note, active, cod_enabled, delivery_radius_km
          ) VALUES (
            $1, $2, $3, $4, $5, $6, $7,
            $8, $9, $10::jsonb,
            $11, $12, $13,
            $14, $15, $16, $17,
            $18::jsonb, $19, $20, $21, $22, $23, $24, $25
          ) ON CONFLICT (id) DO NOTHING`,
          [
            b.id,
            b.slug,
            b.name,
            b.shortName,
            b.badge,
            b.address,
            b.pin,
            b.primaryPhone,
            b.whatsappPhone,
            JSON.stringify(b.secondaryPhones || []),
            b.hoursSummary,
            b.hoursDetail,
            Boolean(b.isHoursVerified),
            b.openHour,
            b.openMinute,
            b.closeHour,
            b.closeMinute,
            JSON.stringify(b.floors || []),
            b.ratingsSummary,
            b.googleMapsQuery,
            typeof b.imageUrl === "string" && b.imageUrl.trim() ? b.imageUrl.trim() : null,
            b.note ?? null,
            isV1ParticipatingBranch(b.id),
            b.codEnabled !== undefined ? Boolean(b.codEnabled) : true,
            typeof b.deliveryRadiusKm === "number" ? b.deliveryRadiusKm : 10,
          ]
        );
      }

      const SUPABASE_CATEGORIES_BUCKET = `${(
        process.env.SUPABASE_URL?.trim() ||
        "https://iufrorvgbxundoxeoome.supabase.co"
      ).replace(/\/+$/, "")}/storage/v1/object/public/categories`;

      const DEFAULT_CATEGORY_IMAGES = {
        biryani: `${SUPABASE_CATEGORIES_BUCKET}/biryani.webp`,
        curries: `${SUPABASE_CATEGORIES_BUCKET}/curries.webp`,
        "roti-naans": `${SUPABASE_CATEGORIES_BUCKET}/roti-naans.webp`,
        kababs: `${SUPABASE_CATEGORIES_BUCKET}/kababs.webp`,
        starters: `${SUPABASE_CATEGORIES_BUCKET}/starters.webp`,
        "fried-chicken": `${SUPABASE_CATEGORIES_BUCKET}/fried-chicken.webp`,
        noodles: `${SUPABASE_CATEGORIES_BUCKET}/noodles.webp`,
        "fried-rice": `${SUPABASE_CATEGORIES_BUCKET}/fried-rice.webp`,
        burgers: `${SUPABASE_CATEGORIES_BUCKET}/burgers.webp`,
      };

      const DEFAULT_CHEF_COMBO_ORDER = {
        "biryani-mfc-spl-family-pack-bucket-chicken-biryani": 1,
        "kababs-tandoori-khazana-mfc-special": 2,
        "fried-chicken-big-bucket": 3,
        "fried-chicken-mini-bucket": 4,
      };

      for (let idx = 0; idx < (seed.categories || []).length; idx++) {
        const c = seed.categories[idx];
        const categoryImageUrl =
          (typeof c.imageUrl === "string" && c.imageUrl.trim()) ||
          DEFAULT_CATEGORY_IMAGES[c.id] ||
          null;
        const isSpotlight =
          c.isSpotlight !== undefined ? Boolean(c.isSpotlight) : c.id === "biryani";
        await client.query(
          `INSERT INTO categories (id, label, floor, subtitle, sort_order, image_url, is_spotlight)
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           ON CONFLICT (id) DO NOTHING`,
          [c.id, c.label, c.floor, c.subtitle, idx, categoryImageUrl, isSpotlight]
        );
      }

      for (const m of seed.menu || []) {
        const imageUrl =
          (typeof m.imageUrl === "string" && m.imageUrl.trim()) ||
          DEFAULT_CATEGORY_IMAGES[m.category] ||
          `${SUPABASE_CATEGORIES_BUCKET}/biryani.webp`;
        const comboSortOrder =
          m.comboSortOrder !== undefined
            ? m.comboSortOrder
            : (DEFAULT_CHEF_COMBO_ORDER[m.id] ?? null);
        const isChefCombo =
          m.isChefCombo !== undefined ? Boolean(m.isChefCombo) : comboSortOrder !== null;
        await client.query(
          `INSERT INTO menu_items (
            id, name, category_id, floor, dietary,
            rate, unit, rate_source, available, featured, is_chef_combo, combo_sort_order, note, image_url
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
          ON CONFLICT (id) DO NOTHING`,
          [
            m.id,
            m.name,
            m.category,
            m.floor,
            m.dietary,
            m.rate,
            m.unit,
            m.rateSource || "unlisted",
            m.available ?? true,
            Boolean(m.featured),
            isChefCombo,
            comboSortOrder,
            m.note ?? null,
            imageUrl,
          ]
        );
      }
    }

    if (V1_EXCLUDED_BRANCH_IDS.length > 0) {
      await client.query(
        `UPDATE branches SET active = FALSE, updated_at = NOW() WHERE id = ANY($1::text[]) AND active = TRUE`,
        [V1_EXCLUDED_BRANCH_IDS]
      );
    }

    return true;
  } finally {
    if (lockHeld) {
      await client.query("SELECT pg_advisory_unlock($1)", [MIGRATION_ADVISORY_LOCK_KEY]).catch(() => {});
    }
    client.release();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const showStatus = process.argv.includes("--status");
  (showStatus ? getMigrationStatus() : runMigrationsAndSeed())
    .then(async (result) => {
      if (showStatus) {
        console.log(JSON.stringify({ migrations: result }, null, 2));
      } else if (result) {
        console.log("Supabase PostgreSQL schema, ledger & seed verified.");
      }
      await closePools();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error("Migration failed:", err);
      await closePools();
      process.exit(1);
    });
}
