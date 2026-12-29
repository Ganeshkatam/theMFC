import crypto from "node:crypto";
import { getPool } from "./client.mjs";
import { customerCartCache } from "../lib/cartCache.mjs";
import {
  buildEmptyCartResponse,
  hydrateCanonicalCart,
  MAX_CART_LINE_QTY,
} from "../lib/cartPolicy.mjs";
import { isV1RestaurantCategory } from "../lib/v1RestaurantScope.mjs";

function makeCartError(status, code, message, extra = {}) {
  const err = new Error(message);
  err.status = status;
  err.code = code;
  Object.assign(err, extra);
  return err;
}

async function lockActiveCartTx(client, customerId, { createIfMissing = false } = {}) {
  let res = await client.query(
    `SELECT id, customer_id, status, version, created_at, updated_at
     FROM carts
     WHERE customer_id = $1 AND status = 'active'
     FOR UPDATE`,
    [customerId]
  );

  if (res.rows.length > 0) return { cart: res.rows[0], created: false };
  if (!createIfMissing) return { cart: null, created: false };

  const newId = `crt_${crypto.randomBytes(8).toString("hex")}`;
  // Safe under concurrent creation thanks to partial unique index idx_carts_single_active_per_customer
  const inserted = await client.query(
    `INSERT INTO carts (id, customer_id, status, version)
     VALUES ($1, $2, 'active', 1)
     ON CONFLICT (customer_id) WHERE status = 'active' DO NOTHING
     RETURNING id, customer_id, status, version, created_at, updated_at`,
    [newId, customerId]
  );
  if (inserted.rows.length > 0) {
    return { cart: inserted.rows[0], created: true };
  }

  res = await client.query(
    `SELECT id, customer_id, status, version, created_at, updated_at
     FROM carts
     WHERE customer_id = $1 AND status = 'active'
     FOR UPDATE`,
    [customerId]
  );
  return { cart: res.rows[0] ?? null, created: false };
}

async function loadCartRowsTx(client, cartId) {
  const { rows } = await client.query(
    `SELECT id, cart_id, menu_item_id, variant_id, pack_multiplier, quantity, created_at, updated_at
     FROM cart_items
     WHERE cart_id = $1
     ORDER BY created_at ASC, id ASC`,
    [cartId]
  );
  return rows;
}

function assertExpectedVersion(cart, expectedVersion) {
  if (expectedVersion === null || expectedVersion === undefined) return;
  const currentVersion = cart ? Number(cart.version) : 0;
  if (currentVersion !== expectedVersion) {
    throw makeCartError(
      409,
      "CART_VERSION_CONFLICT",
      "Your cart was updated elsewhere. Please refresh and try again.",
      { currentVersion }
    );
  }
}

export async function getCustomerCart({
  customerId,
  unifiedMenuById = new Map(),
  cartCache = customerCartCache,
  poolOverride = null,
}) {
  if (!customerId) {
    throw makeCartError(401, "CUSTOMER_AUTH_REQUIRED", "Authentication required.");
  }
  const cached = cartCache ? await cartCache.getSnapshot(customerId) : null;
  if (cached) {
    if (!cached.cart) return buildEmptyCartResponse();
    return hydrateCanonicalCart({
      cart: cached.cart,
      rows: cached.rows,
      unifiedMenuById,
    });
  }

  const pool = poolOverride || getPool();
  const cartRes = await pool.query(
    `SELECT id, customer_id, status, version, created_at, updated_at
     FROM carts
     WHERE customer_id = $1 AND status = 'active'
     LIMIT 1`,
    [customerId]
  );
  const cart = cartRes.rows[0] ?? null;
  if (!cart) {
    if (cartCache) {
      await cartCache.setSnapshot(customerId, { cart: null, rows: [] });
    }
    return buildEmptyCartResponse();
  }
  const rows = await loadCartRowsTx(pool, cart.id);
  if (cartCache) {
    await cartCache.setSnapshot(customerId, { cart, rows });
  }
  return hydrateCanonicalCart({ cart, rows, unifiedMenuById });
}

export async function addCustomerCartItem({
  customerId,
  productId,
  variantId = null,
  packMultiplier = 1,
  quantity = 1,
  expectedVersion = null,
  unifiedMenuById = new Map(),
  resolveMaxStockQty = null,
  cartCache = customerCartCache,
}) {
  if (!customerId) {
    throw makeCartError(401, "CUSTOMER_AUTH_REQUIRED", "Authentication required.");
  }

  const product = unifiedMenuById.get(productId);
  if (!product || !isV1RestaurantCategory(product.category)) {
    throw makeCartError(
      409,
      "PRODUCT_UNAVAILABLE",
      "This item is currently unavailable."
    );
  }
  if (product.available === false) {
    throw makeCartError(
      409,
      "PRODUCT_UNAVAILABLE",
      `${product.name} is currently sold out.`
    );
  }

  let effectiveMultiplier = packMultiplier;
  if (variantId !== null) {
    const matchedVariant = Array.isArray(product.variants)
      ? product.variants.find((v) => Number(v.id) === Number(variantId))
      : null;
    if (!matchedVariant || matchedVariant.available === false) {
      throw makeCartError(
        409,
        "PRODUCT_UNAVAILABLE",
        "The selected option is currently unavailable."
      );
    }
    effectiveMultiplier = Number(matchedVariant.multiplier || packMultiplier || 1);
  }

  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { cart, created } = await lockActiveCartTx(client, customerId, { createIfMissing: true });
    assertExpectedVersion(created ? null : cart, expectedVersion);

    const existingRes = await client.query(
      `SELECT id, quantity
       FROM cart_items
       WHERE cart_id = $1
         AND menu_item_id = $2
         AND COALESCE(variant_id, -1) = COALESCE($3::bigint, -1)
         AND pack_multiplier = $4
       FOR UPDATE`,
      [cart.id, productId, variantId, effectiveMultiplier]
    );

    const maxStock =
      typeof resolveMaxStockQty === "function"
        ? await resolveMaxStockQty({ productId, variantId })
        : null;

    if (existingRes.rows.length > 0) {
      const nextQty = Math.min(
        MAX_CART_LINE_QTY,
        Number(existingRes.rows[0].quantity) + quantity
      );
      if (maxStock !== null && nextQty > maxStock) {
        throw makeCartError(
          409,
          "INSUFFICIENT_STOCK",
          maxStock <= 0
            ? `${product.name} is currently out of stock.`
            : `Only ${maxStock} left for ${product.name}.`
        );
      }
      await client.query(
        `UPDATE cart_items
         SET quantity = $2, updated_at = NOW()
         WHERE id = $1`,
        [existingRes.rows[0].id, nextQty]
      );
    } else {
      if (maxStock !== null && quantity > maxStock) {
        throw makeCartError(
          409,
          "INSUFFICIENT_STOCK",
          maxStock <= 0
            ? `${product.name} is currently out of stock.`
            : `Only ${maxStock} left for ${product.name}.`
        );
      }
      const lineId = `cri_${crypto.randomBytes(8).toString("hex")}`;
      await client.query(
        `INSERT INTO cart_items (id, cart_id, menu_item_id, variant_id, pack_multiplier, quantity)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [lineId, cart.id, productId, variantId, effectiveMultiplier, quantity]
      );
    }

    const updatedCartRes = await client.query(
      `UPDATE carts
       SET version = version + 1, updated_at = NOW()
       WHERE id = $1
       RETURNING id, customer_id, status, version, created_at, updated_at`,
      [cart.id]
    );
    const rows = await loadCartRowsTx(client, cart.id);
    await client.query("COMMIT");
    const updatedCart = updatedCartRes.rows[0];
    if (cartCache) {
      await cartCache.setSnapshot(customerId, { cart: updatedCart, rows });
    }
    return hydrateCanonicalCart({
      cart: updatedCart,
      rows,
      unifiedMenuById,
    });
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function updateCustomerCartItem({
  customerId,
  itemId,
  quantity,
  expectedVersion = null,
  unifiedMenuById = new Map(),
  resolveMaxStockQty = null,
  cartCache = customerCartCache,
}) {
  if (!customerId) {
    throw makeCartError(401, "CUSTOMER_AUTH_REQUIRED", "Authentication required.");
  }
  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { cart } = await lockActiveCartTx(client, customerId, { createIfMissing: false });
    if (!cart) {
      throw makeCartError(404, "CART_ITEM_NOT_FOUND", "Cart item not found.");
    }
    assertExpectedVersion(cart, expectedVersion);

    const existingRes = await client.query(
      `SELECT id, menu_item_id, variant_id
       FROM cart_items
       WHERE id = $1 AND cart_id = $2
       FOR UPDATE`,
      [itemId, cart.id]
    );
    if (existingRes.rows.length === 0) {
      throw makeCartError(404, "CART_ITEM_NOT_FOUND", "Cart item not found.");
    }

    if (quantity === 0) {
      await client.query(`DELETE FROM cart_items WHERE id = $1 AND cart_id = $2`, [
        itemId,
        cart.id,
      ]);
    } else {
      const maxStock =
        typeof resolveMaxStockQty === "function"
          ? await resolveMaxStockQty({
              productId: existingRes.rows[0].menu_item_id,
              variantId:
                existingRes.rows[0].variant_id !== null
                  ? Number(existingRes.rows[0].variant_id)
                  : null,
            })
          : null;
      if (maxStock !== null && quantity > maxStock) {
        const prodName =
          unifiedMenuById.get(existingRes.rows[0].menu_item_id)?.name || "this item";
        throw makeCartError(
          409,
          "INSUFFICIENT_STOCK",
          maxStock <= 0
            ? `${prodName} is currently out of stock.`
            : `Only ${maxStock} left for ${prodName}.`
        );
      }
      await client.query(
        `UPDATE cart_items SET quantity = $3, updated_at = NOW() WHERE id = $1 AND cart_id = $2`,
        [itemId, cart.id, quantity]
      );
    }

    const updatedCartRes = await client.query(
      `UPDATE carts
       SET version = version + 1, updated_at = NOW()
       WHERE id = $1
       RETURNING id, customer_id, status, version, created_at, updated_at`,
      [cart.id]
    );
    const rows = await loadCartRowsTx(client, cart.id);
    await client.query("COMMIT");
    const updatedCart = updatedCartRes.rows[0];
    if (cartCache) {
      await cartCache.setSnapshot(customerId, { cart: updatedCart, rows });
    }
    return hydrateCanonicalCart({
      cart: updatedCart,
      rows,
      unifiedMenuById,
    });
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function removeCustomerCartItem({
  customerId,
  itemId,
  expectedVersion = null,
  unifiedMenuById = new Map(),
  cartCache = customerCartCache,
}) {
  return updateCustomerCartItem({
    customerId,
    itemId,
    quantity: 0,
    expectedVersion,
    unifiedMenuById,
    cartCache,
  });
}

export async function clearCustomerCart({
  customerId,
  expectedVersion = null,
  cartCache = customerCartCache,
}) {
  if (!customerId) {
    throw makeCartError(401, "CUSTOMER_AUTH_REQUIRED", "Authentication required.");
  }
  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { cart } = await lockActiveCartTx(client, customerId, { createIfMissing: false });
    if (!cart) {
      assertExpectedVersion(null, expectedVersion);
      await client.query("COMMIT");
      if (cartCache) {
        await cartCache.setSnapshot(customerId, { cart: null, rows: [] });
      }
      return buildEmptyCartResponse();
    }
    assertExpectedVersion(cart, expectedVersion);

    await client.query(`DELETE FROM cart_items WHERE cart_id = $1`, [cart.id]);
    const updatedCartRes = await client.query(
      `UPDATE carts
       SET version = version + 1, updated_at = NOW()
       WHERE id = $1
       RETURNING id, customer_id, status, version, created_at, updated_at`,
      [cart.id]
    );
    await client.query("COMMIT");
    const updatedCart = updatedCartRes.rows[0];
    if (cartCache) {
      await cartCache.setSnapshot(customerId, { cart: updatedCart, rows: [] });
    }
    return hydrateCanonicalCart({
      cart: updatedCart,
      rows: [],
      unifiedMenuById: new Map(),
    });
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}
