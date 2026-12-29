import crypto from "node:crypto";
import { getPool } from "./client.mjs";
import { runMigrationsAndSeed } from "./migrate.mjs";
import { publicCache, DOMAIN_TTL_SECONDS } from "../lib/cache.mjs";
import { authSessionCache } from "../lib/authSessionCache.mjs";
import {
  ALLOWED_ORDER_TRANSITIONS,
  evaluateOrderTransition,
} from "../lib/orderLifecycle.mjs";
import { canPlaceDineInOrder } from "../lib/kitchenWorkflow.mjs";
import { enqueueOutboxEventTx } from "./outboxRepository.mjs";
import { createOrderBranchGroupsTx } from "./multiBranchOrderRepository.mjs";
import {
  listActiveOffers,
  recordOfferRedemptionTx,
  validateAndReserveOfferTx,
} from "./offersRepository.mjs";
import { resolveBestProductOffer, sanitizeOfferForPublic } from "../lib/offersEngine.mjs";
import { appendCataloguePriceAuditTx } from "./cataloguePricingRepository.mjs";
import { reserveStockForOrderTx } from "./branchInventoryRepository.mjs";
import {
  V1_RESTAURANT_CATEGORY_IDS,
  filterV1RestaurantCategories,
  isV1RestaurantCategory,
} from "../lib/v1RestaurantScope.mjs";
import {
  dietParamToDbValue,
  resolveMenuOrderSql,
} from "../lib/menuQuery.mjs";

export { ALLOWED_ORDER_TRANSITIONS };

const SUPABASE_CATEGORIES_BUCKET =
  "https://iufrorvgbxundoxeoome.supabase.co/storage/v1/object/public/categories";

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

export function getDefaultCategoryImage(categoryId) {
  return DEFAULT_CATEGORY_IMAGES[categoryId] || `${SUPABASE_CATEGORIES_BUCKET}/biryani.webp`;
}

function mapBranchRow(r) {
  return {
    id: r.id,
    slug: r.slug,
    name: r.name,
    shortName: r.short_name,
    badge: r.badge,
    address: r.address,
    pin: r.pin,
    primaryPhone: r.primary_phone,
    whatsappPhone: r.whatsapp_phone,
    secondaryPhones: r.secondary_phones ?? [],
    hoursSummary: r.hours_summary,
    hoursDetail: r.hours_detail,
    isHoursVerified: r.is_hours_verified,
    openHour: r.open_hour,
    openMinute: r.open_minute,
    closeHour: r.close_hour,
    closeMinute: r.close_minute,
    floors: r.floors ?? [],
    ratingsSummary: r.ratings_summary,
    googleMapsQuery: r.google_maps_query,
    ...(typeof r.latitude === "number" && Number.isFinite(r.latitude)
      ? { latitude: r.latitude }
      : {}),
    ...(typeof r.longitude === "number" && Number.isFinite(r.longitude)
      ? { longitude: r.longitude }
      : {}),
    ...(r.image_url ? { imageUrl: r.image_url } : {}),
    ...(r.note ? { note: r.note } : {}),
    ...(r.active !== undefined ? { active: Boolean(r.active) } : {}),
    ...(r.cod_enabled !== undefined ? { codEnabled: Boolean(r.cod_enabled) } : {}),
    ...(r.delivery_radius_km !== undefined && r.delivery_radius_km !== null
      ? { deliveryRadiusKm: Number(r.delivery_radius_km) }
      : {}),
  };
}

function mapCategoryRow(r) {
  return {
    id: r.id,
    label: r.label,
    floor: r.floor,
    subtitle: r.subtitle,
    ...(r.sort_order !== undefined && r.sort_order !== null ? { sortOrder: Number(r.sort_order) } : {}),
    ...(r.image_url ? { imageUrl: r.image_url } : {}),
    ...(r.is_spotlight !== undefined ? { isSpotlight: Boolean(r.is_spotlight) } : {}),
  };
}

function mapMenuRow(r, variants = []) {
  const updatedAtIso =
    r.updated_at instanceof Date
      ? r.updated_at.toISOString()
      : typeof r.updated_at === "string"
        ? r.updated_at
        : undefined;
  return {
    id: r.id,
    name: r.name,
    category: r.category_id,
    floor: r.floor,
    dietary: r.dietary,
    rate: r.rate,
    unit: r.unit,
    rateSource: r.rate_source,
    available: r.available,
    featured: r.featured,
    ...(r.is_chef_combo !== undefined ? { isChefCombo: Boolean(r.is_chef_combo) } : {}),
    ...(r.combo_sort_order !== undefined && r.combo_sort_order !== null
      ? { comboSortOrder: Number(r.combo_sort_order) }
      : {}),
    imageUrl: r.image_url,
    ...(r.description ? { description: r.description } : {}),
    ...(r.note ? { note: r.note } : {}),
    ...(updatedAtIso ? { updatedAt: updatedAtIso } : {}),
    ...(variants.length > 0 ? { variants } : {}),
  };
}

function mapUserRow(r) {
  return {
    id: r.id,
    name: r.name,
    email: r.email,
    passwordHash: r.password_hash,
    role: r.role,
    branchId: r.branch_id,
    gender: r.gender ?? null,
    active: r.active,
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at,
  };
}

/**
 * Non-DDL runtime readiness probe safe for least-privilege `mfc_app_role`.
 * Ordinary API startup must NOT execute schema migrations.
 */
export async function checkDatabaseReady() {
  const pool = getPool();
  await pool.query("SELECT 1");
}

export async function initRepository() {
  if (process.env.RUN_MIGRATIONS_ON_STARTUP === "true") {
    await runMigrationsAndSeed();
  }
  await checkDatabaseReady();
}

export async function hasAnyUser() {
  const pool = getPool();
  const { rows } = await pool.query("SELECT COUNT(*)::int AS count FROM users");
  return rows[0].count > 0;
}

export function invalidateStoreCache() {
  void publicCache.invalidateHomepage();
}

const SAFE_ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/;

function toIsoTimestamp(value) {
  if (!value) return new Date(0).toISOString();
  if (typeof value === "string" && SAFE_ISO_RE.test(value.trim())) {
    return value.trim();
  }
  if (value instanceof Date) return value.toISOString();
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? new Date(0).toISOString() : parsed.toISOString();
}

function compareIsoTimestamps(a, b) {
  const isoA = toIsoTimestamp(a);
  const isoB = toIsoTimestamp(b);
  const msA = Date.parse(isoA);
  const msB = Date.parse(isoB);
  if (msA !== msB) return msA - msB;
  // Tie-break within the same millisecond using padded microsecond fractional digits
  const fracA = (isoA.match(/\.(\d+)Z$/)?.[1] || "").padEnd(6, "0");
  const fracB = (isoB.match(/\.(\d+)Z$/)?.[1] || "").padEnd(6, "0");
  return fracA.localeCompare(fracB);
}

function maxIsoTimestamp(...values) {
  let best = new Date(0).toISOString();
  for (const v of values) {
    if (!v) continue;
    const candidate = toIsoTimestamp(v);
    if (compareIsoTimestamps(candidate, best) > 0) {
      best = candidate;
    }
  }
  return best;
}

export async function getStoreVersionInfo({ since = null, includeBranchOverrides = false } = {}) {
  const pool = getPool();
  const [summaryRes, branchOvRes] = await Promise.all([
    pool.query(`
      SELECT
        to_char(COALESCE((SELECT updated_at FROM brand_settings WHERE id = 'default'), 'epoch'::timestamptz) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS brand_updated_at,
        to_char(COALESCE((SELECT MAX(updated_at) FROM branches), 'epoch'::timestamptz) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS branches_updated_at,
        to_char(COALESCE((SELECT MAX(updated_at) FROM offers), 'epoch'::timestamptz) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS offers_updated_at,
        to_char(COALESCE((SELECT MAX(updated_at) FROM menu_items), 'epoch'::timestamptz) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS menu_updated_at,
        to_char(COALESCE((SELECT MAX(updated_at) FROM branch_menu_item_overrides), 'epoch'::timestamptz) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS item_overrides_updated_at,
        to_char(COALESCE((SELECT MAX(updated_at) FROM branch_variant_overrides), 'epoch'::timestamptz) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS variant_overrides_updated_at
    `),
    includeBranchOverrides
      ? pool.query(`
          SELECT branch_id,
                 to_char(MAX(updated_at) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS updated_at
          FROM (
            SELECT branch_id, updated_at FROM branch_menu_item_overrides
            UNION ALL
            SELECT branch_id, updated_at FROM branch_variant_overrides
          ) ov
          GROUP BY branch_id
        `)
      : Promise.resolve({ rows: [] }),
  ]);

  const row = summaryRes.rows[0] || {};
  const brand = toIsoTimestamp(row.brand_updated_at);
  const branches = toIsoTimestamp(row.branches_updated_at);
  const offers = toIsoTimestamp(row.offers_updated_at);
  const menu = toIsoTimestamp(row.menu_updated_at);
  const overrides = maxIsoTimestamp(row.item_overrides_updated_at, row.variant_overrides_updated_at);
  const updatedAt = maxIsoTimestamp(brand, branches, offers, menu, overrides);

  const versions = {
    brand,
    branches,
    offers,
    menu,
    overrides,
  };

  if (includeBranchOverrides) {
    const branchOverrides = {};
    for (const r of branchOvRes.rows) {
      if (r.branch_id) branchOverrides[r.branch_id] = toIsoTimestamp(r.updated_at);
    }
    versions.branchOverrides = branchOverrides;
  }

  let changedItemIds;
  if (since) {
    const trimmedSince = String(since).trim();
    const sinceDate = new Date(trimmedSince);
    if (!Number.isNaN(sinceDate.getTime())) {
      const pgSince = SAFE_ISO_RE.test(trimmedSince) ? trimmedSince : sinceDate.toISOString();
      const changedRes = await pool.query(
        `SELECT DISTINCT id FROM (
          SELECT id FROM menu_items WHERE updated_at > $1::timestamptz
          UNION
          SELECT menu_item_id AS id FROM branch_menu_item_overrides WHERE updated_at > $1::timestamptz
          UNION
          SELECT v.menu_item_id AS id
          FROM branch_variant_overrides bvo
          JOIN menu_item_variants v ON v.id = bvo.variant_id
          WHERE bvo.updated_at > $1::timestamptz
        ) changed
        LIMIT 51`,
        [pgSince]
      );
      if (changedRes.rows.length <= 50) {
        changedItemIds = changedRes.rows.map((r) => r.id).filter(Boolean);
      }
    }
  }

  return {
    updatedAt,
    versions,
    ...(changedItemIds !== undefined ? { changedItemIds } : {}),
  };
}

export async function getStoreVersion() {
  const info = await getStoreVersionInfo();
  return info.updatedAt;
}

export async function getMenuItemsByIds(ids = []) {
  const cleaned = [...new Set(ids.map((id) => String(id || "").trim()).filter(Boolean))].slice(0, 50);
  if (cleaned.length === 0) return [];
  const pool = getPool();
  const [menuRes, variantRes, activeOffers] = await Promise.all([
    pool.query(
      `SELECT id, name, category_id, floor, dietary, rate, unit,
              rate_source, available, featured, is_chef_combo, combo_sort_order,
              description, note, image_url, updated_at
       FROM menu_items
       WHERE id = ANY($1::text[])`,
      [cleaned]
    ),
    pool.query(
      `SELECT id, menu_item_id, label, short_label, multiplier, override_rate, available, sort_order
       FROM menu_item_variants
       WHERE menu_item_id = ANY($1::text[]) AND available = TRUE
       ORDER BY menu_item_id ASC, sort_order ASC, id ASC`,
      [cleaned]
    ),
    listActiveOffers({ client: pool }),
  ]);

  const variantsByItem = new Map();
  for (const v of variantRes.rows) {
    const list = variantsByItem.get(v.menu_item_id) || [];
    list.push({
      id: Number(v.id),
      label: v.label,
      shortLabel: v.short_label,
      multiplier: Number(v.multiplier),
      available: Boolean(v.available),
      ...(v.override_rate !== null ? { overrideRate: Number(v.override_rate) } : {}),
    });
    variantsByItem.set(v.menu_item_id, list);
  }

  return menuRes.rows.map((r) => {
    const item = mapMenuRow(r, variantsByItem.get(r.id) || []);
    const activeOffer = resolveBestProductOffer({ item, offers: activeOffers });
    return activeOffer ? { ...item, activeOffer } : item;
  });
}

export async function getFreshStore() {
  return fetchStoreFromDb();
}

/**
 * Server-authoritative, parameterized SQL catalogue query for the canonical `/menu` route.
 * Enforces the V1 category allowlist, validates explicit category slugs against active
 * database categories, applies filters/sorting in SQL, attaches active variants and
 * server-verified active offers, and returns deterministic pagination metadata.
 */
export async function queryMenuCatalog({
  category = "all",
  q = "",
  sort = "popular",
  diet = "all",
  availability = "available",
  minPrice = null,
  maxPrice = null,
  offer = false,
  floor = null,
  page = 1,
  limit = 20,
} = {}) {
  const pool = getPool();
  const [catRes, activeOffers] = await Promise.all([
    pool.query(
      "SELECT id, label, floor, subtitle, sort_order, image_url, is_spotlight FROM categories ORDER BY sort_order ASC, id ASC"
    ),
    listActiveOffers({ client: pool }),
  ]);

  const categories = filterV1RestaurantCategories(
    catRes.rows.map((r) => ({
      id: r.id,
      label: r.label,
      floor: r.floor,
      subtitle: r.subtitle,
      sortOrder: r.sort_order ?? 0,
      ...(r.image_url ? { imageUrl: r.image_url } : {}),
      isSpotlight: Boolean(r.is_spotlight),
    }))
  );
  const activeCatSet = new Set(categories.map((c) => c.id));

  if (category && category !== "all") {
    if (!isV1RestaurantCategory(category) || !activeCatSet.has(category)) {
      return {
        ok: false,
        status: 400,
        code: "INVALID_CATEGORY",
        error: "Requested category is unavailable or not found.",
        categories,
      };
    }
  }

  const allowedIds = [...V1_RESTAURANT_CATEGORY_IDS];
  const where = ["m.category_id = ANY($1::text[])"];
  const params = [allowedIds];
  const addParam = (val) => {
    params.push(val);
    return `$${params.length}`;
  };

  if (category && category !== "all") {
    where.push(`m.category_id = ${addParam(category)}`);
  }

  if (q && q.trim()) {
    const pattern = `%${q.trim().replace(/[%_\\]/g, "\\$&")}%`;
    const p = addParam(pattern);
    where.push(
      `(m.name ILIKE ${p} ESCAPE '\\' OR COALESCE(m.description, '') ILIKE ${p} ESCAPE '\\' OR COALESCE(m.note, '') ILIKE ${p} ESCAPE '\\' OR m.category_id ILIKE ${p} ESCAPE '\\')`
    );
  }

  const dbDiet = dietParamToDbValue(diet);
  if (dbDiet) {
    where.push(`m.dietary = ${addParam(dbDiet)}`);
  }

  if (floor) {
    where.push(`m.floor = ${addParam(floor)}`);
  }

  if (availability === "available") {
    where.push("m.available = TRUE");
  }

  if (minPrice !== null && Number.isFinite(minPrice)) {
    where.push(`m.rate IS NOT NULL AND m.rate >= ${addParam(minPrice)}`);
  }

  if (maxPrice !== null && Number.isFinite(maxPrice)) {
    where.push(`m.rate IS NOT NULL AND m.rate <= ${addParam(maxPrice)}`);
  }

  if (offer) {
    // Restrict strictly to items covered by an active product/category offer (verified again below)
    const offerProductIds = new Set();
    const offerCategoryIds = new Set();
    for (const off of activeOffers) {
      if (off.scope === "product" && Array.isArray(off.productIds)) {
        for (const pid of off.productIds) offerProductIds.add(pid);
      } else if (off.scope === "category" && Array.isArray(off.categoryIds)) {
        for (const cid of off.categoryIds) offerCategoryIds.add(cid);
      }
    }
    const pIds = [...offerProductIds];
    const cIds = [...offerCategoryIds].filter((cid) => activeCatSet.has(cid));
    if (pIds.length === 0 && cIds.length === 0) {
      return {
        ok: true,
        categories,
        items: [],
        pagination: {
          page,
          limit,
          total: 0,
          totalPages: 0,
        },
        updatedAt: new Date().toISOString(),
      };
    }
    const parts = [];
    if (pIds.length > 0) parts.push(`m.id = ANY(${addParam(pIds)}::text[])`);
    if (cIds.length > 0) parts.push(`m.category_id = ANY(${addParam(cIds)}::text[])`);
    where.push(`(${parts.join(" OR ")})`);
  }

  const whereSql = where.join(" AND ");
  const orderSql = resolveMenuOrderSql(sort);
  const offset = (page - 1) * limit;

  const countParams = [...params];
  const limitPlaceholder = addParam(limit);
  const offsetPlaceholder = addParam(offset);

  const [countRes, rowsRes] = await Promise.all([
    pool.query(`SELECT COUNT(*)::int AS total FROM menu_items m WHERE ${whereSql}`, countParams),
    pool.query(
      `SELECT m.id, m.name, m.category_id, m.floor, m.dietary, m.rate, m.unit,
              m.rate_source, m.available, m.featured, m.is_chef_combo, m.combo_sort_order,
              m.description, m.note, m.image_url, m.updated_at
       FROM menu_items m
       WHERE ${whereSql}
       ORDER BY ${orderSql}
       LIMIT ${limitPlaceholder} OFFSET ${offsetPlaceholder}`,
      params
    ),
  ]);

  const total = countRes.rows[0]?.total ?? 0;
  const totalPages = total === 0 ? 0 : Math.ceil(total / limit);
  const itemIds = rowsRes.rows.map((r) => r.id);

  const variantsByItem = new Map();
  if (itemIds.length > 0) {
    const varRes = await pool.query(
      `SELECT id, menu_item_id, label, short_label, multiplier, override_rate, available, sort_order
       FROM menu_item_variants
       WHERE menu_item_id = ANY($1::text[]) AND available = TRUE
       ORDER BY menu_item_id ASC, sort_order ASC, id ASC`,
      [itemIds]
    );
    for (const v of varRes.rows) {
      const list = variantsByItem.get(v.menu_item_id) || [];
      list.push({
        id: Number(v.id),
        label: v.label,
        shortLabel: v.short_label,
        multiplier: Number(v.multiplier),
        available: Boolean(v.available),
        ...(v.override_rate !== null ? { overrideRate: Number(v.override_rate) } : {}),
      });
      variantsByItem.set(v.menu_item_id, list);
    }
  }

  const items = rowsRes.rows
    .map((r) => {
      const item = mapMenuRow(r, variantsByItem.get(r.id) || []);
      const activeOffer = resolveBestProductOffer({ item, offers: activeOffers });
      return activeOffer ? { ...item, activeOffer } : item;
    })
    .filter((item) => (!offer ? true : Boolean(item.activeOffer && item.activeOffer.discountInr > 0)));

  return {
    ok: true,
    categories,
    items,
    pagination: {
      page,
      limit,
      total,
      totalPages,
    },
    updatedAt: new Date().toISOString(),
  };
}

async function fetchStoreFromDb() {
  const pool = getPool();
  const [brandRes, branchRes, catRes, menuRes, variantRes, versionRes, activeOffers] = await Promise.all([
    pool.query("SELECT data FROM brand_settings WHERE id = 'default'"),
    pool.query(
      `SELECT id, slug, name, short_name, badge, address, pin,
              primary_phone, whatsapp_phone, secondary_phones,
              hours_summary, hours_detail, is_hours_verified,
              open_hour, open_minute, close_hour, close_minute,
              floors, ratings_summary, google_maps_query,
              latitude, longitude, image_url, note,
              active, cod_enabled, delivery_radius_km
       FROM branches
       ORDER BY CASE id WHEN 'thagarapuvalasa' THEN 1 WHEN 'sangivalasa' THEN 2 ELSE 3 END`
    ),
    pool.query(
      "SELECT id, label, floor, subtitle, sort_order, image_url, is_spotlight FROM categories ORDER BY sort_order ASC, id ASC"
    ),
    pool.query(
      `SELECT id, name, category_id, floor, dietary, rate, unit,
              rate_source, available, featured, is_chef_combo, combo_sort_order,
              description, note, image_url, updated_at
       FROM menu_items
       ORDER BY created_at ASC, id ASC`
    ),
    pool.query(
      `SELECT id, menu_item_id, label, short_label, multiplier, override_rate, available, sort_order
       FROM menu_item_variants
       WHERE available = TRUE
       ORDER BY menu_item_id ASC, sort_order ASC, id ASC`
    ),
    pool.query(`
      SELECT to_char(GREATEST(
        COALESCE((SELECT updated_at FROM brand_settings WHERE id = 'default'), 'epoch'::timestamptz),
        COALESCE((SELECT MAX(updated_at) FROM menu_items), 'epoch'::timestamptz),
        COALESCE((SELECT MAX(updated_at) FROM branches), 'epoch'::timestamptz),
        COALESCE((SELECT MAX(updated_at) FROM offers), 'epoch'::timestamptz),
        COALESCE((SELECT MAX(updated_at) FROM branch_menu_item_overrides), 'epoch'::timestamptz),
        COALESCE((SELECT MAX(updated_at) FROM branch_variant_overrides), 'epoch'::timestamptz)
      ) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS updated_at
    `),
    listActiveOffers({ client: pool }),
  ]);

  const variantsByItem = new Map();
  for (const v of variantRes.rows) {
    const list = variantsByItem.get(v.menu_item_id) || [];
    list.push({
      id: Number(v.id),
      label: v.label,
      shortLabel: v.short_label,
      multiplier: Number(v.multiplier),
      available: Boolean(v.available),
      ...(v.override_rate !== null ? { overrideRate: Number(v.override_rate) } : {}),
    });
    variantsByItem.set(v.menu_item_id, list);
  }

  const settings = brandRes.rows[0]?.data ?? {};
  const val = versionRes.rows[0]?.updated_at;
  const versionIso = val ? toIsoTimestamp(val) : new Date().toISOString();

  const mappedMenu = menuRes.rows.map((r) => {
    const item = mapMenuRow(r, variantsByItem.get(r.id) || []);
    const activeOffer = resolveBestProductOffer({ item, offers: activeOffers });
    return activeOffer ? { ...item, activeOffer } : item;
  });

  return {
    brand: settings.brand,
    floorShowcase: settings.floorShowcase,
    fulfillmentRules: settings.fulfillmentRules ?? {},
    categories: catRes.rows.map(mapCategoryRow),
    branches: branchRes.rows.map(mapBranchRow),
    menu: mappedMenu,
    offers: activeOffers.map(sanitizeOfferForPublic).filter(Boolean),
    _rawActiveOffers: activeOffers,
    updatedAt: versionIso,
  };
}

export async function getStore() {
  return publicCache.getOrSet("store", "default", fetchStoreFromDb, {
    ttlSeconds: DOMAIN_TTL_SECONDS.store,
    hotKey: true,
  });
}

export async function updateMenuItem(id, patch, { actor = null, reason = null } = {}) {
  const pool = getPool();
  const client = await pool.connect();
  let rows;
  let cur;
  let variantRes;
  let activeOffers;
  try {
    await client.query("BEGIN");
    const existing = await client.query("SELECT * FROM menu_items WHERE id = $1 FOR UPDATE", [id]);
    if (existing.rows.length === 0) {
      await client.query("ROLLBACK");
      return null;
    }
    cur = existing.rows[0];
    const previousRate = cur.rate !== null ? Number(cur.rate) : null;
    const updatedRate = patch.rate !== undefined ? patch.rate : cur.rate;
    const nextRateNormalized = updatedRate !== null && updatedRate !== undefined ? Number(updatedRate) : null;
    const updatedRateSource =
      nextRateNormalized === null
        ? "unlisted"
        : patch.rate !== undefined
          ? "in-store-confirmed"
          : cur.rate_source;

    const nextDescription =
      patch.description !== undefined
        ? typeof patch.description === "string" && patch.description.trim()
          ? patch.description.trim().slice(0, 600)
          : null
        : cur.description;

    const nextFeatured =
      patch.featured !== undefined ? Boolean(patch.featured) : Boolean(cur.featured);
    const nextIsChefCombo =
      patch.isChefCombo !== undefined ? Boolean(patch.isChefCombo) : Boolean(cur.is_chef_combo);
    const nextComboSortOrder =
      patch.comboSortOrder !== undefined
        ? patch.comboSortOrder === null
          ? null
          : Number.isFinite(Number(patch.comboSortOrder))
            ? Math.trunc(Number(patch.comboSortOrder))
            : cur.combo_sort_order
        : cur.combo_sort_order;

    const updateRes = await client.query(
      `UPDATE menu_items
       SET available = $2, rate = $3, unit = $4, note = $5, rate_source = $6, image_url = $7, description = $8, featured = $9, is_chef_combo = $10, combo_sort_order = $11, updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [
        id,
        patch.available !== undefined ? patch.available : cur.available,
        nextRateNormalized,
        patch.unit !== undefined ? patch.unit : cur.unit,
        patch.note !== undefined ? patch.note : cur.note,
        updatedRateSource,
        patch.imageUrl !== undefined ? patch.imageUrl : cur.image_url,
        nextDescription,
        nextFeatured,
        nextIsChefCombo,
        nextComboSortOrder,
      ]
    );
    rows = updateRes.rows;

    if (patch.rate !== undefined && previousRate !== nextRateNormalized) {
      await appendCataloguePriceAuditTx(client, {
        actor,
        branchId: null,
        entityType: "item",
        entityId: id,
        action: "GLOBAL_ITEM_RATE_UPDATED",
        previousState: { rate: previousRate },
        newState: { rate: nextRateNormalized },
        reason,
      });
    }

    [variantRes, activeOffers] = await Promise.all([
      client.query(
        `SELECT id, menu_item_id, label, short_label, multiplier, override_rate, available, sort_order
         FROM menu_item_variants
         WHERE menu_item_id = $1 AND available = TRUE
         ORDER BY sort_order ASC, id ASC`,
        [id]
      ),
      listActiveOffers({ client }),
    ]);

    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
  const variants = variantRes.rows.map((v) => ({
    id: Number(v.id),
    label: v.label,
    shortLabel: v.short_label,
    multiplier: Number(v.multiplier),
    available: Boolean(v.available),
    ...(v.override_rate !== null ? { overrideRate: Number(v.override_rate) } : {}),
  }));
  const mappedItem = mapMenuRow(rows[0], variants);
  const activeOffer = resolveBestProductOffer({ item: mappedItem, offers: activeOffers });
  const updatedItem = activeOffer ? { ...mappedItem, activeOffer } : mappedItem;
  const updatedAt = toIsoTimestamp(rows[0].updated_at || new Date());
  await publicCache.invalidateProduct(updatedItem.id, updatedItem.category, {
    patchItem: updatedItem,
    previousCategoryId: cur.category_id,
    updatedAt,
  });
  return { item: updatedItem, updatedAt, previousImageUrl: cur.image_url || null };
}

export async function createMenuItem(newItem) {
  const pool = getPool();
  const { rows } = await pool.query(
    `INSERT INTO menu_items (
      id, name, category_id, floor, dietary, rate, unit, rate_source, available, featured, is_chef_combo, combo_sort_order, description, note, image_url
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
    RETURNING *`,
    [
      newItem.id,
      newItem.name,
      newItem.category,
      newItem.floor,
      newItem.dietary,
      newItem.rate,
      newItem.unit,
      newItem.rateSource,
      newItem.available,
      Boolean(newItem.featured),
      Boolean(newItem.isChefCombo),
      newItem.comboSortOrder !== undefined && newItem.comboSortOrder !== null
        ? Math.trunc(Number(newItem.comboSortOrder))
        : null,
      newItem.description ? String(newItem.description).trim().slice(0, 600) : null,
      newItem.note ?? null,
      newItem.imageUrl ?? null,
    ]
  );
  const createdItem = mapMenuRow(rows[0]);
  const updatedAt = toIsoTimestamp(rows[0].updated_at || new Date());
  await publicCache.invalidateProduct(createdItem.id, createdItem.category, {
    patchItem: createdItem,
    updatedAt,
    isNew: true,
  });
  return { item: createdItem, updatedAt };
}

export async function updateBranch(id, patch) {
  const pool = getPool();
  const existing = await pool.query("SELECT * FROM branches WHERE id = $1", [id]);
  if (existing.rows.length === 0) return null;
  const cur = existing.rows[0];
  const nextImageUrl =
    patch.imageUrl !== undefined
      ? typeof patch.imageUrl === "string" && patch.imageUrl.trim()
        ? patch.imageUrl.trim()
        : null
      : cur.image_url;
  const nextLatitude =
    patch.latitude !== undefined
      ? typeof patch.latitude === "number" && Number.isFinite(patch.latitude)
        ? patch.latitude
        : null
      : cur.latitude;
  const nextLongitude =
    patch.longitude !== undefined
      ? typeof patch.longitude === "number" && Number.isFinite(patch.longitude)
        ? patch.longitude
        : null
      : cur.longitude;
  const nextActive =
    patch.active !== undefined ? Boolean(patch.active) : cur.active !== undefined ? Boolean(cur.active) : true;
  const nextCodEnabled =
    patch.codEnabled !== undefined
      ? Boolean(patch.codEnabled)
      : cur.cod_enabled !== undefined
        ? Boolean(cur.cod_enabled)
        : true;
  const nextDeliveryRadiusKm =
    patch.deliveryRadiusKm !== undefined
      ? patch.deliveryRadiusKm === null
        ? null
        : Number(patch.deliveryRadiusKm)
      : cur.delivery_radius_km ?? null;
  const { rows } = await pool.query(
    `UPDATE branches
     SET hours_summary = $2, hours_detail = $3, is_hours_verified = $4, primary_phone = $5, image_url = $6, latitude = $7, longitude = $8, active = $9, cod_enabled = $10, delivery_radius_km = $11, updated_at = NOW()
     WHERE id = $1
     RETURNING *`,
    [
      id,
      patch.hoursSummary !== undefined ? patch.hoursSummary : cur.hours_summary,
      patch.hoursDetail !== undefined ? patch.hoursDetail : cur.hours_detail,
      patch.isHoursVerified !== undefined
        ? patch.isHoursVerified
        : cur.is_hours_verified,
      patch.primaryPhone !== undefined ? patch.primaryPhone : cur.primary_phone,
      nextImageUrl,
      nextLatitude,
      nextLongitude,
      nextActive,
      nextCodEnabled,
      nextDeliveryRadiusKm,
    ]
  );
  const updatedBranch = mapBranchRow(rows[0]);
  await publicCache.invalidateBranch(updatedBranch.id);
  return {
    branch: updatedBranch,
    updatedAt: new Date().toISOString(),
    previousImageUrl: cur.image_url || null,
  };
}

export function generateUniqueOrderId(branch) {
  const raw =
    typeof branch === "string"
      ? branch
      : branch?.code || branch?.id || branch?.shortName || "MFC";
  const prefix =
    String(raw)
      .replace(/[^a-zA-Z0-9]/g, "")
      .toUpperCase()
      .slice(0, 3)
      .padEnd(3, "X");
  const ts = Date.now().toString(36).toUpperCase();
  const rand = crypto.randomBytes(4).toString("hex").toUpperCase();
  return `MFC${prefix}${ts}${rand}`;
}

export function computeOrderFingerprint({
  branchId,
  fulfillment,
  customerId = null,
  dineInSessionId = null,
  dineInTableId = null,
  couponCode = null,
  customerName,
  customerPhone,
  deliveryAddress = "",
  instructions = "",
  items = [],
}) {
  const normalizedItems = [...items]
    .map((i) => ({
      productId: String(i.productId || ""),
      quantity: Number(i.quantity),
      packMultiplier:
        i.packMultiplier !== undefined && i.packMultiplier !== null
          ? Number(i.packMultiplier)
          : 1,
    }))
    .sort((a, b) =>
      a.productId.localeCompare(b.productId) ||
      a.packMultiplier - b.packMultiplier
    );

  const canonical = JSON.stringify({
    branchId: String(branchId || ""),
    fulfillment: String(fulfillment || ""),
    ...(customerId ? { customerId: String(customerId).trim() } : {}),
    ...(dineInSessionId ? { dineInSessionId: String(dineInSessionId).trim() } : {}),
    ...(dineInTableId ? { dineInTableId: String(dineInTableId).trim() } : {}),
    ...(couponCode ? { couponCode: String(couponCode).trim().toUpperCase() } : {}),
    customerName: String(customerName || "").trim(),
    customerPhone: String(customerPhone || "").replace(/\s+/g, ""),
    deliveryAddress: String(deliveryAddress || "").trim(),
    instructions: String(instructions || "").trim(),
    items: normalizedItems,
  });

  return crypto.createHash("sha256").update(canonical).digest("hex");
}

export async function createOrder(
  order,
  {
    idempotencyKey = null,
    idempotencyFingerprint = null,
    accessTokenHash = null,
    customerId = null,
    allowStaffAssisted = false,
    staffActor = null,
    dineInSessionId = null,
    dineInTableId = null,
    couponCode = null,
    offerLines = null,
    offerBranchIds = null,
    branchMetaById: callerBranchMeta = null,
  } = {}
) {
  const hasCustomerId =
    typeof customerId === "string" && customerId.trim().length > 0;
  const normalizedCustomerId = hasCustomerId ? customerId.trim() : null;
  if (!hasCustomerId && !allowStaffAssisted) {
    const err = new Error("Authenticated customer account is required to place an order.");
    err.code = "CUSTOMER_AUTH_REQUIRED";
    err.httpStatus = 401;
    throw err;
  }
  if (allowStaffAssisted && (!staffActor || !staffActor.id)) {
    const err = new Error("Authenticated staff actor is required for assisted orders.");
    err.code = "STAFF_AUTH_REQUIRED";
    err.httpStatus = 401;
    throw err;
  }
  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // R001 / R003: Atomically lock both dining table and dine-in session (same lock order as openDineInSession)
    // and enforce active === true, available === true, open session, and exact table/branch match.
    if (dineInSessionId) {
      const sesRes = await client.query(
        `SELECT s.id AS session_id, s.branch_id AS session_branch_id,
                s.table_id AS session_table_id, s.status AS session_status,
                t.id AS table_id, t.branch_id AS table_branch_id,
                t.active AS table_active, t.available AS table_available
         FROM dine_in_sessions s
         JOIN dining_tables t ON t.id = s.table_id
         WHERE s.id = $1
         FOR SHARE OF t, s`,
        [dineInSessionId]
      );
      const r = sesRes.rows[0] ?? null;
      const check = canPlaceDineInOrder({
        table: r
          ? {
              id: r.table_id,
              branchId: r.table_branch_id,
              active: Boolean(r.table_active),
              available: Boolean(r.table_available),
            }
          : null,
        session: r
          ? {
              id: r.session_id,
              branchId: r.session_branch_id,
              tableId: r.session_table_id,
              status: r.session_status,
            }
          : null,
        expectedBranchId: order.branchId,
        expectedTableId: dineInTableId,
      });
      if (!check.ok) {
        await client.query("ROLLBACK");
        const err = new Error(check.error);
        err.code = check.code;
        err.httpStatus = check.status;
        throw err;
      }
    }

    // Validate linked customer when supplied on staff-assisted orders
    if (allowStaffAssisted && normalizedCustomerId) {
      const custRes = await client.query(
        "SELECT id, active FROM customers WHERE id = $1 LIMIT 1",
        [normalizedCustomerId]
      );
      if (custRes.rows.length === 0) {
        await client.query("ROLLBACK");
        const err = new Error("Customer account not found.");
        err.code = "CUSTOMER_NOT_FOUND";
        err.httpStatus = 404;
        throw err;
      }
      if (!custRes.rows[0].active) {
        await client.query("ROLLBACK");
        const err = new Error("Customer account is inactive.");
        err.code = "CUSTOMER_INACTIVE";
        err.httpStatus = 409;
        throw err;
      }
    }

    // Atomic offer/coupon validation & usage reservation inside the order transaction
    const offerRes = await validateAndReserveOfferTx(client, {
      couponCode,
      lines: offerLines || order.lines,
      branchIds: offerBranchIds || [order.branchId],
      customerId: normalizedCustomerId,
      customerPhone: order.customerPhone,
    });
    if (!offerRes.ok) {
      await client.query("ROLLBACK");
      const err = new Error(offerRes.error);
      err.code = offerRes.code;
      err.httpStatus = offerRes.status;
      throw err;
    }
    const offerReservation = offerRes.reservation;
    const discountAmountInr = offerReservation ? offerReservation.discountAmountInr : 0;
    const originalSubtotalInr = Number(order.knownSubtotal ?? 0);
    const payableTotalInr = Math.max(0, originalSubtotalInr - discountAmountInr);

    await client.query(
      `INSERT INTO orders (
        id, branch_id, branch_name, branch_phone, fulfillment,
        payment_method, payment_status,
        customer_name, customer_phone, delivery_address,
        delivery_latitude, delivery_longitude, instructions,
        known_subtotal, has_unlisted_rates, status, customer_message,
        customer_id, dine_in_session_id, idempotency_key, idempotency_fingerprint, access_token_hash,
        offer_id, coupon_code, discount_amount_inr, original_subtotal_inr, payable_total_inr,
        created_at, updated_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29)`,
      [
        order.id,
        order.branchId,
        order.branchName,
        order.branchPhone,
        order.fulfillment,
        order.paymentMethod || (order.fulfillment === "delivery" ? "cod" : "pay_at_counter"),
        "unpaid", // Never trust caller-supplied paymentStatus on order creation
        order.customerName,
        order.customerPhone,
        order.deliveryAddress ?? null,
        order.fulfillment === "delivery" &&
        typeof order.deliveryLatitude === "number" &&
        typeof order.deliveryLongitude === "number"
          ? order.deliveryLatitude
          : null,
        order.fulfillment === "delivery" &&
        typeof order.deliveryLatitude === "number" &&
        typeof order.deliveryLongitude === "number"
          ? order.deliveryLongitude
          : null,
        order.instructions ?? null,
        order.knownSubtotal,
        order.hasUnlistedRates,
        order.status,
        order.customerMessage,
        normalizedCustomerId,
        dineInSessionId,
        idempotencyKey,
        idempotencyFingerprint,
        accessTokenHash,
        offerReservation?.offerId ?? null,
        offerReservation?.couponCode ?? null,
        discountAmountInr,
        originalSubtotalInr,
        payableTotalInr,
        order.createdAt,
        order.updatedAt,
      ]
    );

    if (offerReservation) {
      await recordOfferRedemptionTx(client, {
        reservation: offerReservation,
        orderId: order.id,
        customerId: normalizedCustomerId,
      });
    }

    // Atomically lock and decrement branch-level stock when tracked
    const stockRes = await reserveStockForOrderTx(client, {
      orderId: order.id,
      lines: (order.lines || []).map((l) => ({
        ...l,
        branchId: l.branchId || order.branchId,
      })),
      actor: allowStaffAssisted
        ? { id: staffActor.id, email: staffActor.email }
        : { id: null, email: `customer:${normalizedCustomerId}` },
    });
    if (!stockRes.ok) {
      await client.query("ROLLBACK");
      const err = new Error(stockRes.error);
      err.code = stockRes.code;
      err.httpStatus = stockRes.status;
      throw err;
    }

    const insertedItems = [];
    for (const line of order.lines) {
      const itIns = await client.query(
        `INSERT INTO order_items (
          order_id, product_id, name, quantity, unit_rate, unit, rate_label, line_subtotal,
          variant_id, pack_multiplier, price_source
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
        RETURNING id`,
        [
          order.id,
          line.productId,
          line.name,
          line.quantity,
          line.unitRate,
          line.unit,
          line.rateLabel,
          line.lineSubtotal,
          line.variantId ?? null,
          line.packMultiplier ?? null,
          line.priceSource ?? null,
        ]
      );
      insertedItems.push({
        orderItemId: itIns.rows[0].id,
        branchId: line.branchId || order.branchId,
        quantity: line.quantity,
        lineSubtotal: line.lineSubtotal,
      });
    }

    const branchMetaById = new Map();
    branchMetaById.set(order.branchId, {
      shortName: order.branchName,
      primaryPhone: order.branchPhone,
    });
    if (callerBranchMeta instanceof Map) {
      for (const [k, v] of callerBranchMeta.entries()) {
        branchMetaById.set(k, v);
      }
    }
    const { isMultiBranch } = await createOrderBranchGroupsTx(client, {
      orderId: order.id,
      fulfillment: order.fulfillment,
      insertedItems,
      branchMetaById,
    });

    for (const ev of order.events) {
      await client.query(
        `INSERT INTO order_status_events (
          order_id, status, message, actor_id, actor_role, actor_email, reason, created_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [
          order.id,
          ev.status,
          ev.message,
          allowStaffAssisted ? staffActor.id : null,
          allowStaffAssisted ? staffActor.role : null,
          allowStaffAssisted ? staffActor.email : null,
          allowStaffAssisted ? "staff_assisted_order" : ev.reason ?? null,
          ev.timestamp,
        ]
      );
    }
    // B7.3: Atomic outbox event inside order-submission transaction
    await enqueueOutboxEventTx(client, {
      eventType: "ORDER_SUBMITTED",
      aggregateType: "order",
      aggregateId: order.id,
      branchId: order.branchId,
      customerId: normalizedCustomerId,
      idempotencyKey: `order:${order.id}:submitted`,
      payload: {
        orderId: order.id,
        branchName: order.branchName,
        fulfillment: order.fulfillment,
        status: order.status,
        ...(allowStaffAssisted ? { source: "staff_assisted", staffActorId: staffActor.id } : {}),
      },
    });
    await client.query("COMMIT");
    if (Array.isArray(stockRes?.touched) && stockRes.touched.length > 0) {
      try {
        await Promise.all(
          stockRes.touched.map((t) =>
            publicCache.invalidateBranchOverride(t.branchId, t.productId)
          )
        );
      } catch (cacheErr) {
        console.warn(
          "[inventory] Cache invalidation failed after order stock reservation:",
          cacheErr instanceof Error ? cacheErr.message : cacheErr
        );
      }
    }
    return {
      ...order,
      isMultiBranch,
      ...(offerReservation
        ? {
            offerId: offerReservation.offerId,
            couponCode: offerReservation.couponCode,
            discountAmountInr,
            originalSubtotalInr,
            payableTotalInr,
          }
        : {
            discountAmountInr: 0,
            originalSubtotalInr,
            payableTotalInr,
          }),
    };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

async function hydrateOrderRows(pool, orderRows) {
  if (orderRows.length === 0) return [];
  const ids = orderRows.map((o) => o.id);
  const [itemsRes, eventsRes] = await Promise.all([
    pool.query("SELECT * FROM order_items WHERE order_id = ANY($1) ORDER BY id ASC", [ids]),
    pool.query("SELECT * FROM order_status_events WHERE order_id = ANY($1) ORDER BY id ASC", [ids]),
  ]);

  return orderRows.map((o) => ({
    id: o.id,
    branchId: o.branch_id,
    branchName: o.branch_name,
    branchPhone: o.branch_phone,
    fulfillment: o.fulfillment,
    isMultiBranch: Boolean(o.is_multi_branch),
    ...(o.completed_at
      ? { completedAt: o.completed_at instanceof Date ? o.completed_at.toISOString() : o.completed_at }
      : {}),
    paymentMethod: o.payment_method || (o.fulfillment === "delivery" ? "cod" : "pay_at_counter"),
    paymentStatus: o.payment_status || "unpaid",
    ...(o.paid_at
      ? { paidAt: o.paid_at instanceof Date ? o.paid_at.toISOString() : o.paid_at }
      : {}),
    ...(o.payment_collected_amount_inr !== null && o.payment_collected_amount_inr !== undefined
      ? { paymentCollectedAmountInr: Number(o.payment_collected_amount_inr) }
      : {}),
    customerName: o.customer_name,
    customerPhone: o.customer_phone,
    ...(o.customer_id ? { customerId: o.customer_id } : {}),
    ...(o.dine_in_session_id ? { dineInSessionId: o.dine_in_session_id } : {}),
    ...(o.delivery_address ? { deliveryAddress: o.delivery_address } : {}),
    ...(o.instructions ? { instructions: o.instructions } : {}),
    ...(o.rejection_reason ? { rejectionReason: o.rejection_reason } : {}),
    ...(o.reviewed_by ? { reviewedBy: o.reviewed_by } : {}),
    ...(o.reviewed_at
      ? {
          reviewedAt:
            o.reviewed_at instanceof Date ? o.reviewed_at.toISOString() : o.reviewed_at,
        }
      : {}),
    lines: itemsRes.rows
      .filter((i) => i.order_id === o.id)
      .map((i) => ({
        productId: i.product_id,
        name: i.name,
        quantity: i.quantity,
        unitRate: i.unit_rate,
        unit: i.unit,
        rateLabel: i.rate_label,
        lineSubtotal: i.line_subtotal,
        ...(i.variant_id !== null && i.variant_id !== undefined
          ? { variantId: Number(i.variant_id) }
          : {}),
        ...(i.pack_multiplier !== null && i.pack_multiplier !== undefined
          ? { packMultiplier: Number(i.pack_multiplier) }
          : {}),
        ...(i.price_source ? { priceSource: i.price_source } : {}),
      })),
    knownSubtotal: o.known_subtotal,
    hasUnlistedRates: o.has_unlisted_rates,
    ...(o.offer_id ? { offerId: o.offer_id } : {}),
    ...(o.coupon_code ? { couponCode: o.coupon_code } : {}),
    discountAmountInr: Number(o.discount_amount_inr ?? 0),
    originalSubtotalInr:
      o.original_subtotal_inr !== null && o.original_subtotal_inr !== undefined
        ? Number(o.original_subtotal_inr)
        : Number(o.known_subtotal ?? 0),
    payableTotalInr:
      o.payable_total_inr !== null && o.payable_total_inr !== undefined
        ? Number(o.payable_total_inr)
        : Math.max(0, Number(o.known_subtotal ?? 0) - Number(o.discount_amount_inr ?? 0)),
    status: o.status,
    customerMessage: o.customer_message,
    events: eventsRes.rows
      .filter((e) => e.order_id === o.id)
      .map((e) => ({
        status: e.status,
        ...(e.from_status ? { fromStatus: e.from_status } : {}),
        message: e.message,
        ...(e.reason ? { reason: e.reason } : {}),
        timestamp:
          e.created_at instanceof Date ? e.created_at.toISOString() : e.created_at,
      })),
    createdAt: o.created_at instanceof Date ? o.created_at.toISOString() : o.created_at,
    updatedAt: o.updated_at instanceof Date ? o.updated_at.toISOString() : o.updated_at,
  }));
}

export async function getOrderById(orderId) {
  const pool = getPool();
  const { rows } = await pool.query("SELECT * FROM orders WHERE id = $1", [orderId]);
  const hydrated = await hydrateOrderRows(pool, rows);
  return hydrated[0] ?? null;
}

export async function getOrderByIdempotencyKey(idempotencyKey) {
  const pool = getPool();
  const { rows } = await pool.query(
    "SELECT * FROM orders WHERE idempotency_key = $1 LIMIT 1",
    [idempotencyKey]
  );
  if (rows.length === 0) return null;
  const hydrated = await hydrateOrderRows(pool, rows);
  return {
    order: hydrated[0] ?? null,
    idempotencyFingerprint: rows[0].idempotency_fingerprint ?? null,
  };
}

export async function getOrderAccessHash(orderId) {
  const pool = getPool();
  const { rows } = await pool.query(
    "SELECT access_token_hash FROM orders WHERE id = $1 LIMIT 1",
    [orderId]
  );
  return rows[0]?.access_token_hash ?? null;
}

export async function listOrders(branchId = null) {
  const pool = getPool();
  const { rows } = branchId
    ? await pool.query(
        "SELECT * FROM orders WHERE branch_id = $1 ORDER BY created_at DESC LIMIT 200",
        [branchId]
      )
    : await pool.query("SELECT * FROM orders ORDER BY created_at DESC LIMIT 200");
  return hydrateOrderRows(pool, rows);
}

export async function updateOrderStatus(orderId, nextStatus, customerMessage) {
  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const currentRes = await client.query(
      "SELECT status FROM orders WHERE id = $1 FOR UPDATE",
      [orderId]
    );
    if (currentRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return null;
    }
    const currentStatus = currentRes.rows[0].status;
    const check = evaluateOrderTransition({
      currentStatus,
      nextStatus,
      reason: customerMessage,
    });
    if (!check.allowed) {
      await client.query("ROLLBACK");
      return { error: "INVALID_TRANSITION", from: currentStatus, to: nextStatus, code: check.code };
    }
    const nextMessage = customerMessage || check.customerMessage;
    await client.query(
      `UPDATE orders
       SET status = $2, customer_message = $3, updated_at = NOW()
       WHERE id = $1 AND status = $4`,
      [orderId, nextStatus, nextMessage, currentStatus]
    );
    await client.query(
      `INSERT INTO order_status_events (order_id, status, from_status, message)
       VALUES ($1, $2, $3, $4)`,
      [orderId, nextStatus, currentStatus, nextMessage]
    );
    await client.query("COMMIT");
    return getOrderById(orderId);
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function findUserByEmail(email) {
  const pool = getPool();
  const { rows } = await pool.query(
    "SELECT * FROM users WHERE email = $1 AND active = TRUE LIMIT 1",
    [email]
  );
  return rows[0] ? mapUserRow(rows[0]) : null;
}

export async function createSession({ userId, tokenHash, expiresAt }) {
  const id = `ses_${crypto.randomBytes(6).toString("hex")}`;
  const pool = getPool();
  await pool.query("DELETE FROM sessions WHERE expires_at <= NOW()");
  await pool.query(
    "INSERT INTO sessions (id, user_id, token_hash, expires_at) VALUES ($1, $2, $3, $4)",
    [id, userId, tokenHash, expiresAt]
  );
}

export async function findActiveSessionUser(tokenHash) {
  if (!tokenHash) return null;
  const cached = await authSessionCache.getStaffSession(tokenHash);
  if (cached) return cached;

  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT u.id, u.name, u.email, u.role, u.branch_id, u.active, s.expires_at
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.expires_at > NOW() AND u.active = TRUE
     LIMIT 1`,
    [tokenHash]
  );
  if (!rows[0]) return null;
  const expiresAt =
    rows[0].expires_at instanceof Date
      ? rows[0].expires_at.toISOString()
      : rows[0].expires_at;
  const user = {
    id: rows[0].id,
    name: rows[0].name,
    email: rows[0].email,
    role: rows[0].role,
    branchId: rows[0].branch_id,
    active: Boolean(rows[0].active),
  };
  await authSessionCache.setStaffSession(tokenHash, user.id, user, expiresAt);
  return user;
}

export async function deleteSessionByHash(tokenHash) {
  const pool = getPool();
  await pool.query("DELETE FROM sessions WHERE token_hash = $1", [tokenHash]);
  await authSessionCache.invalidateStaffSession(tokenHash);
}

export async function listStaff() {
  const pool = getPool();
  const { rows } = await pool.query("SELECT * FROM users ORDER BY created_at ASC");
  return rows.map(mapUserRow);
}

export async function createStaffUser(newUser) {
  const pool = getPool();
  const existing = await pool.query("SELECT id FROM users WHERE email = $1", [
    newUser.email,
  ]);
  if (existing.rows.length > 0) return null;
  const { rows } = await pool.query(
    `INSERT INTO users (id, name, email, password_hash, role, branch_id, gender, active)
     VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE)
     RETURNING *`,
    [
      newUser.id,
      newUser.name,
      newUser.email,
      newUser.passwordHash,
      newUser.role,
      newUser.branchId,
      newUser.gender ?? null,
    ]
  );
  return mapUserRow(rows[0]);
}

export async function bootstrapFirstOwner(newUser) {
  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(73910421)");
    const { rows: countRows } = await client.query(
      "SELECT COUNT(*)::int AS count FROM users"
    );
    if (countRows[0].count > 0) {
      await client.query("ROLLBACK");
      return null;
    }
    const { rows } = await client.query(
      `INSERT INTO users (id, name, email, password_hash, role, branch_id, active)
       VALUES ($1, $2, $3, $4, 'owner', NULL, TRUE)
       RETURNING *`,
      [newUser.id, newUser.name, newUser.email, newUser.passwordHash]
    );
    await client.query("COMMIT");
    return mapUserRow(rows[0]);
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function setStaffActive(staffId, active) {
  const pool = getPool();
  const { rows } = await pool.query(
    "UPDATE users SET active = $2 WHERE id = $1 RETURNING *",
    [staffId, active]
  );
  if (rows.length === 0) return null;
  if (!active) {
    await pool.query("DELETE FROM sessions WHERE user_id = $1", [staffId]);
  }
  await authSessionCache.invalidateAllStaffSessions(staffId);
  return mapUserRow(rows[0]);
}

export async function updateUserProfile(userId, name, gender = undefined) {
  const pool = getPool();
  const hasGender = gender !== undefined;
  const { rows } = hasGender
    ? await pool.query(
        "UPDATE users SET name = $2, gender = $3 WHERE id = $1 AND active = TRUE RETURNING *",
        [userId, name, gender]
      )
    : await pool.query(
        "UPDATE users SET name = $2 WHERE id = $1 AND active = TRUE RETURNING *",
        [userId, name]
      );
  if (rows[0]) {
    await authSessionCache.invalidateAllStaffSessions(userId);
  }
  return rows[0] ? mapUserRow(rows[0]) : null;
}

export async function updateUserPassword(userId, passwordHash) {
  const pool = getPool();
  const { rowCount } = await pool.query(
    "UPDATE users SET password_hash = $2 WHERE id = $1 AND active = TRUE",
    [userId, passwordHash]
  );
  if (rowCount > 0) {
    await authSessionCache.invalidateAllStaffSessions(userId);
  }
  return rowCount > 0;
}

export async function deleteOtherUserSessions(userId, keepTokenHash) {
  const pool = getPool();
  await pool.query(
    "DELETE FROM sessions WHERE user_id = $1 AND token_hash <> $2",
    [userId, keepTokenHash]
  );
  await authSessionCache.invalidateAllStaffSessions(userId);
}

export async function listUserSessions(userId, currentTokenHash) {
  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT id, created_at, expires_at, token_hash
     FROM sessions
     WHERE user_id = $1 AND expires_at > NOW()
     ORDER BY created_at DESC`,
    [userId]
  );
  return rows.map((r) => ({
    id: r.id,
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at,
    expiresAt: r.expires_at instanceof Date ? r.expires_at.toISOString() : r.expires_at,
    current: r.token_hash === currentTokenHash,
  }));
}

export async function listUserActivity(userId, email) {
  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT id, actor_email, actor_role, action, target_id, details, created_at
     FROM audit_logs
     WHERE actor_id = $1 OR actor_email = $2
     ORDER BY created_at DESC
     LIMIT 20`,
    [userId, email]
  );
  return rows.map((r) => ({
    id: r.id,
    timestamp: r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at,
    actorEmail: r.actor_email,
    actorRole: r.actor_role,
    action: r.action,
    targetId: r.target_id,
    details: r.details,
  }));
}

export async function updateBrandSettings(patch) {
  const allowedKeys = ["shortName", "headerSubtitle", "email", "fssai", "gstin"];
  const cleanPatch = {};
  for (const key of allowedKeys) {
    if (typeof patch[key] === "string") {
      cleanPatch[key] = patch[key].trim();
    }
  }

  const pool = getPool();
  const { rows } = await pool.query(
    "SELECT data FROM brand_settings WHERE id = 'default' LIMIT 1"
  );
  const currentData = rows[0]?.data ?? {};
  const updatedBrand = { ...(currentData.brand || {}), ...cleanPatch };
  const nextRules = { ...(currentData.fulfillmentRules || {}) };
  if (patch.fulfillmentRules && typeof patch.fulfillmentRules === "object") {
    for (const rk of ["maxDeliveryRadiusKm", "maxPickupRadiusKm", "maxCodRadiusKm"]) {
      const val = Number(patch.fulfillmentRules[rk]);
      if (Number.isFinite(val) && val > 0) {
        nextRules[rk] = val;
      }
    }
  }
  const updatedData = {
    ...currentData,
    brand: updatedBrand,
    fulfillmentRules: nextRules,
  };
  const { rows: upserted } = await pool.query(
    `INSERT INTO brand_settings (id, data, updated_at)
     VALUES ('default', $1::jsonb, NOW())
     ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()
     RETURNING updated_at`,
    [JSON.stringify(updatedData)]
  );
  const updatedAt =
    upserted[0]?.updated_at instanceof Date
      ? upserted[0].updated_at.toISOString()
      : new Date().toISOString();
  await publicCache.invalidateHomepage();
  return { brand: updatedBrand, updatedAt };
}

export async function appendAuditLog({ actor, action, targetId, details }) {
  const id = `aud_${Date.now().toString(36)}_${crypto.randomBytes(3).toString("hex")}`;
  const pool = getPool();
  await pool.query(
    `INSERT INTO audit_logs (id, actor_id, actor_email, actor_role, action, target_id, details)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      id,
      actor?.id ?? null,
      actor?.email ?? "anonymous",
      actor?.role ?? "none",
      action,
      targetId ?? null,
      details ?? null,
    ]
  );
}

export async function listAuditLogs() {
  const pool = getPool();
  const { rows } = await pool.query(
    "SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 200"
  );
  return rows.map((r) => ({
    id: r.id,
    timestamp: r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at,
    actorId: r.actor_id,
    actorEmail: r.actor_email,
    actorRole: r.actor_role,
    action: r.action,
    targetId: r.target_id,
    details: r.details,
  }));
}
