import crypto from "node:crypto";
import { getPool } from "./client.mjs";
import { summarizeRatings } from "../lib/reviewValidation.mjs";

function mapPublicReview(row) {
  return {
    id: row.id,
    reviewerName: row.reviewer_name,
    rating: Number(row.rating),
    comment: row.comment ?? null,
    verifiedOrder: true,
    createdAt:
      row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at,
  };
}

export async function listPublicReviews({ limit = 12 } = {}) {
  const safeLimit = Math.max(1, Math.min(24, Number(limit) || 12));
  const pool = getPool();

  const [distRes, rowsRes] = await Promise.all([
    pool.query(
      `SELECT rating, COUNT(*)::int AS count
       FROM customer_reviews
       WHERE visible = TRUE
       GROUP BY rating`
    ),
    pool.query(
      `SELECT id, reviewer_name, rating, comment, created_at
       FROM customer_reviews
       WHERE visible = TRUE
       ORDER BY created_at DESC
       LIMIT $1`,
      [safeLimit]
    ),
  ]);

  return {
    summary: summarizeRatings(distRes.rows),
    reviews: rowsRes.rows.map(mapPublicReview),
  };
}

export async function getReviewByOrderId(orderId) {
  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT id, reviewer_name, rating, comment, created_at
     FROM customer_reviews
     WHERE order_id = $1
     LIMIT 1`,
    [orderId]
  );
  return rows[0] ? mapPublicReview(rows[0]) : null;
}

export async function createOrderReview({
  orderId,
  customerId = null,
  reviewerName,
  rating,
  comment = null,
}) {
  const pool = getPool();
  const id = `rev_${crypto.randomBytes(8).toString("hex")}`;
  const { rows } = await pool.query(
    `INSERT INTO customer_reviews (
      id, order_id, customer_id, reviewer_name, rating, comment
    ) VALUES ($1, $2, $3, $4, $5, $6)
    ON CONFLICT (order_id) DO NOTHING
    RETURNING id, reviewer_name, rating, comment, created_at`,
    [id, orderId, customerId, reviewerName, rating, comment]
  );
  return rows[0] ? mapPublicReview(rows[0]) : null;
}
