import crypto from "node:crypto";
import { getPool } from "./client.mjs";
import { publicCache } from "../lib/cache.mjs";

function sanitizeReason(reason) {
  if (typeof reason !== "string") return null;
  const trimmed = reason.trim();
  return trimmed ? trimmed.slice(0, 300) : null;
}

export async function appendBranchInventoryMovementTx(
  client,
  {
    branchId,
    menuItemId,
    variantId = null,
    orderId = null,
    movementType,
    delta = null,
    previousQty = null,
    newQty = null,
    previousVisible = null,
    newVisible = null,
    previousAvailable = null,
    newAvailable = null,
    actor = null,
    reason = null,
  }
) {
  const id = `binv_${crypto.randomBytes(8).toString("hex")}`;
  await client.query(
    `INSERT INTO branch_inventory_movements (
      id, branch_id, menu_item_id, variant_id, order_id, movement_type,
      delta, previous_qty, new_qty,
      previous_visible, new_visible,
      previous_available, new_available,
      actor_id, actor_email, reason
    ) VALUES (
      $1,$2,$3,$4,$5,$6,
      $7,$8,$9,
      $10,$11,
      $12,$13,
      $14,$15,$16
    )`,
    [
      id,
      branchId,
      menuItemId,
      variantId !== null && variantId !== undefined ? Number(variantId) : null,
      orderId ?? null,
      movementType,
      delta,
      previousQty,
      newQty,
      previousVisible,
      newVisible,
      previousAvailable,
      newAvailable,
      actor?.id ?? null,
      String(actor?.email || "system"),
      sanitizeReason(reason),
    ]
  );
  return id;
}

/**
 * Atomically lock and decrement branch-level item / variant stock inside the
 * order creation transaction (after the `orders` row is inserted).
 *
 * Uses deterministic key ordering across all lines to avoid deadlocks under
 * concurrent multi-item orders.
 */
export async function reserveStockForOrderTx(client, { orderId, lines = [], actor = null }) {
  const itemBuckets = new Map();
  const variantBuckets = new Map();

  for (const line of lines) {
    const branchId = String(line.branchId || "").trim();
    const productId = String(line.productId || "").trim();
    const qty = Number(line.quantity);
    if (!branchId || !productId || !Number.isInteger(qty) || qty <= 0) continue;

    const itemKey = `${branchId}::${productId}`;
    const existingItem = itemBuckets.get(itemKey);
    if (existingItem) {
      existingItem.qty += qty;
    } else {
      itemBuckets.set(itemKey, {
        branchId,
        productId,
        name: line.name || productId,
        qty,
      });
    }

    if (line.variantId !== null && line.variantId !== undefined) {
      const variantId = Number(line.variantId);
      if (Number.isInteger(variantId) && variantId > 0) {
        const varKey = `${branchId}::${productId}::${variantId}`;
        const existingVar = variantBuckets.get(varKey);
        if (existingVar) {
          existingVar.qty += qty;
        } else {
          variantBuckets.set(varKey, {
            branchId,
            productId,
            variantId,
            name: line.name || productId,
            unit: line.unit || "",
            qty,
          });
        }
      }
    }
  }

  const touched = [];

  // Lock & check items in deterministic sorted order first
  const sortedItems = [...itemBuckets.values()].sort((a, b) =>
    `${a.branchId}::${a.productId}`.localeCompare(`${b.branchId}::${b.productId}`)
  );
  for (const entry of sortedItems) {
    const res = await client.query(
      `SELECT visible, available, stock_qty
       FROM branch_menu_item_overrides
       WHERE branch_id = $1 AND menu_item_id = $2
       FOR UPDATE`,
      [entry.branchId, entry.productId]
    );
    if (res.rows.length === 0) continue;
    const row = res.rows[0];
    if (row.visible === false) {
      return {
        ok: false,
        status: 409,
        code: "ITEM_NOT_SOLD_AT_BRANCH",
        error: `${entry.name} is not sold at this branch.`,
      };
    }
    if (row.available === false) {
      return {
        ok: false,
        status: 409,
        code: "ITEM_UNAVAILABLE",
        error: `${entry.name} is currently unavailable.`,
      };
    }
    if (row.stock_qty !== null && row.stock_qty !== undefined) {
      const prevQty = Number(row.stock_qty);
      if (prevQty < entry.qty) {
        return {
          ok: false,
          status: 409,
          code: "INSUFFICIENT_STOCK",
          error:
            prevQty <= 0
              ? `${entry.name} is out of stock.`
              : `Only ${prevQty} left for ${entry.name}.`,
        };
      }
      const upd = await client.query(
        `UPDATE branch_menu_item_overrides
         SET stock_qty = stock_qty - $3, updated_at = NOW()
         WHERE branch_id = $1 AND menu_item_id = $2 AND stock_qty >= $3
         RETURNING stock_qty`,
        [entry.branchId, entry.productId, entry.qty]
      );
      if (upd.rowCount !== 1) {
        return {
          ok: false,
          status: 409,
          code: "INSUFFICIENT_STOCK",
          error: `${entry.name} ran out of stock. Please update your cart.`,
        };
      }
      const newQty = Number(upd.rows[0].stock_qty);
      await appendBranchInventoryMovementTx(client, {
        branchId: entry.branchId,
        menuItemId: entry.productId,
        orderId,
        movementType: "order_reserved",
        delta: -entry.qty,
        previousQty: prevQty,
        newQty,
        actor,
        reason: `Reserved for order ${orderId}`,
      });
      touched.push({ branchId: entry.branchId, productId: entry.productId });
    }
  }

  // Lock & check variants in deterministic sorted order
  const sortedVars = [...variantBuckets.values()].sort((a, b) =>
    `${a.branchId}::${a.variantId}`.localeCompare(`${b.branchId}::${b.variantId}`)
  );
  for (const entry of sortedVars) {
    const res = await client.query(
      `SELECT available, stock_qty
       FROM branch_variant_overrides
       WHERE branch_id = $1 AND variant_id = $2
       FOR UPDATE`,
      [entry.branchId, entry.variantId]
    );
    if (res.rows.length === 0) continue;
    const row = res.rows[0];
    if (row.available === false) {
      return {
        ok: false,
        status: 409,
        code: "ITEM_UNAVAILABLE",
        error: `${entry.name}${entry.unit ? ` (${entry.unit})` : ""} is currently unavailable.`,
      };
    }
    if (row.stock_qty !== null && row.stock_qty !== undefined) {
      const prevQty = Number(row.stock_qty);
      if (prevQty < entry.qty) {
        return {
          ok: false,
          status: 409,
          code: "INSUFFICIENT_STOCK",
          error:
            prevQty <= 0
              ? `${entry.name}${entry.unit ? ` (${entry.unit})` : ""} is out of stock.`
              : `Only ${prevQty} left for ${entry.name}${entry.unit ? ` (${entry.unit})` : ""}.`,
        };
      }
      const upd = await client.query(
        `UPDATE branch_variant_overrides
         SET stock_qty = stock_qty - $3, updated_at = NOW()
         WHERE branch_id = $1 AND variant_id = $2 AND stock_qty >= $3
         RETURNING stock_qty`,
        [entry.branchId, entry.variantId, entry.qty]
      );
      if (upd.rowCount !== 1) {
        return {
          ok: false,
          status: 409,
          code: "INSUFFICIENT_STOCK",
          error: `${entry.name}${entry.unit ? ` (${entry.unit})` : ""} ran out of stock.`,
        };
      }
      const newQty = Number(upd.rows[0].stock_qty);
      await appendBranchInventoryMovementTx(client, {
        branchId: entry.branchId,
        menuItemId: entry.productId,
        variantId: entry.variantId,
        orderId,
        movementType: "order_reserved",
        delta: -entry.qty,
        previousQty: prevQty,
        newQty,
        actor,
        reason: `Reserved for order ${orderId}`,
      });
      touched.push({ branchId: entry.branchId, productId: entry.productId });
    }
  }

  return { ok: true, touched };
}

/**
 * Idempotently restore any previously reserved stock for a rejected/cancelled
 * order. Skips items that were subsequently switched back to unlimited (`NULL`).
 */
export async function restoreStockForOrderTx(
  client,
  { orderId, actor = null, reason = "Order rejected" }
) {
  const res = await client.query(
    `SELECT branch_id, menu_item_id, variant_id, delta
     FROM branch_inventory_movements
     WHERE order_id = $1 AND movement_type = 'order_reserved'
     ORDER BY branch_id ASC, menu_item_id ASC, COALESCE(variant_id, 0) ASC`,
    [orderId]
  );
  if (res.rows.length === 0) return { restored: 0, touched: [] };

  let restored = 0;
  const touched = [];

  for (const mov of res.rows) {
    const qtyToRestore = Math.abs(Number(mov.delta || 0));
    if (qtyToRestore <= 0) continue;

    // Skip if already restored (double-checked by uq_branch_inv_order_restore index)
    const existsRes = await client.query(
      `SELECT 1 FROM branch_inventory_movements
       WHERE order_id = $1
         AND branch_id = $2
         AND menu_item_id = $3
         AND COALESCE(variant_id, 0) = COALESCE($4::bigint, 0)
         AND movement_type = 'order_restored'
       LIMIT 1`,
      [orderId, mov.branch_id, mov.menu_item_id, mov.variant_id]
    );
    if (existsRes.rows.length > 0) continue;

    let prevQty = null;
    let newQty = null;
    if (mov.variant_id !== null && mov.variant_id !== undefined) {
      const cur = await client.query(
        `SELECT stock_qty FROM branch_variant_overrides
         WHERE branch_id = $1 AND variant_id = $2
         FOR UPDATE`,
        [mov.branch_id, mov.variant_id]
      );
      if (cur.rows.length === 0 || cur.rows[0].stock_qty === null) continue;
      prevQty = Number(cur.rows[0].stock_qty);
      const upd = await client.query(
        `UPDATE branch_variant_overrides
         SET stock_qty = stock_qty + $3, updated_at = NOW()
         WHERE branch_id = $1 AND variant_id = $2
         RETURNING stock_qty`,
        [mov.branch_id, mov.variant_id, qtyToRestore]
      );
      newQty = Number(upd.rows[0].stock_qty);
    } else {
      const cur = await client.query(
        `SELECT stock_qty FROM branch_menu_item_overrides
         WHERE branch_id = $1 AND menu_item_id = $2
         FOR UPDATE`,
        [mov.branch_id, mov.menu_item_id]
      );
      if (cur.rows.length === 0 || cur.rows[0].stock_qty === null) continue;
      prevQty = Number(cur.rows[0].stock_qty);
      const upd = await client.query(
        `UPDATE branch_menu_item_overrides
         SET stock_qty = stock_qty + $3, updated_at = NOW()
         WHERE branch_id = $1 AND menu_item_id = $2
         RETURNING stock_qty`,
        [mov.branch_id, mov.menu_item_id, qtyToRestore]
      );
      newQty = Number(upd.rows[0].stock_qty);
    }

    await appendBranchInventoryMovementTx(client, {
      branchId: mov.branch_id,
      menuItemId: mov.menu_item_id,
      variantId: mov.variant_id,
      orderId,
      movementType: "order_restored",
      delta: qtyToRestore,
      previousQty: prevQty,
      newQty,
      actor,
      reason,
    });
    restored += 1;
    touched.push({ branchId: mov.branch_id, productId: mov.menu_item_id });
  }

  return { restored, touched };
}

/**
 * Bulk-update branch assortment (`visible`) and/or availability (`available`)
 * for up to 200 items in a single atomic transaction.
 */
export async function bulkUpdateBranchInventory({
  actor,
  branchId,
  itemIds = [],
  visible = undefined,
  available = undefined,
  reason = null,
}) {
  const uniqueIds = [...new Set(itemIds.map((id) => String(id || "").trim()).filter(Boolean))];
  if (uniqueIds.length === 0) {
    return { ok: false, status: 400, error: "At least one menu item id is required." };
  }
  if (uniqueIds.length > 200) {
    return { ok: false, status: 400, error: "Cannot update more than 200 items at once." };
  }
  if (visible === undefined && available === undefined) {
    return { ok: false, status: 400, error: "Provide visible and/or available to update." };
  }

  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const branchRes = await client.query("SELECT id FROM branches WHERE id = $1 LIMIT 1", [branchId]);
    if (branchRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return { ok: false, status: 404, error: "Branch not found." };
    }

    const itemsRes = await client.query(
      "SELECT id, category_id FROM menu_items WHERE id = ANY($1::text[])",
      [uniqueIds]
    );
    const validIds = new Set(itemsRes.rows.map((r) => r.id));
    const categoryByItem = new Map(itemsRes.rows.map((r) => [r.id, r.category_id]));
    const missing = uniqueIds.filter((id) => !validIds.has(id));
    if (missing.length > 0) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 404,
        error: `Unknown menu item(s): ${missing.slice(0, 5).join(", ")}`,
      };
    }

    const updated = [];
    for (const itemId of [...uniqueIds].sort()) {
      const curRes = await client.query(
        `SELECT visible, available, stock_qty, override_rate, low_stock_threshold
         FROM branch_menu_item_overrides
         WHERE branch_id = $1 AND menu_item_id = $2
         FOR UPDATE`,
        [branchId, itemId]
      );
      const cur = curRes.rows[0] ?? null;
      const prevVisible = cur ? Boolean(cur.visible) : true;
      const prevAvailable = cur ? cur.available : null;
      const nextVisible = visible !== undefined ? Boolean(visible) : prevVisible;
      const nextAvailable = available !== undefined ? available : prevAvailable;

      const upRes = await client.query(
        `INSERT INTO branch_menu_item_overrides (
          branch_id, menu_item_id, visible, available, updated_by, updated_at
        ) VALUES ($1, $2, $3, $4, $5, NOW())
        ON CONFLICT (branch_id, menu_item_id)
        DO UPDATE SET
          visible = EXCLUDED.visible,
          available = EXCLUDED.available,
          updated_by = EXCLUDED.updated_by,
          updated_at = NOW()
        RETURNING branch_id, menu_item_id, override_rate, available, visible, stock_qty, low_stock_threshold, updated_at`,
        [branchId, itemId, nextVisible, nextAvailable, actor?.id ?? null]
      );
      const row = upRes.rows[0];

      if (visible !== undefined && prevVisible !== nextVisible) {
        await appendBranchInventoryMovementTx(client, {
          branchId,
          menuItemId: itemId,
          movementType: "assortment_changed",
          previousVisible: prevVisible,
          newVisible: nextVisible,
          actor,
          reason: reason || "Bulk branch assortment update",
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
          reason: reason || "Bulk branch availability update",
        });
      }

      updated.push({
        branchId: row.branch_id,
        menuItemId: row.menu_item_id,
        overrideRate: row.override_rate !== null ? Number(row.override_rate) : null,
        available: row.available === null ? null : Boolean(row.available),
        visible: Boolean(row.visible),
        stockQty: row.stock_qty !== null ? Number(row.stock_qty) : null,
        lowStockThreshold: Number(row.low_stock_threshold ?? 5),
        updatedAt: row.updated_at instanceof Date ? row.updated_at.toISOString() : row.updated_at,
      });
    }

    await client.query("COMMIT");

    try {
      await Promise.all(
        updated.map((u) =>
          publicCache.invalidateBranchOverride(
            branchId,
            u.menuItemId,
            categoryByItem.get(u.menuItemId)
          )
        )
      );
    } catch (cacheErr) {
      console.warn(
        "[inventory] Cache invalidation failed after bulk update:",
        cacheErr instanceof Error ? cacheErr.message : cacheErr
      );
    }

    return { ok: true, branchId, updatedCount: updated.length, overrides: updated };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function listBranchInventoryMovements({
  branchId,
  itemId = null,
  limit = 60,
}) {
  const safeLimit = Math.max(1, Math.min(200, Math.floor(Number(limit) || 60)));
  const pool = getPool();
  const params = [branchId];
  let where = "m.branch_id = $1";
  if (itemId) {
    params.push(String(itemId).trim());
    where += ` AND m.menu_item_id = $${params.length}`;
  }
  params.push(safeLimit);

  const { rows } = await pool.query(
    `SELECT m.id, m.branch_id, m.menu_item_id, mi.name AS item_name,
            m.variant_id, v.label AS variant_label,
            m.order_id, m.movement_type, m.delta, m.previous_qty, m.new_qty,
            m.previous_visible, m.new_visible, m.previous_available, m.new_available,
            m.actor_id, m.actor_email, m.reason, m.created_at
     FROM branch_inventory_movements m
     LEFT JOIN menu_items mi ON mi.id = m.menu_item_id
     LEFT JOIN menu_item_variants v ON v.id = m.variant_id
     WHERE ${where}
     ORDER BY m.created_at DESC
     LIMIT $${params.length}`,
    params
  );

  return rows.map((r) => ({
    id: r.id,
    branchId: r.branch_id,
    menuItemId: r.menu_item_id,
    itemName: r.item_name ?? r.menu_item_id,
    variantId: r.variant_id !== null ? Number(r.variant_id) : null,
    variantLabel: r.variant_label ?? null,
    orderId: r.order_id ?? null,
    movementType: r.movement_type,
    delta: r.delta !== null ? Number(r.delta) : null,
    previousQty: r.previous_qty !== null ? Number(r.previous_qty) : null,
    newQty: r.new_qty !== null ? Number(r.new_qty) : null,
    previousVisible: r.previous_visible === null ? null : Boolean(r.previous_visible),
    newVisible: r.new_visible === null ? null : Boolean(r.new_visible),
    previousAvailable: r.previous_available === null ? null : Boolean(r.previous_available),
    newAvailable: r.new_available === null ? null : Boolean(r.new_available),
    actorId: r.actor_id ?? null,
    actorEmail: r.actor_email,
    reason: r.reason ?? null,
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at,
  }));
}
