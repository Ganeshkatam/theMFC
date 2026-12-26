import { getPool } from "./client.mjs";

const CATEGORY_ID_RE = /^[a-z0-9][a-z0-9-]{1,48}$/;
const VALID_FLOORS = new Set(["ground", "first"]);

export function slugifyCategoryId(raw) {
  return String(raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-+|-+$)/g, "")
    .slice(0, 48);
}

export function isValidCategoryId(id) {
  return CATEGORY_ID_RE.test(String(id ?? "").trim());
}

export function isSafeCategoryImageUrl(rawUrl) {
  const value = String(rawUrl ?? "").trim();
  if (!value) return true;
  if (value.startsWith("/images/") && !value.includes("..") && !/[\s\r\n\0\\]/.test(value)) {
    return true;
  }
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" && !/[\s\r\n\0\\]/.test(value);
  } catch {
    return false;
  }
}

function mapAdminCategoryRow(r) {
  return {
    id: r.id,
    label: r.label,
    floor: r.floor === "ground" ? "ground" : "first",
    subtitle: r.subtitle || "",
    sortOrder: Number(r.sort_order ?? 0),
    imageUrl: r.image_url || "",
    isSpotlight: Boolean(r.is_spotlight),
    itemCount: Number(r.item_count ?? 0),
  };
}

async function bumpStoreVersion(client) {
  const { rows } = await client.query(
    `UPDATE brand_settings
     SET updated_at = NOW()
     WHERE id = 'default'
     RETURNING to_char(updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS updated_at`
  );
  return rows[0]?.updated_at || new Date().toISOString();
}

export async function listAdminCategories() {
  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT c.id, c.label, c.floor, c.subtitle, c.sort_order, c.image_url, c.is_spotlight,
            COUNT(m.id)::int AS item_count
     FROM categories c
     LEFT JOIN menu_items m ON m.category_id = c.id
     GROUP BY c.id, c.label, c.floor, c.subtitle, c.sort_order, c.image_url, c.is_spotlight
     ORDER BY c.sort_order ASC, c.id ASC`
  );
  return rows.map(mapAdminCategoryRow);
}

export async function createCategory(input) {
  const label = String(input?.label ?? "").trim();
  if (label.length < 2 || label.length > 60) {
    return { ok: false, status: 400, error: "Category name must be between 2 and 60 characters." };
  }

  const id = input?.id ? slugifyCategoryId(input.id) : slugifyCategoryId(label);
  if (!isValidCategoryId(id)) {
    return {
      ok: false,
      status: 400,
      error: "Category slug must be lowercase letters, numbers, or hyphens (2-49 characters).",
    };
  }

  const floor = String(input?.floor ?? "first").trim().toLowerCase();
  if (!VALID_FLOORS.has(floor)) {
    return { ok: false, status: 400, error: "Floor must be 'ground' or 'first'." };
  }

  const subtitle = String(input?.subtitle ?? "").trim().slice(0, 140);
  const imageUrl = String(input?.imageUrl ?? "").trim();
  if (!isSafeCategoryImageUrl(imageUrl)) {
    return { ok: false, status: 400, error: "Image URL must be an HTTPS URL or /images/ path." };
  }
  const isSpotlight = Boolean(input?.isSpotlight);

  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const dup = await client.query("SELECT id FROM categories WHERE id = $1", [id]);
    if (dup.rows.length > 0) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 409,
        code: "CATEGORY_EXISTS",
        error: `A category with slug '${id}' already exists.`,
      };
    }

    const orderRes = await client.query(
      "SELECT COALESCE(MAX(sort_order), -1)::int + 1 AS next_order FROM categories"
    );
    const sortOrder = Number(orderRes.rows[0]?.next_order ?? 0);

    const { rows } = await client.query(
      `INSERT INTO categories (id, label, floor, subtitle, sort_order, image_url, is_spotlight)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, label, floor, subtitle, sort_order, image_url, is_spotlight, 0::int AS item_count`,
      [id, label, floor, subtitle, sortOrder, imageUrl || null, isSpotlight]
    );
    const updatedAt = await bumpStoreVersion(client);
    await client.query("COMMIT");
    return { ok: true, category: mapAdminCategoryRow(rows[0]), updatedAt };
  } catch (err) {
    await client.query("ROLLBACK");
    if (err?.code === "23505") {
      return {
        ok: false,
        status: 409,
        code: "CATEGORY_EXISTS",
        error: `A category with slug '${id}' already exists.`,
      };
    }
    throw err;
  } finally {
    client.release();
  }
}

export async function updateCategory(id, patch) {
  const cleanId = String(id ?? "").trim().toLowerCase();
  if (!isValidCategoryId(cleanId)) {
    return { ok: false, status: 400, error: "Invalid category id." };
  }

  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const curRes = await client.query(
      `SELECT c.id, c.label, c.floor, c.subtitle, c.sort_order, c.image_url, c.is_spotlight,
              COUNT(m.id)::int AS item_count
       FROM categories c
       LEFT JOIN menu_items m ON m.category_id = c.id
       WHERE c.id = $1
       GROUP BY c.id, c.label, c.floor, c.subtitle, c.sort_order, c.image_url, c.is_spotlight`,
      [cleanId]
    );
    if (curRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return { ok: false, status: 404, error: "Category not found." };
    }
    const cur = curRes.rows[0];

    let label = cur.label;
    if (patch?.label !== undefined) {
      label = String(patch.label ?? "").trim();
      if (label.length < 2 || label.length > 60) {
        await client.query("ROLLBACK");
        return {
          ok: false,
          status: 400,
          error: "Category name must be between 2 and 60 characters.",
        };
      }
    }

    let floor = cur.floor;
    if (patch?.floor !== undefined) {
      floor = String(patch.floor ?? "").trim().toLowerCase();
      if (!VALID_FLOORS.has(floor)) {
        await client.query("ROLLBACK");
        return { ok: false, status: 400, error: "Floor must be 'ground' or 'first'." };
      }
    }

    const subtitle =
      patch?.subtitle !== undefined
        ? String(patch.subtitle ?? "").trim().slice(0, 140)
        : cur.subtitle;

    let imageUrl = cur.image_url;
    if (patch?.imageUrl !== undefined) {
      const nextUrl = String(patch.imageUrl ?? "").trim();
      if (!isSafeCategoryImageUrl(nextUrl)) {
        await client.query("ROLLBACK");
        return {
          ok: false,
          status: 400,
          error: "Image URL must be an HTTPS URL or /images/ path.",
        };
      }
      imageUrl = nextUrl || null;
    }

    const isSpotlight =
      patch?.isSpotlight !== undefined ? Boolean(patch.isSpotlight) : Boolean(cur.is_spotlight);

    const { rows } = await client.query(
      `UPDATE categories
       SET label = $2, floor = $3, subtitle = $4, image_url = $5, is_spotlight = $6
       WHERE id = $1
       RETURNING id, label, floor, subtitle, sort_order, image_url, is_spotlight`,
      [cleanId, label, floor, subtitle, imageUrl, isSpotlight]
    );
    const updatedAt = await bumpStoreVersion(client);
    await client.query("COMMIT");

    return {
      ok: true,
      category: mapAdminCategoryRow({ ...rows[0], item_count: cur.item_count }),
      previousImageUrl: cur.image_url || "",
      updatedAt,
    };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function reorderCategories(orderedIds) {
  if (!Array.isArray(orderedIds) || orderedIds.length === 0) {
    return { ok: false, status: 400, error: "orderedIds must be a non-empty array." };
  }
  const uniqueIds = [...new Set(orderedIds.map((id) => String(id ?? "").trim().toLowerCase()))];
  if (uniqueIds.length !== orderedIds.length || uniqueIds.some((id) => !isValidCategoryId(id))) {
    return { ok: false, status: 400, error: "orderedIds must contain unique valid category ids." };
  }

  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const existing = await client.query("SELECT id FROM categories ORDER BY sort_order ASC, id ASC");
    const existingSet = new Set(existing.rows.map((r) => r.id));
    if (uniqueIds.some((id) => !existingSet.has(id))) {
      await client.query("ROLLBACK");
      return { ok: false, status: 400, error: "One or more category ids do not exist." };
    }

    // Keep any omitted categories after the explicitly ordered ones
    const finalOrder = [...uniqueIds];
    for (const r of existing.rows) {
      if (!finalOrder.includes(r.id)) finalOrder.push(r.id);
    }

    for (let i = 0; i < finalOrder.length; i += 1) {
      await client.query("UPDATE categories SET sort_order = $2 WHERE id = $1", [
        finalOrder[i],
        i,
      ]);
    }
    const updatedAt = await bumpStoreVersion(client);
    await client.query("COMMIT");

    const categories = await listAdminCategories();
    return { ok: true, categories, updatedAt };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function deleteCategory(id) {
  const cleanId = String(id ?? "").trim().toLowerCase();
  if (!isValidCategoryId(cleanId)) {
    return { ok: false, status: 400, error: "Invalid category id." };
  }

  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const curRes = await client.query(
      `SELECT c.id, c.label, c.image_url, COUNT(m.id)::int AS item_count
       FROM categories c
       LEFT JOIN menu_items m ON m.category_id = c.id
       WHERE c.id = $1
       GROUP BY c.id, c.label, c.image_url`,
      [cleanId]
    );
    if (curRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return { ok: false, status: 404, error: "Category not found." };
    }
    const cur = curRes.rows[0];
    if (Number(cur.item_count) > 0) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 409,
        code: "CATEGORY_IN_USE",
        error: `Cannot delete '${cur.label}' because ${cur.item_count} menu ${
          Number(cur.item_count) === 1 ? "item uses" : "items use"
        } it.`,
      };
    }

    await client.query("DELETE FROM categories WHERE id = $1", [cleanId]);
    const updatedAt = await bumpStoreVersion(client);
    await client.query("COMMIT");
    return { ok: true, deleted: { id: cur.id, label: cur.label, imageUrl: cur.image_url || "" }, updatedAt };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}
