import crypto from "node:crypto";
import { getPool } from "./client.mjs";
import {
  sanitizeGalleryImageForAdmin,
  sanitizeGalleryImageForPublic,
} from "../lib/galleryPolicy.mjs";

const ADMIN_COLS = `
  id, image_url, storage_object_path, alt_text, caption, category_group,
  sort_order, is_active, created_by, updated_by, created_at, updated_at
`;

const PUBLIC_COLS = `
  id, image_url, alt_text, caption, category_group, sort_order, is_active, updated_at
`;

export async function listPublicGalleryImages({ limit = 60 } = {}) {
  const safeLimit = Math.max(1, Math.min(60, Number(limit) || 60));
  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT ${PUBLIC_COLS}
     FROM public.gallery_images
     WHERE is_active = TRUE
     ORDER BY sort_order ASC, created_at ASC
     LIMIT $1`,
    [safeLimit]
  );
  return rows.map(sanitizeGalleryImageForPublic).filter(Boolean);
}

export async function listAdminGalleryImages() {
  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT ${ADMIN_COLS}
     FROM public.gallery_images
     ORDER BY sort_order ASC, created_at ASC`
  );
  return rows.map(sanitizeGalleryImageForAdmin).filter(Boolean);
}

export async function getGalleryImageById(id) {
  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT ${ADMIN_COLS}
     FROM public.gallery_images
     WHERE id = $1
     LIMIT 1`,
    [id]
  );
  return rows[0] ? sanitizeGalleryImageForAdmin(rows[0]) : null;
}

export async function createGalleryImage(input, actor) {
  const pool = getPool();
  const id = `gal_${crypto.randomBytes(8).toString("hex")}`;
  const actorId = actor?.id || null;

  const { rows } = await pool.query(
    `INSERT INTO public.gallery_images (
       id, image_url, storage_object_path, alt_text, caption,
       category_group, sort_order, is_active, created_by, updated_by
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $9)
     RETURNING ${ADMIN_COLS}`,
    [
      id,
      input.imageUrl,
      input.storageObjectPath ?? null,
      input.altText,
      input.caption ?? null,
      input.categoryGroup ?? "general",
      input.sortOrder ?? 0,
      input.isActive !== false,
      actorId,
    ]
  );
  return sanitizeGalleryImageForAdmin(rows[0]);
}

export async function updateGalleryImage(id, patch, actor) {
  const pool = getPool();
  const fields = [];
  const values = [];
  let idx = 1;

  if (patch.imageUrl !== undefined) {
    fields.push(`image_url = $${idx++}`);
    values.push(patch.imageUrl);
    fields.push(`storage_object_path = $${idx++}`);
    values.push(patch.storageObjectPath ?? null);
  }
  if (patch.altText !== undefined) {
    fields.push(`alt_text = $${idx++}`);
    values.push(patch.altText);
  }
  if (patch.caption !== undefined) {
    fields.push(`caption = $${idx++}`);
    values.push(patch.caption ?? null);
  }
  if (patch.categoryGroup !== undefined) {
    fields.push(`category_group = $${idx++}`);
    values.push(patch.categoryGroup);
  }
  if (patch.sortOrder !== undefined) {
    fields.push(`sort_order = $${idx++}`);
    values.push(patch.sortOrder);
  }
  if (patch.isActive !== undefined) {
    fields.push(`is_active = $${idx++}`);
    values.push(patch.isActive);
  }

  if (fields.length === 0) return null;

  fields.push(`updated_by = $${idx++}`);
  values.push(actor?.id || null);
  fields.push("updated_at = NOW()");
  values.push(id);

  const { rows } = await pool.query(
    `UPDATE public.gallery_images
     SET ${fields.join(", ")}
     WHERE id = $${idx}
     RETURNING ${ADMIN_COLS}`,
    values
  );
  return rows[0] ? sanitizeGalleryImageForAdmin(rows[0]) : null;
}

export async function reorderGalleryImages(orderedIds, actor) {
  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const actorId = actor?.id || null;

    // Update each provided ID to its new sequential position atomically.
    const { rows: existing } = await client.query(
      `SELECT id FROM public.gallery_images WHERE id = ANY($1::text[])`,
      [orderedIds]
    );
    const existingSet = new Set(existing.map((r) => r.id));
    const missing = orderedIds.filter((id) => !existingSet.has(id));
    if (missing.length > 0) {
      await client.query("ROLLBACK");
      return { ok: false, status: 404, error: `Gallery image(s) not found: ${missing.join(", ")}` };
    }

    for (let i = 0; i < orderedIds.length; i++) {
      await client.query(
        `UPDATE public.gallery_images
         SET sort_order = $1, updated_by = $2, updated_at = NOW()
         WHERE id = $3`,
        [i, actorId, orderedIds[i]]
      );
    }

    const { rows } = await client.query(
      `SELECT ${ADMIN_COLS}
       FROM public.gallery_images
       ORDER BY sort_order ASC, created_at ASC`
    );
    await client.query("COMMIT");
    return {
      ok: true,
      images: rows.map(sanitizeGalleryImageForAdmin).filter(Boolean),
    };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function deleteGalleryImage(id) {
  const pool = getPool();
  const { rows } = await pool.query(
    `DELETE FROM public.gallery_images
     WHERE id = $1
     RETURNING ${ADMIN_COLS}`,
    [id]
  );
  return rows[0] ? sanitizeGalleryImageForAdmin(rows[0]) : null;
}
