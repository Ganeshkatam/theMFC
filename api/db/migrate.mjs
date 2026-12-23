import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { closePools, getMigrationPool, hasMigrationDatabase } from "./client.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCHEMA_PATH = path.join(__dirname, "schema.sql");
const SEED_STORE_PATH = path.join(__dirname, "..", "data", "mfc-store.json");

export async function runMigrationsAndSeed() {
  if (!hasMigrationDatabase()) {
    console.log("MIGRATION_DATABASE_URL / DATABASE_URL not set; skipping Postgres migration.");
    return false;
  }

  const pool = getMigrationPool();
  const schemaSql = await fs.readFile(SCHEMA_PATH, "utf-8");
  await pool.query(schemaSql);
  await pool.query("ALTER TABLE branches ADD COLUMN IF NOT EXISTS image_url TEXT;");
  await pool.query("ALTER TABLE branches ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION;");
  await pool.query("ALTER TABLE branches ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION;");
  await pool.query(`
    UPDATE branches SET latitude = 17.9265, longitude = 83.4285
    WHERE id = 'thagarapuvalasa' AND (latitude IS NULL OR longitude IS NULL);
    UPDATE branches SET latitude = 17.9128, longitude = 83.4045
    WHERE id = 'sangivalasa' AND (latitude IS NULL OR longitude IS NULL);
    UPDATE branches SET latitude = 18.1469, longitude = 83.6352
    WHERE id = 'pydibhimavaram' AND (latitude IS NULL OR longitude IS NULL);
  `);
  await pool.query("ALTER TABLE orders ADD COLUMN IF NOT EXISTS idempotency_key TEXT;");
  await pool.query("ALTER TABLE orders ADD COLUMN IF NOT EXISTS idempotency_fingerprint TEXT;");
  await pool.query(
    "CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_idempotency_key ON orders(idempotency_key) WHERE idempotency_key IS NOT NULL;"
  );
  await pool.query("ALTER TABLE orders ADD COLUMN IF NOT EXISTS access_token_hash TEXT;");
  // Batch 4 versioned additive migration: canonical V1 order lifecycle (SUBMITTED -> ACCEPTED | REJECTED)
  const batch4Sql = await fs.readFile(
    path.join(__dirname, "migrations", "004_canonical_order_lifecycle.sql"),
    "utf-8"
  );
  await pool.query(batch4Sql);
  // Batch 5 versioned additive migration: kitchen tickets, dining tables, and dine-in sessions
  const batch5Sql = await fs.readFile(
    path.join(__dirname, "migrations", "005_kitchen_and_dine_in.sql"),
    "utf-8"
  );
  await pool.query(batch5Sql);
  // Batch 6 versioned additive migration: rider identity, delivery assignments/events, pickup handovers
  const batch6Sql = await fs.readFile(
    path.join(__dirname, "migrations", "006_pickup_and_rider_operations.sql"),
    "utf-8"
  );
  await pool.query(batch6Sql);
  // Batch 7 versioned additive migration: transactional outbox, notifications & customer tracking
  const batch7Sql = await fs.readFile(
    path.join(__dirname, "migrations", "007_tracking_notifications_outbox.sql"),
    "utf-8"
  );
  await pool.query(batch7Sql);
  // Batch 8 Remediation migration: least-privilege mfc_app_role & revoke unintended anon/authenticated grants
  const batch8Sql = await fs.readFile(
    path.join(__dirname, "migrations", "008_database_privilege_hardening.sql"),
    "utf-8"
  );
  await pool.query(batch8Sql);
  // Migration 009: dedicated menu_items description column + idempotent backfill
  const mig009Sql = await fs.readFile(
    path.join(__dirname, "migrations", "009_menu_item_descriptions.sql"),
    "utf-8"
  );
  await pool.query(mig009Sql);
  // Migration 010: runtime role attribute enforcement & future-table default privileges (DEF-020)
  const mig010Sql = await fs.readFile(
    path.join(__dirname, "migrations", "010_runtime_role_governance.sql"),
    "utf-8"
  );
  await pool.query(mig010Sql);
  // Migration 011: enable email template for DELIVERY_DELIVERED
  const mig011Sql = await fs.readFile(
    path.join(__dirname, "migrations", "011_delivery_delivered_email_template.sql"),
    "utf-8"
  );
  await pool.query(mig011Sql);
  // Migration 012: rider FCM device push tokens
  const mig012Sql = await fs.readFile(
    path.join(__dirname, "migrations", "012_rider_push_tokens.sql"),
    "utf-8"
  );
  await pool.query(mig012Sql);
  // Migration 013: customer FCM web/mobile device push tokens
  const mig013Sql = await fs.readFile(
    path.join(__dirname, "migrations", "013_customer_push_tokens.sql"),
    "utf-8"
  );
  await pool.query(mig013Sql);
  // Migration 014: allow 'push' channel in notification_deliveries for FCM dedup/tracking
  const mig014Sql = await fs.readFile(
    path.join(__dirname, "migrations", "014_fcm_push_channel.sql"),
    "utf-8"
  );
  await pool.query(mig014Sql);
  // Migration 015: composite FK enforcing dine_in_sessions(table_id, branch_id) integrity
  const mig015Sql = await fs.readFile(
    path.join(__dirname, "migrations", "015_dine_in_branch_table_integrity.sql"),
    "utf-8"
  );
  await pool.query(mig015Sql);
  await pool.query(`
    INSERT INTO menu_item_variants (menu_item_id, label, short_label, multiplier, sort_order)
    SELECT m.id, v.label, v.short_label, v.multiplier, v.sort_order
    FROM menu_items m
    CROSS JOIN (
      VALUES
        ('250 g', '250g', 0.25::double precision, 1),
        ('500 g', '500g', 0.5::double precision, 2),
        ('1 kg', '1kg', 1.0::double precision, 3)
    ) AS v(label, short_label, multiplier, sort_order)
    WHERE lower(trim(m.unit)) = 'per kg'
      AND m.category_id IN ('sweets', 'namkeen', 'bakery', 'cakes', 'pastries')
    ON CONFLICT (menu_item_id, label) DO NOTHING;
  `);

  // Seed initial store data only if branches table is empty
  const { rows: existingBranches } = await pool.query(
    "SELECT COUNT(*)::int AS count FROM branches"
  );

  if (existingBranches[0].count === 0) {
    const raw = await fs.readFile(SEED_STORE_PATH, "utf-8");
    const seed = JSON.parse(raw);

    await pool.query(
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
      await pool.query(
        `INSERT INTO branches (
          id, slug, name, short_name, badge, address, pin,
          primary_phone, whatsapp_phone, secondary_phones,
          hours_summary, hours_detail, is_hours_verified,
          open_hour, open_minute, close_hour, close_minute,
          floors, ratings_summary, google_maps_query, note
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7,
          $8, $9, $10::jsonb,
          $11, $12, $13,
          $14, $15, $16, $17,
          $18::jsonb, $19, $20, $21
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
          b.note ?? null,
        ]
      );
    }

    for (let idx = 0; idx < (seed.categories || []).length; idx++) {
      const c = seed.categories[idx];
      await pool.query(
        `INSERT INTO categories (id, label, floor, subtitle, sort_order)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (id) DO NOTHING`,
        [c.id, c.label, c.floor, c.subtitle, idx]
      );
    }

    const DEFAULT_CATEGORY_IMAGES = {
      sweets: "/images/gulab-jamun.webp",
      namkeen: "/images/snacks.webp",
      bakery: "/images/fullcake.webp",
      cakes: "/images/fullcake.webp",
      pastries: "/images/fullcake.webp",
      biryani: "/images/biryaniplate.webp",
      curries: "/images/dish.webp",
      "roti-naans": "/images/dish.webp",
      kababs: "/images/dish.webp",
      starters: "/images/dish.webp",
      "fried-chicken": "/images/combo.webp",
      noodles: "/images/dish.webp",
      "fried-rice": "/images/biryaniplate.webp",
      burgers: "/images/combo.webp",
      mocktails: "/images/combo.webp",
      milkshakes: "/images/combo.webp",
      beverages: "/images/combo.webp",
    };

    for (const m of seed.menu || []) {
      const imageUrl =
        (typeof m.imageUrl === "string" && m.imageUrl.trim()) ||
        DEFAULT_CATEGORY_IMAGES[m.category] ||
        "/images/sweet.webp";
      await pool.query(
        `INSERT INTO menu_items (
          id, name, category_id, floor, dietary,
          rate, unit, rate_source, available, featured, note, image_url
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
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
          m.note ?? null,
          imageUrl,
        ]
      );
    }
  }

  return true;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  runMigrationsAndSeed()
    .then(async (ran) => {
      if (ran) console.log("Supabase PostgreSQL schema & seed verified.");
      await closePools();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error("Migration failed:", err);
      await closePools();
      process.exit(1);
    });
}
