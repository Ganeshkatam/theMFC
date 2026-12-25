import crypto from "node:crypto";
import { getPool } from "./client.mjs";
import { DOMAIN_TTL_SECONDS, publicCache } from "../lib/cache.mjs";
import { resolveEffectiveItem } from "../lib/pricingEngine.mjs";

function mapItemOverrideRow(r) {
  return {
    id: Number(r.id),
    branchId: r.branch_id,
    menuItemId: r.menu_item_id,
    overrideRate: r.override_rate !== null ? Number(r.override_rate) : null,
    available: r.available === null ? null : Boolean(r.available),
    visible: Boolean(r.visible),
    updatedBy: r.updated_by,
    updatedAt: r.updated_at instanceof Date ? r.updated_at.toISOString() : r.updated_at,
  };
}

function mapVariantOverrideRow(r) {
  return {
    id: Number(r.id),
    branchId: r.branch_id,
    variantId: Number(r.variant_id),
    overrideRate: r.override_rate !== null ? Number(r.override_rate) : null,
    available: r.available === null ? null : Boolean(r.available),
    updatedBy: r.updated_by,
    updatedAt: r.updated_at instanceof Date ? r.updated_at.toISOString() : r.updated_at,
  };
}

function mapCatalogueAuditRow(r) {
  return {
    id: r.id,
    actorId: r.actor_id,
    actorEmail: r.actor_email,
    branchId: r.branch_id,
    entityType: r.entity_type,
    entityId: r.entity_id,
    action: r.action,
    previousState: r.previous_state,
    newState: r.new_state,
    reason: r.reason,
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at,
  };
}

async function appendCataloguePriceAuditTx(
  client,
  {
    actor,
    branchId,
    entityType,
    entityId,
    action,
    previousState = null,
    newState = null,
    reason = null,
  }
) {
  const id = `cpau_${crypto.randomBytes(8).toString("hex")}`;
  await client.query(
    `INSERT INTO catalogue_price_audit_logs (
      id, actor_id, actor_email, branch_id, entity_type, entity_id,
      action, previous_state, new_state, reason
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9::jsonb, $10)`,
    [
      id,
      actor?.id ?? null,
      String(actor?.email || "system"),
      branchId,
      entityType,
      String(entityId),
      action,
      previousState ? JSON.stringify(previousState) : null,
      newState ? JSON.stringify(newState) : null,
      reason ? String(reason).trim().slice(0, 500) : null,
    ]
  );
  return id;
}

/**
 * Always queries PostgreSQL fresh — never cached for checkout or quotes.
 */
export async function loadBranchOverrides(branchId) {
  const pool = getPool();
  const [itemRes, varRes] = await Promise.all([
    pool.query(
      `SELECT id, branch_id, menu_item_id, override_rate, available, visible, updated_by, updated_at
       FROM branch_menu_item_overrides
       WHERE branch_id = $1`,
      [branchId]
    ),
    pool.query(
      `SELECT id, branch_id, variant_id, override_rate, available, updated_by, updated_at
       FROM branch_variant_overrides
       WHERE branch_id = $1`,
      [branchId]
    ),
  ]);

  const itemOverridesById = new Map();
  for (const row of itemRes.rows) {
    const mapped = mapItemOverrideRow(row);
    itemOverridesById.set(mapped.menuItemId, mapped);
  }

  const variantOverridesById = new Map();
  for (const row of varRes.rows) {
    const mapped = mapVariantOverrideRow(row);
    variantOverridesById.set(String(mapped.variantId), mapped);
  }

  return { itemOverridesById, variantOverridesById };
}

/**
 * Read-only Redis-backed branch override loader strictly for public storefront
 * browsing (/store, /menu, /menu/items). Checkout and quotes MUST keep calling
 * `loadBranchOverrides(branchId)` directly against PostgreSQL.
 */
export async function loadBranchOverridesCached(branchId) {
  const payload = await publicCache.getOrSet(
    "branchOverrides",
    branchId,
    async () => {
      const fresh = await loadBranchOverrides(branchId);
      return {
        items: [...fresh.itemOverridesById.entries()],
        variants: [...fresh.variantOverridesById.entries()],
      };
    },
    { ttlSeconds: DOMAIN_TTL_SECONDS.branchOverrides }
  );
  return {
    itemOverridesById: new Map(Array.isArray(payload?.items) ? payload.items : []),
    variantOverridesById: new Map(Array.isArray(payload?.variants) ? payload.variants : []),
  };
}

export async function listBranchCatalogue(branchId, store) {
  const { itemOverridesById, variantOverridesById } = await loadBranchOverrides(branchId);
  const items = (store.menu || []).map((item) => {
    const itemOverride = itemOverridesById.get(item.id) ?? null;
    const effective = resolveEffectiveItem({
      item,
      itemOverride,
      variantOverridesById,
    });
    return {
      ...effective,
      branchOverride: itemOverride,
      ...(Array.isArray(effective.variants)
        ? {
            variants: effective.variants.map((v) => ({
              ...v,
              branchOverride:
                v.id !== undefined ? variantOverridesById.get(String(v.id)) ?? null : null,
            })),
          }
        : {}),
    };
  });
  return items;
}

export async function upsertBranchItemOverride({
  actor,
  branchId,
  itemId,
  overrideRate,
  available,
  visible,
  reason = null,
}) {
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const [branchRes, itemRes] = await Promise.all([
      client.query("SELECT id FROM branches WHERE id = $1 LIMIT 1", [branchId]),
      client.query(
        "SELECT id, category_id, rate, available FROM menu_items WHERE id = $1 LIMIT 1",
        [itemId]
      ),
    ]);
    if (branchRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return { notFound: "branch" };
    }
    if (itemRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return { notFound: "item" };
    }
    const categoryId = itemRes.rows[0].category_id;

    // Lock existing row for concurrent-update serialization
    const curRes = await client.query(
      `SELECT id, branch_id, menu_item_id, override_rate, available, visible, updated_by, updated_at
       FROM branch_menu_item_overrides
       WHERE branch_id = $1 AND menu_item_id = $2
       FOR UPDATE`,
      [branchId, itemId]
    );
    const cur = curRes.rows[0] ?? null;

    const nextOverrideRate =
      overrideRate !== undefined
        ? overrideRate
        : cur
          ? cur.override_rate !== null
            ? Number(cur.override_rate)
            : null
          : null;
    const nextAvailable =
      available !== undefined
        ? available
        : cur
          ? cur.available === null
            ? null
            : Boolean(cur.available)
          : null;
    const nextVisible =
      visible !== undefined ? Boolean(visible) : cur ? Boolean(cur.visible) : true;

    const { rows } = await client.query(
      `INSERT INTO branch_menu_item_overrides (
        branch_id, menu_item_id, override_rate, available, visible, updated_by, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, NOW())
      ON CONFLICT (branch_id, menu_item_id)
      DO UPDATE SET
        override_rate = EXCLUDED.override_rate,
        available = EXCLUDED.available,
        visible = EXCLUDED.visible,
        updated_by = EXCLUDED.updated_by,
        updated_at = NOW()
      RETURNING *`,
      [branchId, itemId, nextOverrideRate, nextAvailable, nextVisible, actor?.id ?? null]
    );

    const saved = mapItemOverrideRow(rows[0]);
    const previousState = cur
      ? {
          overrideRate: cur.override_rate !== null ? Number(cur.override_rate) : null,
          available: cur.available === null ? null : Boolean(cur.available),
          visible: Boolean(cur.visible),
        }
      : null;
    const newState = {
      overrideRate: saved.overrideRate,
      available: saved.available,
      visible: saved.visible,
    };

    const auditId = await appendCataloguePriceAuditTx(client, {
      actor,
      branchId,
      entityType: "item",
      entityId: itemId,
      action: cur ? "BRANCH_ITEM_OVERRIDE_UPDATED" : "BRANCH_ITEM_OVERRIDE_CREATED",
      previousState,
      newState,
      reason,
    });

    await client.query("COMMIT");

    await publicCache.invalidateBranchOverride(branchId, itemId, categoryId);

    return { override: saved, auditId };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function upsertBranchVariantOverride({
  actor,
  branchId,
  variantId,
  overrideRate,
  available,
  reason = null,
}) {
  const numericVariantId = Number(variantId);
  if (!Number.isInteger(numericVariantId) || numericVariantId <= 0) {
    return { invalidVariantId: true };
  }

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const [branchRes, variantRes] = await Promise.all([
      client.query("SELECT id FROM branches WHERE id = $1 LIMIT 1", [branchId]),
      client.query(
        `SELECT v.id, v.menu_item_id, v.label, v.override_rate, v.available, m.category_id
         FROM menu_item_variants v
         JOIN menu_items m ON m.id = v.menu_item_id
         WHERE v.id = $1
         LIMIT 1`,
        [numericVariantId]
      ),
    ]);
    if (branchRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return { notFound: "branch" };
    }
    if (variantRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return { notFound: "variant" };
    }
    const { menu_item_id: menuItemId, category_id: categoryId } = variantRes.rows[0];

    // Lock existing row for concurrent-update serialization
    const curRes = await client.query(
      `SELECT id, branch_id, variant_id, override_rate, available, updated_by, updated_at
       FROM branch_variant_overrides
       WHERE branch_id = $1 AND variant_id = $2
       FOR UPDATE`,
      [branchId, numericVariantId]
    );
    const cur = curRes.rows[0] ?? null;

    const nextOverrideRate =
      overrideRate !== undefined
        ? overrideRate
        : cur
          ? cur.override_rate !== null
            ? Number(cur.override_rate)
            : null
          : null;
    const nextAvailable =
      available !== undefined
        ? available
        : cur
          ? cur.available === null
            ? null
            : Boolean(cur.available)
          : null;

    const { rows } = await client.query(
      `INSERT INTO branch_variant_overrides (
        branch_id, variant_id, override_rate, available, updated_by, updated_at
      ) VALUES ($1, $2, $3, $4, $5, NOW())
      ON CONFLICT (branch_id, variant_id)
      DO UPDATE SET
        override_rate = EXCLUDED.override_rate,
        available = EXCLUDED.available,
        updated_by = EXCLUDED.updated_by,
        updated_at = NOW()
      RETURNING *`,
      [branchId, numericVariantId, nextOverrideRate, nextAvailable, actor?.id ?? null]
    );

    const saved = mapVariantOverrideRow(rows[0]);
    const previousState = cur
      ? {
          overrideRate: cur.override_rate !== null ? Number(cur.override_rate) : null,
          available: cur.available === null ? null : Boolean(cur.available),
        }
      : null;
    const newState = {
      overrideRate: saved.overrideRate,
      available: saved.available,
    };

    const auditId = await appendCataloguePriceAuditTx(client, {
      actor,
      branchId,
      entityType: "variant",
      entityId: String(numericVariantId),
      action: cur ? "BRANCH_VARIANT_OVERRIDE_UPDATED" : "BRANCH_VARIANT_OVERRIDE_CREATED",
      previousState,
      newState,
      reason,
    });

    await client.query("COMMIT");

    await publicCache.invalidateBranchOverride(branchId, menuItemId, categoryId);

    return { override: saved, menuItemId, auditId };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function listCataloguePriceAuditLogs(branchId, limit = 100) {
  const safeLimit = Math.max(1, Math.min(200, Number(limit) || 100));
  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT * FROM catalogue_price_audit_logs
     WHERE branch_id = $1
     ORDER BY created_at DESC
     LIMIT $2`,
    [branchId, safeLimit]
  );
  return rows.map(mapCatalogueAuditRow);
}
