import crypto from "node:crypto";
import { getPool } from "./client.mjs";
import {
  canCustomerEditReview,
  computeDistributionPercentages,
  summarizeRatings,
} from "../lib/reviewValidation.mjs";

let moderationSchemaDetected = false;

async function hasModerationSchema(pool) {
  if (moderationSchemaDetected) return true;
  try {
    const { rowCount } = await pool.query(
      `SELECT 1
       FROM pg_attribute
       WHERE attrelid = 'public.customer_reviews'::regclass
         AND attname = 'moderation_status'
         AND NOT attisdropped
       LIMIT 1`
    );
    if (rowCount > 0) {
      moderationSchemaDetected = true;
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function resetModerationSchemaCacheForTest() {
  moderationSchemaDetected = false;
}

function toIso(value) {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : String(value);
}

function mapPublicReview(row) {
  return {
    id: row.id,
    reviewerName: row.reviewer_name,
    rating: Number(row.rating),
    comment: row.comment ?? null,
    verifiedOrder: true,
    createdAt: toIso(row.created_at),
  };
}

function mapCustomerReview(row) {
  const moderationStatus =
    row.moderation_status || (row.visible === false ? "hidden" : "approved");
  return {
    id: row.id,
    orderId: row.order_id,
    reviewerName: row.reviewer_name,
    rating: Number(row.rating),
    comment: row.comment ?? null,
    verifiedOrder: true,
    moderationStatus,
    canEdit: canCustomerEditReview({ moderationStatus }),
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at ?? row.created_at),
  };
}

function mapAdminReview(row) {
  const moderationStatus =
    row.moderation_status || (row.visible === false ? "hidden" : "approved");
  return {
    id: row.id,
    orderId: row.order_id,
    customerId: row.customer_id ?? null,
    reviewerName: row.reviewer_name,
    rating: Number(row.rating),
    comment: row.comment ?? null,
    visible: Boolean(row.visible),
    moderationStatus,
    moderatedBy: row.moderated_by ?? null,
    moderatedAt: toIso(row.moderated_at),
    moderationNote: row.moderation_note ?? null,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at ?? row.created_at),
  };
}

async function appendReviewEvent(client, {
  reviewId,
  actorType,
  actorId = null,
  eventType,
  previousStatus = null,
  newStatus = null,
  note = null,
}) {
  const id = `revent_${crypto.randomBytes(8).toString("hex")}`;
  await client.query(
    `INSERT INTO customer_review_events (
      id, review_id, actor_type, actor_id, event_type, previous_status, new_status, note
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [id, reviewId, actorType, actorId, eventType, previousStatus, newStatus, note]
  );
}

export async function listPublicReviews({ limit = 50 } = {}) {
  const safeLimit = Math.max(1, Math.min(100, Number(limit) || 50));
  const pool = getPool();
  const hasMod = await hasModerationSchema(pool);
  const whereClause = hasMod
    ? "WHERE moderation_status = 'approved' AND visible = TRUE"
    : "WHERE visible = TRUE";

  const [distRes, rowsRes] = await Promise.all([
    pool.query(
      `SELECT rating, COUNT(*)::int AS count
       FROM customer_reviews
       ${whereClause}
       GROUP BY rating`
    ),
    pool.query(
      `SELECT id, reviewer_name, rating, comment, created_at
       FROM customer_reviews
       ${whereClause}
       ORDER BY created_at DESC, id DESC
       LIMIT $1`,
      [safeLimit]
    ),
  ]);

  const summary = summarizeRatings(distRes.rows);
  return {
    summary: {
      ...summary,
      percentages: computeDistributionPercentages(summary),
    },
    reviews: rowsRes.rows.map(mapPublicReview),
  };
}

export async function getReviewByOrderId(orderId) {
  const pool = getPool();
  const hasMod = await hasModerationSchema(pool);
  const selectCols = hasMod
    ? "id, order_id, customer_id, reviewer_name, rating, comment, visible, moderation_status, created_at, updated_at"
    : "id, order_id, customer_id, reviewer_name, rating, comment, visible, created_at, updated_at";
  const { rows } = await pool.query(
    `SELECT ${selectCols}
     FROM customer_reviews
     WHERE order_id = $1
     LIMIT 1`,
    [orderId]
  );
  return rows[0] ? mapCustomerReview(rows[0]) : null;
}

export async function listCustomerOwnReviews(customerId, { limit = 50 } = {}) {
  const safeLimit = Math.max(1, Math.min(100, Number(limit) || 50));
  const pool = getPool();
  const hasMod = await hasModerationSchema(pool);
  const selectCols = hasMod
    ? "id, order_id, reviewer_name, rating, comment, visible, moderation_status, created_at, updated_at"
    : "id, order_id, reviewer_name, rating, comment, visible, created_at, updated_at";
  const { rows } = await pool.query(
    `SELECT ${selectCols}
     FROM customer_reviews
     WHERE customer_id = $1
     ORDER BY created_at DESC, id DESC
     LIMIT $2`,
    [customerId, safeLimit]
  );
  return rows.map(mapCustomerReview);
}

export async function listEligibleOrdersForReview(customerId, { limit = 25 } = {}) {
  const safeLimit = Math.max(1, Math.min(50, Number(limit) || 25));
  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT o.id, o.branch_name, o.fulfillment, o.status, o.payment_status,
            o.total_inr, o.completed_at, o.created_at
     FROM orders o
     WHERE o.customer_id = $1
       AND o.status <> 'REJECTED'
       AND (
         o.completed_at IS NOT NULL
         OR o.payment_status = 'paid'
       )
       AND NOT EXISTS (
         SELECT 1 FROM customer_reviews cr WHERE cr.order_id = o.id
       )
     ORDER BY COALESCE(o.completed_at, o.created_at) DESC, o.id DESC
     LIMIT $2`,
    [customerId, safeLimit]
  );

  return rows.map((row) => ({
    orderId: row.id,
    branchName: row.branch_name,
    fulfillment: row.fulfillment,
    totalInr: Number(row.total_inr || 0),
    completedAt: toIso(row.completed_at),
    createdAt: toIso(row.created_at),
  }));
}

export async function createOrderReview({
  orderId,
  customerId = null,
  reviewerName,
  rating,
  comment = null,
}) {
  const pool = getPool();
  const hasMod = await hasModerationSchema(pool);
  const id = `rev_${crypto.randomBytes(8).toString("hex")}`;

  if (!hasMod) {
    const { rows } = await pool.query(
      `INSERT INTO customer_reviews (
        id, order_id, customer_id, reviewer_name, rating, comment
      ) VALUES ($1, $2, $3, $4, $5, $6)
      ON CONFLICT (order_id) DO NOTHING
      RETURNING id, order_id, reviewer_name, rating, comment, visible, created_at, updated_at`,
      [id, orderId, customerId, reviewerName, rating, comment]
    );
    return rows[0] ? mapCustomerReview(rows[0]) : null;
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query(
      `INSERT INTO customer_reviews (
        id, order_id, customer_id, reviewer_name, rating, comment, visible, moderation_status
      ) VALUES ($1, $2, $3, $4, $5, $6, FALSE, 'pending')
      ON CONFLICT (order_id) DO NOTHING
      RETURNING id, order_id, reviewer_name, rating, comment, visible, moderation_status, created_at, updated_at`,
      [id, orderId, customerId, reviewerName, rating, comment]
    );
    if (!rows[0]) {
      await client.query("ROLLBACK");
      return null;
    }
    await appendReviewEvent(client, {
      reviewId: rows[0].id,
      actorType: "customer",
      actorId: customerId,
      eventType: "submitted",
      previousStatus: null,
      newStatus: "pending",
    });
    await client.query("COMMIT");
    return mapCustomerReview(rows[0]);
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function updateCustomerReview({
  reviewId,
  customerId,
  rating,
  comment = null,
  reviewerName = null,
}) {
  const pool = getPool();
  const hasMod = await hasModerationSchema(pool);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const selectCols = hasMod
      ? "id, order_id, customer_id, reviewer_name, rating, comment, visible, moderation_status"
      : "id, order_id, customer_id, reviewer_name, rating, comment, visible";
    const { rows: existingRows } = await client.query(
      `SELECT ${selectCols}
       FROM customer_reviews
       WHERE id = $1
       FOR UPDATE`,
      [reviewId]
    );
    const existing = existingRows[0];
    if (!existing) {
      await client.query("ROLLBACK");
      return { ok: false, status: 404, code: "REVIEW_NOT_FOUND", error: "Review not found." };
    }
    if (!customerId || existing.customer_id !== customerId) {
      await client.query("ROLLBACK");
      return { ok: false, status: 403, code: "FORBIDDEN", error: "You can only edit your own reviews." };
    }
    const previousStatus = existing.moderation_status || (existing.visible ? "approved" : "hidden");
    if (!canCustomerEditReview({ moderationStatus: previousStatus })) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 409,
        code: "REVIEW_NOT_EDITABLE",
        error: "This review can no longer be edited.",
      };
    }

    const nextName = reviewerName || existing.reviewer_name;
    let updatedRow;
    if (hasMod) {
      const { rows } = await client.query(
        `UPDATE customer_reviews
         SET rating = $1,
             comment = $2,
             reviewer_name = $3,
             moderation_status = 'pending',
             visible = FALSE,
             moderated_by = NULL,
             moderated_at = NULL,
             updated_at = NOW()
         WHERE id = $4 AND customer_id = $5
         RETURNING id, order_id, reviewer_name, rating, comment, visible, moderation_status, created_at, updated_at`,
        [rating, comment, nextName, reviewId, customerId]
      );
      updatedRow = rows[0];
      await appendReviewEvent(client, {
        reviewId,
        actorType: "customer",
        actorId: customerId,
        eventType: "edited",
        previousStatus,
        newStatus: "pending",
      });
    } else {
      const { rows } = await client.query(
        `UPDATE customer_reviews
         SET rating = $1,
             comment = $2,
             reviewer_name = $3,
             updated_at = NOW()
         WHERE id = $4 AND customer_id = $5
         RETURNING id, order_id, reviewer_name, rating, comment, visible, created_at, updated_at`,
        [rating, comment, nextName, reviewId, customerId]
      );
      updatedRow = rows[0];
    }

    await client.query("COMMIT");
    return { ok: true, review: mapCustomerReview(updatedRow) };
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function listAdminReviews({ status = "", limit = 50, offset = 0 } = {}) {
  const safeLimit = Math.max(1, Math.min(100, Number(limit) || 50));
  const safeOffset = Math.max(0, Number(offset) || 0);
  const pool = getPool();
  const hasMod = await hasModerationSchema(pool);

  const normalizedStatus = String(status || "").trim().toLowerCase();
  const params = [];
  let where = "";
  if (hasMod && ["pending", "approved", "rejected", "hidden"].includes(normalizedStatus)) {
    params.push(normalizedStatus);
    where = `WHERE moderation_status = $${params.length}`;
  } else if (!hasMod && normalizedStatus === "approved") {
    where = "WHERE visible = TRUE";
  } else if (!hasMod && normalizedStatus === "hidden") {
    where = "WHERE visible = FALSE";
  }

  const selectCols = hasMod
    ? "id, order_id, customer_id, reviewer_name, rating, comment, visible, moderation_status, moderated_by, moderated_at, moderation_note, created_at, updated_at"
    : "id, order_id, customer_id, reviewer_name, rating, comment, visible, created_at, updated_at";

  const [countRes, rowsRes] = await Promise.all([
    pool.query(`SELECT COUNT(*)::int AS total FROM customer_reviews ${where}`, params),
    pool.query(
      `SELECT ${selectCols}
       FROM customer_reviews
       ${where}
       ORDER BY created_at DESC, id DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, safeLimit, safeOffset]
    ),
  ]);

  return {
    total: Number(countRes.rows[0]?.total || 0),
    reviews: rowsRes.rows.map(mapAdminReview),
    moderationEnabled: hasMod,
  };
}

export async function moderateReview({ reviewId, status, note = null, actor }) {
  const pool = getPool();
  const hasMod = await hasModerationSchema(pool);
  const visible = status === "approved";
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const selectCols = hasMod
      ? "id, visible, moderation_status"
      : "id, visible";
    const { rows: existingRows } = await client.query(
      `SELECT ${selectCols}
       FROM customer_reviews
       WHERE id = $1
       FOR UPDATE`,
      [reviewId]
    );
    const existing = existingRows[0];
    if (!existing) {
      await client.query("ROLLBACK");
      return { ok: false, status: 404, error: "Review not found." };
    }
    const previousStatus = existing.moderation_status || (existing.visible ? "approved" : "hidden");

    let updatedRow;
    if (hasMod) {
      const { rows } = await client.query(
        `UPDATE customer_reviews
         SET moderation_status = $1,
             visible = $2,
             moderated_by = $3,
             moderated_at = NOW(),
             moderation_note = $4,
             updated_at = NOW()
         WHERE id = $5
         RETURNING id, order_id, customer_id, reviewer_name, rating, comment, visible, moderation_status, moderated_by, moderated_at, moderation_note, created_at, updated_at`,
        [status, visible, actor?.id ?? null, note, reviewId]
      );
      updatedRow = rows[0];
      const eventType = status === "pending" ? "reopened" : status;
      await appendReviewEvent(client, {
        reviewId,
        actorType: "staff",
        actorId: actor?.id ?? null,
        eventType,
        previousStatus,
        newStatus: status,
        note,
      });
    } else {
      const { rows } = await client.query(
        `UPDATE customer_reviews
         SET visible = $1,
             updated_at = NOW()
         WHERE id = $2
         RETURNING id, order_id, customer_id, reviewer_name, rating, comment, visible, created_at, updated_at`,
        [visible, reviewId]
      );
      updatedRow = rows[0];
    }

    await client.query("COMMIT");
    return { ok: true, review: mapAdminReview(updatedRow), previousStatus };
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}
