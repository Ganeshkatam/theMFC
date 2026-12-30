import crypto from "node:crypto";
import { getPool } from "./client.mjs";
import { DOMAIN_TTL_SECONDS, publicCache } from "../lib/cache.mjs";
import { resolveEffectiveItem } from "../lib/pricingEngine.mjs";
import { computePriceDelta, sanitizePriceAuditReason } from "../lib/pricingPolicy.mjs";
import { appendBranchInventoryMovementTx } from "./branchInventoryRepository.mjs";

function mapItemOverrideRow(r) {
  return {
    id: Number(r.id),
    branchId: r.branch_id,
    menuItemId: r.menu_item_id,
    overrideRate: r.override_rate !== null ? Number(r.override_rate) : null,
    available: r.available === null ? null : Boolean(r.available),
    visible: Boolean(r.visible),
    stockQty: r.stock_qty !== null && r.stock_qty !== undefined ? Number(r.stock_qty) : null,
    lowStockThreshold:
      r.low_stock_threshold !== null && r.low_stock_threshold !== undefined
        ? Number(r.low_stock_threshold)
        : 5,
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
    stockQty: r.stock_qty !== null && r.stock_qty !== undefined ? Number(r.stock_qty) : null,
    lowStockThreshold:
      r.low_stock_threshold !== null && r.low_stock_threshold !== undefined
        ? Number(r.low_stock_threshold)
        : 5,
    updatedBy: r.updated_by,
    updatedAt: r.updated_at instanceof Date ? r.updated_at.toISOString() : r.updated_at,
  };
}

function mapCatalogueAuditRow(r) {
  const prevRate =
    r.previous_state && r.previous_state.overrideRate !== undefined
      ? r.previous_state.overrideRate
      : r.previous_state && r.previous_state.rate !== undefined
        ? r.previous_state.rate
        : null;
  const nextRate =
    r.new_state && r.new_state.overrideRate !== undefined
      ? r.new_state.overrideRate
      : r.new_state && r.new_state.rate !== undefined
        ? r.new_state.rate
        : null;
  return {
    id: r.id,
    actorId: r.actor_id,
    actorEmail: r.actor_email,
    branchId: r.branch_id ?? null,
    branchName: r.branch_name ?? null,
    entityType: r.entity_type,
    entityId: r.entity_id,
    itemName: r.item_name ?? null,
    variantLabel: r.variant_label ?? null,
    action: r.action,
    previousState: r.previous_state,
    newState: r.new_state,
    previousRate: prevRate !== null && prevRate !== undefined ? Number(prevRate) : null,
    newRate: nextRate !== null && nextRate !== undefined ? Number(nextRate) : null,
    delta: computePriceDelta(prevRate, nextRate),
    reason: r.reason,
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at,
  };
}

export async function appendCataloguePriceAuditTx(
  client,
  {
    actor,
    branchId = null,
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
      branchId ?? null,
      entityType,
      String(entityId),
      action,
      previousState ? JSON.stringify(previousState) : null,
      newState ? JSON.stringify(newState) : null,
      sanitizePriceAuditReason(reason),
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
      `SELECT id, branch_id, menu_item_id, override_rate, available, visible,
              stock_qty, low_stock_threshold, updated_by, updated_at
       FROM branch_menu_item_overrides
       WHERE branch_id = $1`,
      [branchId]
    ),
    pool.query(
      `SELECT id, branch_id, variant_id, override_rate, available,
              stock_qty, low_stock_threshold, updated_by, updated_at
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

export function withBranchCatalogueAliases(effective) {
  return {
    ...effective,
    effectiveAvailable: Boolean(effective.available),
    effectiveRate: effective.rate ?? null,
    effectiveStockQty: effective.stockQty ?? null,
    effectiveLowStockThreshold: effective.lowStockThreshold ?? 5,
    ...(Array.isArray(effective.variants)
      ? {
          variants: effective.variants.map((v) => ({
            ...v,
            effectiveAvailable: Boolean(v.available),
            effectiveStockQty: v.stockQty ?? null,
            effectiveLowStockThreshold: v.lowStockThreshold ?? 5,
          })),
        }
      : {}),
  };
}

export async function listBranchCatalogue(branchId, store, { useCache = false } = {}) {
  const { itemOverridesById, variantOverridesById } = useCache
    ? await loadBranchOverridesCached(branchId)
    : await loadBranchOverrides(branchId);
  const items = (store.menu || []).map((item) => {
    const itemOverride = itemOverridesById.get(item.id) ?? null;
    const effective = resolveEffectiveItem({
      item,
      itemOverride,
      variantOverridesById,
    });
    const aliased = withBranchCatalogueAliases(effective);
    return {
      ...aliased,
      branchOverride: itemOverride,
      ...(Array.isArray(aliased.variants)
        ? {
            variants: aliased.variants.map((v) => ({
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
  stockQty,
  stockDelta,
  lowStockThreshold,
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
      `SELECT id, branch_id, menu_item_id, override_rate, available, visible,
              stock_qty, low_stock_threshold, updated_by, updated_at
       FROM branch_menu_item_overrides
       WHERE branch_id = $1 AND menu_item_id = $2
       FOR UPDATE`,
      [branchId, itemId]
    );
    const cur = curRes.rows[0] ?? null;

    const prevOverrideRate = cur?.override_rate !== null && cur?.override_rate !== undefined ? Number(cur.override_rate) : null;
    const prevAvailable = cur ? (cur.available === null ? null : Boolean(cur.available)) : null;
    const prevVisible = cur ? Boolean(cur.visible) : true;
    const prevStockQty = cur?.stock_qty !== null && cur?.stock_qty !== undefined ? Number(cur.stock_qty) : null;
    const prevLowThreshold = cur?.low_stock_threshold !== null && cur?.low_stock_threshold !== undefined ? Number(cur.low_stock_threshold) : 5;

    const nextOverrideRate = overrideRate !== undefined ? overrideRate : prevOverrideRate;
    const nextAvailable = available !== undefined ? available : prevAvailable;
    const nextVisible = visible !== undefined ? Boolean(visible) : prevVisible;
    const nextLowThreshold =
      lowStockThreshold !== undefined && lowStockThreshold !== null
        ? Number(lowStockThreshold)
        : prevLowThreshold;

    let nextStockQty = prevStockQty;
    let appliedDelta = null;
    let stockMovementType = null;
    if (stockDelta !== undefined && stockDelta !== null) {
      if (prevStockQty === null) {
        await client.query("ROLLBACK");
        return {
          invalidStockDelta: true,
          error: "Set an initial numeric stock quantity before adjusting stock by delta.",
        };
      }
      const computed = prevStockQty + Number(stockDelta);
      if (computed < 0) {
        await client.query("ROLLBACK");
        return {
          invalidStockDelta: true,
          error: `Stock cannot go below 0 (current stock: ${prevStockQty}).`,
        };
      }
      nextStockQty = computed;
      appliedDelta = Number(stockDelta);
      stockMovementType = "manual_adjust";
    } else if (stockQty !== undefined) {
      nextStockQty = stockQty === null ? null : Number(stockQty);
      if (nextStockQty !== prevStockQty) {
        appliedDelta =
          prevStockQty !== null && nextStockQty !== null ? nextStockQty - prevStockQty : null;
        stockMovementType = "manual_set";
      }
    }

    const { rows } = await client.query(
      `INSERT INTO branch_menu_item_overrides (
        branch_id, menu_item_id, override_rate, available, visible,
        stock_qty, low_stock_threshold, updated_by, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
      ON CONFLICT (branch_id, menu_item_id)
      DO UPDATE SET
        override_rate = EXCLUDED.override_rate,
        available = EXCLUDED.available,
        visible = EXCLUDED.visible,
        stock_qty = EXCLUDED.stock_qty,
        low_stock_threshold = EXCLUDED.low_stock_threshold,
        updated_by = EXCLUDED.updated_by,
        updated_at = NOW()
      RETURNING *`,
      [
        branchId,
        itemId,
        nextOverrideRate,
        nextAvailable,
        nextVisible,
        nextStockQty,
        nextLowThreshold,
        actor?.id ?? null,
      ]
    );

    const saved = mapItemOverrideRow(rows[0]);
    const previousState = cur
      ? {
          overrideRate: prevOverrideRate,
          available: prevAvailable,
          visible: prevVisible,
          stockQty: prevStockQty,
          lowStockThreshold: prevLowThreshold,
        }
      : null;
    const newState = {
      overrideRate: saved.overrideRate,
      available: saved.available,
      visible: saved.visible,
      stockQty: saved.stockQty,
      lowStockThreshold: saved.lowStockThreshold,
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

    if (visible !== undefined && prevVisible !== nextVisible) {
      await appendBranchInventoryMovementTx(client, {
        branchId,
        menuItemId: itemId,
        movementType: "assortment_changed",
        previousVisible: prevVisible,
        newVisible: nextVisible,
        actor,
        reason,
      });
    }
    if (available !== undefined && prevAvailable !== nextAvailable) {
      await appendBranchInventoryMovementTx(client, {
        branchId,
        menuItemId: itemId,
        movementType: "availability_changed",
        previousAvailable: prevAvailable,
        newAvailable: nextAvailable,
        actor,
        reason,
      });
    }
    if (stockMovementType) {
      await appendBranchInventoryMovementTx(client, {
        branchId,
        menuItemId: itemId,
        movementType: stockMovementType,
        delta: appliedDelta,
        previousQty: prevStockQty,
        newQty: nextStockQty,
        actor,
        reason,
      });
    }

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
  stockQty,
  stockDelta,
  lowStockThreshold,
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
      `SELECT id, branch_id, variant_id, override_rate, available,
              stock_qty, low_stock_threshold, updated_by, updated_at
       FROM branch_variant_overrides
       WHERE branch_id = $1 AND variant_id = $2
       FOR UPDATE`,
      [branchId, numericVariantId]
    );
    const cur = curRes.rows[0] ?? null;

    const prevOverrideRate = cur?.override_rate !== null && cur?.override_rate !== undefined ? Number(cur.override_rate) : null;
    const prevAvailable = cur ? (cur.available === null ? null : Boolean(cur.available)) : null;
    const prevStockQty = cur?.stock_qty !== null && cur?.stock_qty !== undefined ? Number(cur.stock_qty) : null;
    const prevLowThreshold = cur?.low_stock_threshold !== null && cur?.low_stock_threshold !== undefined ? Number(cur.low_stock_threshold) : 5;

    const nextOverrideRate = overrideRate !== undefined ? overrideRate : prevOverrideRate;
    const nextAvailable = available !== undefined ? available : prevAvailable;
    const nextLowThreshold =
      lowStockThreshold !== undefined && lowStockThreshold !== null
        ? Number(lowStockThreshold)
        : prevLowThreshold;

    let nextStockQty = prevStockQty;
    let appliedDelta = null;
    let stockMovementType = null;
    if (stockDelta !== undefined && stockDelta !== null) {
      if (prevStockQty === null) {
        await client.query("ROLLBACK");
        return {
          invalidStockDelta: true,
          error: "Set an initial numeric stock quantity before adjusting stock by delta.",
        };
      }
      const computed = prevStockQty + Number(stockDelta);
      if (computed < 0) {
        await client.query("ROLLBACK");
        return {
          invalidStockDelta: true,
          error: `Stock cannot go below 0 (current stock: ${prevStockQty}).`,
        };
      }
      nextStockQty = computed;
      appliedDelta = Number(stockDelta);
      stockMovementType = "manual_adjust";
    } else if (stockQty !== undefined) {
      nextStockQty = stockQty === null ? null : Number(stockQty);
      if (nextStockQty !== prevStockQty) {
        appliedDelta =
          prevStockQty !== null && nextStockQty !== null ? nextStockQty - prevStockQty : null;
        stockMovementType = "manual_set";
      }
    }

    const { rows } = await client.query(
      `INSERT INTO branch_variant_overrides (
        branch_id, variant_id, override_rate, available,
        stock_qty, low_stock_threshold, updated_by, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
      ON CONFLICT (branch_id, variant_id)
      DO UPDATE SET
        override_rate = EXCLUDED.override_rate,
        available = EXCLUDED.available,
        stock_qty = EXCLUDED.stock_qty,
        low_stock_threshold = EXCLUDED.low_stock_threshold,
        updated_by = EXCLUDED.updated_by,
        updated_at = NOW()
      RETURNING *`,
      [
        branchId,
        numericVariantId,
        nextOverrideRate,
        nextAvailable,
        nextStockQty,
        nextLowThreshold,
        actor?.id ?? null,
      ]
    );

    const saved = mapVariantOverrideRow(rows[0]);
    const previousState = cur
      ? {
          overrideRate: prevOverrideRate,
          available: prevAvailable,
          stockQty: prevStockQty,
          lowStockThreshold: prevLowThreshold,
        }
      : null;
    const newState = {
      overrideRate: saved.overrideRate,
      available: saved.available,
      stockQty: saved.stockQty,
      lowStockThreshold: saved.lowStockThreshold,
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

    if (available !== undefined && prevAvailable !== nextAvailable) {
      await appendBranchInventoryMovementTx(client, {
        branchId,
        menuItemId,
        variantId: numericVariantId,
        movementType: "availability_changed",
        previousAvailable: prevAvailable,
        newAvailable: nextAvailable,
        actor,
        reason,
      });
    }
    if (stockMovementType) {
      await appendBranchInventoryMovementTx(client, {
        branchId,
        menuItemId,
        variantId: numericVariantId,
        movementType: stockMovementType,
        delta: appliedDelta,
        previousQty: prevStockQty,
        newQty: nextStockQty,
        actor,
        reason,
      });
    }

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

export async function updateGlobalVariantRate({
  actor,
  variantId,
  overrideRate,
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
    const curRes = await client.query(
      `SELECT v.id, v.menu_item_id, v.label, v.override_rate, v.available, m.name AS item_name, m.category_id
       FROM menu_item_variants v
       JOIN menu_items m ON m.id = v.menu_item_id
       WHERE v.id = $1
       FOR UPDATE OF v`,
      [numericVariantId]
    );
    if (curRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return { notFound: "variant" };
    }
    const cur = curRes.rows[0];
    const previousRate = cur.override_rate !== null ? Number(cur.override_rate) : null;

    const { rows } = await client.query(
      `UPDATE menu_item_variants
       SET override_rate = $2
       WHERE id = $1
       RETURNING id, menu_item_id, label, short_label, multiplier, override_rate, available`,
      [numericVariantId, overrideRate]
    );
    const updated = rows[0];
    const nextRate = updated.override_rate !== null ? Number(updated.override_rate) : null;

    let auditId = null;
    if (previousRate !== nextRate) {
      auditId = await appendCataloguePriceAuditTx(client, {
        actor,
        branchId: null,
        entityType: "variant",
        entityId: String(numericVariantId),
        action: "GLOBAL_VARIANT_RATE_UPDATED",
        previousState: { overrideRate: previousRate },
        newState: { overrideRate: nextRate },
        reason,
      });
    }

    await client.query("COMMIT");

    await publicCache.invalidateProduct(cur.menu_item_id, cur.category_id);

    return {
      variant: {
        id: Number(updated.id),
        menuItemId: updated.menu_item_id,
        itemName: cur.item_name,
        label: updated.label,
        shortLabel: updated.short_label,
        multiplier: Number(updated.multiplier),
        available: Boolean(updated.available),
        overrideRate: nextRate,
      },
      auditId,
    };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function applyBulkPricingUpdates({
  actor,
  scope,
  branchId = null,
  updates,
  dryRun = false,
  reason = null,
}) {
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    if (scope === "branch") {
      const branchRes = await client.query(
        "SELECT id, short_name, name FROM branches WHERE id = $1 LIMIT 1",
        [branchId]
      );
      if (branchRes.rows.length === 0) {
        await client.query("ROLLBACK");
        return { ok: false, status: 404, error: "Branch not found." };
      }
    }

    const itemIds = updates.filter((u) => u.entityType === "item").map((u) => u.id);
    const variantIds = updates.filter((u) => u.entityType === "variant").map((u) => Number(u.id));

    const itemRowsById = new Map();
    if (itemIds.length > 0) {
      const res = await client.query(
        `SELECT id, name, category_id, rate, available
         FROM menu_items
         WHERE id = ANY($1::text[])
         ${dryRun ? "" : "FOR UPDATE"}`,
        [itemIds]
      );
      for (const r of res.rows) itemRowsById.set(r.id, r);
    }

    const variantRowsById = new Map();
    if (variantIds.length > 0) {
      const res = await client.query(
        `SELECT v.id, v.menu_item_id, v.label, v.override_rate, v.available, m.name AS item_name, m.category_id
         FROM menu_item_variants v
         JOIN menu_items m ON m.id = v.menu_item_id
         WHERE v.id = ANY($1::bigint[])
         ${dryRun ? "" : "FOR UPDATE OF v"}`,
        [variantIds]
      );
      for (const r of res.rows) variantRowsById.set(Number(r.id), r);
    }

    const itemOverridesById = new Map();
    const variantOverridesById = new Map();
    if (scope === "branch") {
      if (itemIds.length > 0) {
        const res = await client.query(
          `SELECT * FROM branch_menu_item_overrides
           WHERE branch_id = $1 AND menu_item_id = ANY($2::text[])
           ${dryRun ? "" : "FOR UPDATE"}`,
          [branchId, itemIds]
        );
        for (const r of res.rows) itemOverridesById.set(r.menu_item_id, r);
      }
      if (variantIds.length > 0) {
        const res = await client.query(
          `SELECT * FROM branch_variant_overrides
           WHERE branch_id = $1 AND variant_id = ANY($2::bigint[])
           ${dryRun ? "" : "FOR UPDATE"}`,
          [branchId, variantIds]
        );
        for (const r of res.rows) variantOverridesById.set(Number(r.variant_id), r);
      }
    }

    const preview = [];
    let changedCount = 0;
    let unchangedCount = 0;
    let errorCount = 0;
    const toApply = [];

    for (const u of updates) {
      if (u.entityType === "item") {
        const item = itemRowsById.get(u.id);
        if (!item) {
          errorCount += 1;
          preview.push({
            entityType: "item",
            id: u.id,
            name: u.id,
            label: null,
            previousRate: null,
            nextRate: u.rate,
            delta: null,
            changed: false,
            error: "Menu item not found.",
          });
          continue;
        }
        const curOv = scope === "branch" ? itemOverridesById.get(u.id) ?? null : null;
        const previousRate =
          scope === "branch"
            ? curOv && curOv.override_rate !== null
              ? Number(curOv.override_rate)
              : null
            : item.rate !== null
              ? Number(item.rate)
              : null;
        const changed = previousRate !== u.rate;
        if (changed) {
          changedCount += 1;
          toApply.push({ u, item, curOv, previousRate });
        } else {
          unchangedCount += 1;
        }
        preview.push({
          entityType: "item",
          id: item.id,
          name: item.name,
          label: null,
          previousRate,
          nextRate: u.rate,
          delta: computePriceDelta(
            scope === "branch" ? (previousRate ?? (item.rate !== null ? Number(item.rate) : null)) : previousRate,
            u.rate
          ),
          changed,
          error: null,
        });
      } else {
        const vid = Number(u.id);
        const variant = variantRowsById.get(vid);
        if (!variant) {
          errorCount += 1;
          preview.push({
            entityType: "variant",
            id: vid,
            name: `Variant #${vid}`,
            label: null,
            previousRate: null,
            nextRate: u.rate,
            delta: null,
            changed: false,
            error: "Variant not found.",
          });
          continue;
        }
        const curOv = scope === "branch" ? variantOverridesById.get(vid) ?? null : null;
        const previousRate =
          scope === "branch"
            ? curOv && curOv.override_rate !== null
              ? Number(curOv.override_rate)
              : null
            : variant.override_rate !== null
              ? Number(variant.override_rate)
              : null;
        const changed = previousRate !== u.rate;
        if (changed) {
          changedCount += 1;
          toApply.push({ u, variant, curOv, previousRate });
        } else {
          unchangedCount += 1;
        }
        preview.push({
          entityType: "variant",
          id: vid,
          name: variant.item_name,
          label: variant.label,
          previousRate,
          nextRate: u.rate,
          delta: computePriceDelta(previousRate, u.rate),
          changed,
          error: null,
        });
      }
    }

    if (dryRun || errorCount > 0) {
      await client.query("ROLLBACK");
      return {
        ok: errorCount === 0,
        status: errorCount === 0 ? 200 : 400,
        dryRun: true,
        scope,
        branchId,
        preview,
        summary: {
          total: preview.length,
          changed: changedCount,
          unchanged: unchangedCount,
          errors: errorCount,
        },
        ...(errorCount > 0 ? { error: "Some items failed validation. Fix errors before applying." } : {}),
      };
    }

    const touchedProducts = new Map();
    const cleanReason = sanitizePriceAuditReason(reason) || "Bulk price update";

    for (const entry of toApply) {
      if (entry.u.entityType === "item") {
        const { item, curOv, previousRate, u } = entry;
        if (scope === "global") {
          const nextRateSource = u.rate === null ? "unlisted" : "in-store-confirmed";
          await client.query(
            `UPDATE menu_items SET rate = $2, rate_source = $3, updated_at = NOW() WHERE id = $1`,
            [item.id, u.rate, nextRateSource]
          );
          await appendCataloguePriceAuditTx(client, {
            actor,
            branchId: null,
            entityType: "item",
            entityId: item.id,
            action: "BULK_GLOBAL_ITEM_RATE_UPDATED",
            previousState: { rate: previousRate },
            newState: { rate: u.rate },
            reason: cleanReason,
          });
        } else {
          const nextAvailable = curOv ? curOv.available : null;
          const nextVisible = curOv ? Boolean(curOv.visible) : true;
          await client.query(
            `INSERT INTO branch_menu_item_overrides (
              branch_id, menu_item_id, override_rate, available, visible, updated_by, updated_at
            ) VALUES ($1, $2, $3, $4, $5, $6, NOW())
            ON CONFLICT (branch_id, menu_item_id)
            DO UPDATE SET
              override_rate = EXCLUDED.override_rate,
              updated_by = EXCLUDED.updated_by,
              updated_at = NOW()`,
            [branchId, item.id, u.rate, nextAvailable, nextVisible, actor?.id ?? null]
          );
          await appendCataloguePriceAuditTx(client, {
            actor,
            branchId,
            entityType: "item",
            entityId: item.id,
            action: curOv ? "BULK_BRANCH_ITEM_OVERRIDE_UPDATED" : "BULK_BRANCH_ITEM_OVERRIDE_CREATED",
            previousState: curOv
              ? {
                  overrideRate: previousRate,
                  available: curOv.available === null ? null : Boolean(curOv.available),
                  visible: Boolean(curOv.visible),
                }
              : null,
            newState: {
              overrideRate: u.rate,
              available: nextAvailable === null ? null : Boolean(nextAvailable),
              visible: nextVisible,
            },
            reason: cleanReason,
          });
        }
        touchedProducts.set(item.id, item.category_id);
      } else {
        const { variant, curOv, previousRate, u } = entry;
        const vid = Number(u.id);
        if (scope === "global") {
          await client.query(
            `UPDATE menu_item_variants SET override_rate = $2 WHERE id = $1`,
            [vid, u.rate]
          );
          await appendCataloguePriceAuditTx(client, {
            actor,
            branchId: null,
            entityType: "variant",
            entityId: String(vid),
            action: "BULK_GLOBAL_VARIANT_RATE_UPDATED",
            previousState: { overrideRate: previousRate },
            newState: { overrideRate: u.rate },
            reason: cleanReason,
          });
        } else {
          const nextAvailable = curOv ? curOv.available : null;
          await client.query(
            `INSERT INTO branch_variant_overrides (
              branch_id, variant_id, override_rate, available, updated_by, updated_at
            ) VALUES ($1, $2, $3, $4, $5, NOW())
            ON CONFLICT (branch_id, variant_id)
            DO UPDATE SET
              override_rate = EXCLUDED.override_rate,
              updated_by = EXCLUDED.updated_by,
              updated_at = NOW()`,
            [branchId, vid, u.rate, nextAvailable, actor?.id ?? null]
          );
          await appendCataloguePriceAuditTx(client, {
            actor,
            branchId,
            entityType: "variant",
            entityId: String(vid),
            action: curOv ? "BULK_BRANCH_VARIANT_OVERRIDE_UPDATED" : "BULK_BRANCH_VARIANT_OVERRIDE_CREATED",
            previousState: curOv
              ? {
                  overrideRate: previousRate,
                  available: curOv.available === null ? null : Boolean(curOv.available),
                }
              : null,
            newState: {
              overrideRate: u.rate,
              available: nextAvailable === null ? null : Boolean(nextAvailable),
            },
            reason: cleanReason,
          });
        }
        touchedProducts.set(variant.menu_item_id, variant.category_id);
      }
    }

    await client.query("COMMIT");

    // Invalidate affected Redis entries post-commit (non-fatal if Redis hiccups)
    try {
      await Promise.all(
        [...touchedProducts.entries()].map(([productId, categoryId]) =>
          scope === "branch"
            ? publicCache.invalidateBranchOverride(branchId, productId, categoryId)
            : publicCache.invalidateProduct(productId, categoryId)
        )
      );
    } catch (cacheErr) {
      console.error(
        "Bulk pricing cache invalidation failed after commit:",
        cacheErr instanceof Error ? cacheErr.message : cacheErr
      );
    }

    return {
      ok: true,
      status: 200,
      dryRun: false,
      scope,
      branchId,
      appliedCount: toApply.length,
      preview,
      summary: {
        total: preview.length,
        changed: changedCount,
        unchanged: unchangedCount,
        errors: 0,
      },
    };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function listCataloguePriceAuditLogs(branchId, limit = 100) {
  return listUnifiedCataloguePriceAuditLogs({ scope: "branch", branchId, limit });
}

export async function listUnifiedCataloguePriceAuditLogs({
  scope = "all",
  branchId = null,
  entityType = null,
  limit = 100,
} = {}) {
  const safeLimit = Math.max(1, Math.min(200, Number(limit) || 100));
  const pool = getPool();
  const where = [];
  const params = [];

  if (scope === "global") {
    where.push("l.branch_id IS NULL");
  } else if (scope === "branch") {
    if (branchId) {
      params.push(branchId);
      where.push(`l.branch_id = $${params.length}`);
    } else {
      where.push("l.branch_id IS NOT NULL");
    }
  } else if (branchId) {
    params.push(branchId);
    where.push(`l.branch_id = $${params.length}`);
  }

  if (entityType === "item" || entityType === "variant") {
    params.push(entityType);
    where.push(`l.entity_type = $${params.length}`);
  }

  params.push(safeLimit);
  const whereSql = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";

  const { rows } = await pool.query(
    `SELECT l.*,
            b.short_name AS branch_name,
            COALESCE(mi.name, vm.name) AS item_name,
            mv.label AS variant_label
     FROM catalogue_price_audit_logs l
     LEFT JOIN branches b ON b.id = l.branch_id
     LEFT JOIN menu_items mi ON l.entity_type = 'item' AND mi.id = l.entity_id
     LEFT JOIN menu_item_variants mv
       ON mv.id = CASE
            WHEN l.entity_type = 'variant' AND l.entity_id ~ '^[0-9]{1,18}$'
            THEN l.entity_id::bigint
          END
     LEFT JOIN menu_items vm ON vm.id = mv.menu_item_id
     ${whereSql}
     ORDER BY l.created_at DESC
     LIMIT $${params.length}`,
    params
  );
  return rows.map(mapCatalogueAuditRow);
}
