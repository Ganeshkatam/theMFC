import crypto from "node:crypto";
import { getPool } from "./client.mjs";
import {
  buildOfferBadgeLabel,
  evaluateOfferForCart,
  hashGuestIdentity,
  isOfferWithinWindow,
  listEligibleCouponOffers,
  normalizeCouponCode,
  selectBestCartOffer,
  validateOfferDefinition,
} from "../lib/offersEngine.mjs";

function iso(v) {
  if (!v) return null;
  return v instanceof Date ? v.toISOString() : String(v);
}

function mapOfferRow(r, productIds = [], categoryIds = []) {
  return {
    id: r.id,
    title: r.title,
    description: r.description ?? null,
    badgeLabel: r.badge_label ?? null,
    computedBadge: buildOfferBadgeLabel({
      badgeLabel: r.badge_label,
      discountType: r.discount_type,
      discountValue: Number(r.discount_value),
    }),
    couponCode: r.coupon_code ?? null,
    discountType: r.discount_type,
    discountValue: Number(r.discount_value),
    scope: r.scope,
    minOrderInr: Number(r.min_order_inr ?? 0),
    maxDiscountInr: r.max_discount_inr !== null && r.max_discount_inr !== undefined ? Number(r.max_discount_inr) : null,
    totalUsageLimit: r.total_usage_limit !== null && r.total_usage_limit !== undefined ? Number(r.total_usage_limit) : null,
    perCustomerUsageLimit:
      r.per_customer_usage_limit !== null && r.per_customer_usage_limit !== undefined
        ? Number(r.per_customer_usage_limit)
        : null,
    usedCount: Number(r.used_count ?? 0),
    customerEligibility: r.customer_eligibility || "all",
    branchIds: Array.isArray(r.branch_ids) ? r.branch_ids : null,
    stackable: false,
    showBanner: Boolean(r.show_banner),
    status: r.status,
    startsAt: iso(r.starts_at),
    endsAt: iso(r.ends_at),
    productIds,
    categoryIds,
    createdBy: r.created_by ?? null,
    updatedBy: r.updated_by ?? null,
    createdAt: iso(r.created_at),
    updatedAt: iso(r.updated_at),
  };
}

async function hydrateOffers(db, rows) {
  if (!rows || rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const [prodRes, catRes] = await Promise.all([
    db.query(
      "SELECT offer_id, menu_item_id FROM offer_products WHERE offer_id = ANY($1)",
      [ids]
    ),
    db.query(
      "SELECT offer_id, category_id FROM offer_categories WHERE offer_id = ANY($1)",
      [ids]
    ),
  ]);

  const prodMap = new Map();
  for (const r of prodRes.rows) {
    const list = prodMap.get(r.offer_id) || [];
    list.push(r.menu_item_id);
    prodMap.set(r.offer_id, list);
  }
  const catMap = new Map();
  for (const r of catRes.rows) {
    const list = catMap.get(r.offer_id) || [];
    list.push(r.category_id);
    catMap.set(r.offer_id, list);
  }
  return rows.map((r) =>
    mapOfferRow(r, prodMap.get(r.id) || [], catMap.get(r.id) || [])
  );
}

export async function listActiveOffers({ client = null, now = new Date() } = {}) {
  const db = client || getPool();
  const { rows } = await db.query(
    `SELECT * FROM offers
     WHERE status = 'active'
       AND starts_at <= $1
       AND (ends_at IS NULL OR ends_at > $1)
       AND (total_usage_limit IS NULL OR used_count < total_usage_limit)
     ORDER BY created_at DESC`,
    [now instanceof Date ? now.toISOString() : new Date(now).toISOString()]
  );
  const hydrated = await hydrateOffers(db, rows);
  return hydrated.filter((o) => {
    if (!isOfferWithinWindow(o, now)) return false;
    if (
      o.totalUsageLimit !== null &&
      o.totalUsageLimit !== undefined &&
      Number(o.usedCount ?? 0) >= Number(o.totalUsageLimit)
    ) {
      return false;
    }
    return true;
  });
}

export async function listOffersAdmin() {
  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT * FROM offers ORDER BY created_at DESC`
  );
  const offers = await hydrateOffers(pool, rows);
  if (offers.length === 0) return [];

  const statsRes = await pool.query(
    `SELECT offer_id,
            COUNT(*) FILTER (WHERE status = 'applied')::int AS applied_count,
            COUNT(*) FILTER (WHERE status = 'reversed')::int AS reversed_count,
            COALESCE(SUM(discount_amount_inr) FILTER (WHERE status = 'applied'), 0)::int AS total_discount_inr
     FROM offer_redemptions
     GROUP BY offer_id`
  );
  const statsMap = new Map();
  for (const r of statsRes.rows) {
    statsMap.set(r.offer_id, {
      appliedCount: Number(r.applied_count),
      reversedCount: Number(r.reversed_count),
      totalDiscountInr: Number(r.total_discount_inr),
    });
  }

  return offers.map((o) => ({
    ...o,
    stats: statsMap.get(o.id) || {
      appliedCount: 0,
      reversedCount: 0,
      totalDiscountInr: 0,
    },
  }));
}

export async function getOfferAdminById(id) {
  const pool = getPool();
  const { rows } = await pool.query("SELECT * FROM offers WHERE id = $1", [id]);
  if (rows.length === 0) return null;
  const hydrated = await hydrateOffers(pool, rows);
  return hydrated[0] ?? null;
}

export async function createOffer(input, actor) {
  const check = validateOfferDefinition(input, { isUpdate: false });
  if (!check.ok) return check;
  const v = check.value;

  const id = `ofr_${crypto.randomBytes(6).toString("hex")}`;
  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(
      `INSERT INTO offers (
        id, title, description, badge_label, coupon_code,
        discount_type, discount_value, scope,
        min_order_inr, max_discount_inr,
        total_usage_limit, per_customer_usage_limit, used_count,
        customer_eligibility, branch_ids, stackable, show_banner,
        status, starts_at, ends_at, created_by, updated_by
      ) VALUES (
        $1,$2,$3,$4,$5,
        $6,$7,$8,
        $9,$10,
        $11,$12,0,
        $13,$14::jsonb,FALSE,$15,
        $16,$17,$18,$19,$19
      )`,
      [
        id,
        v.title,
        v.description ?? null,
        v.badgeLabel ?? null,
        v.couponCode ?? null,
        v.discountType,
        v.discountValue,
        v.scope,
        v.minOrderInr ?? 0,
        v.maxDiscountInr ?? null,
        v.totalUsageLimit ?? null,
        v.perCustomerUsageLimit ?? null,
        v.customerEligibility ?? "all",
        v.branchIds ? JSON.stringify(v.branchIds) : null,
        Boolean(v.showBanner),
        v.status ?? "active",
        v.startsAt ?? new Date().toISOString(),
        v.endsAt ?? null,
        actor?.id ?? null,
      ]
    );

    if (v.scope === "product" && Array.isArray(v.productIds)) {
      for (const productId of v.productIds) {
        await client.query(
          "INSERT INTO offer_products (offer_id, menu_item_id) VALUES ($1, $2) ON CONFLICT DO NOTHING",
          [id, productId]
        );
      }
    }
    if (v.scope === "category" && Array.isArray(v.categoryIds)) {
      for (const categoryId of v.categoryIds) {
        await client.query(
          "INSERT INTO offer_categories (offer_id, category_id) VALUES ($1, $2) ON CONFLICT DO NOTHING",
          [id, categoryId]
        );
      }
    }

    await client.query("COMMIT");
    const created = await getOfferAdminById(id);
    return { ok: true, offer: created };
  } catch (err) {
    await client.query("ROLLBACK");
    if (err?.code === "23505") {
      return { ok: false, status: 409, code: "COUPON_EXISTS", error: "That coupon code is already in use." };
    }
    if (err?.code === "23503") {
      return { ok: false, status: 400, code: "INVALID_REFERENCE", error: "One or more selected products or categories do not exist." };
    }
    throw err;
  } finally {
    client.release();
  }
}

export async function updateOffer(id, patch, actor) {
  const existing = await getOfferAdminById(id);
  if (!existing) {
    return { ok: false, status: 404, code: "OFFER_NOT_FOUND", error: "Offer not found." };
  }

  const merged = {
    title: patch.title ?? existing.title,
    description: patch.description !== undefined ? patch.description : existing.description,
    badgeLabel: patch.badgeLabel !== undefined ? patch.badgeLabel : existing.badgeLabel,
    couponCode: patch.couponCode !== undefined ? patch.couponCode : existing.couponCode,
    discountType: patch.discountType ?? existing.discountType,
    discountValue: patch.discountValue !== undefined ? patch.discountValue : existing.discountValue,
    scope: patch.scope ?? existing.scope,
    minOrderInr: patch.minOrderInr !== undefined ? patch.minOrderInr : existing.minOrderInr,
    maxDiscountInr: patch.maxDiscountInr !== undefined ? patch.maxDiscountInr : existing.maxDiscountInr,
    totalUsageLimit: patch.totalUsageLimit !== undefined ? patch.totalUsageLimit : existing.totalUsageLimit,
    perCustomerUsageLimit:
      patch.perCustomerUsageLimit !== undefined
        ? patch.perCustomerUsageLimit
        : existing.perCustomerUsageLimit,
    customerEligibility: patch.customerEligibility ?? existing.customerEligibility,
    branchIds: patch.branchIds !== undefined ? patch.branchIds : existing.branchIds,
    showBanner: patch.showBanner !== undefined ? patch.showBanner : existing.showBanner,
    status: patch.status ?? existing.status,
    startsAt: patch.startsAt !== undefined ? patch.startsAt : existing.startsAt,
    endsAt: patch.endsAt !== undefined ? patch.endsAt : existing.endsAt,
    productIds: patch.productIds !== undefined ? patch.productIds : existing.productIds,
    categoryIds: patch.categoryIds !== undefined ? patch.categoryIds : existing.categoryIds,
  };

  const check = validateOfferDefinition(merged, { isUpdate: false });
  if (!check.ok) return check;
  const v = check.value;

  if (v.totalUsageLimit !== null && v.totalUsageLimit !== undefined && v.totalUsageLimit < existing.usedCount) {
    return {
      ok: false,
      status: 400,
      code: "USAGE_LIMIT_BELOW_USED",
      error: `Total usage limit cannot be less than already redeemed count (${existing.usedCount}).`,
    };
  }

  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(
      `UPDATE offers
       SET title = $2,
           description = $3,
           badge_label = $4,
           coupon_code = $5,
           discount_type = $6,
           discount_value = $7,
           scope = $8,
           min_order_inr = $9,
           max_discount_inr = $10,
           total_usage_limit = $11,
           per_customer_usage_limit = $12,
           customer_eligibility = $13,
           branch_ids = $14::jsonb,
           show_banner = $15,
           status = $16,
           starts_at = $17,
           ends_at = $18,
           updated_by = $19,
           updated_at = NOW()
       WHERE id = $1`,
      [
        id,
        v.title,
        v.description ?? null,
        v.badgeLabel ?? null,
        v.couponCode ?? null,
        v.discountType,
        v.discountValue,
        v.scope,
        v.minOrderInr ?? 0,
        v.maxDiscountInr ?? null,
        v.totalUsageLimit ?? null,
        v.perCustomerUsageLimit ?? null,
        v.customerEligibility ?? "all",
        v.branchIds ? JSON.stringify(v.branchIds) : null,
        Boolean(v.showBanner),
        v.status,
        v.startsAt,
        v.endsAt ?? null,
        actor?.id ?? null,
      ]
    );

    await client.query("DELETE FROM offer_products WHERE offer_id = $1", [id]);
    await client.query("DELETE FROM offer_categories WHERE offer_id = $1", [id]);

    if (v.scope === "product" && Array.isArray(v.productIds)) {
      for (const productId of v.productIds) {
        await client.query(
          "INSERT INTO offer_products (offer_id, menu_item_id) VALUES ($1, $2) ON CONFLICT DO NOTHING",
          [id, productId]
        );
      }
    }
    if (v.scope === "category" && Array.isArray(v.categoryIds)) {
      for (const categoryId of v.categoryIds) {
        await client.query(
          "INSERT INTO offer_categories (offer_id, category_id) VALUES ($1, $2) ON CONFLICT DO NOTHING",
          [id, categoryId]
        );
      }
    }

    await client.query("COMMIT");
    const updated = await getOfferAdminById(id);
    return { ok: true, offer: updated };
  } catch (err) {
    await client.query("ROLLBACK");
    if (err?.code === "23505") {
      return { ok: false, status: 409, code: "COUPON_EXISTS", error: "That coupon code is already in use." };
    }
    if (err?.code === "23503") {
      return { ok: false, status: 400, code: "INVALID_REFERENCE", error: "One or more selected products or categories do not exist." };
    }
    throw err;
  } finally {
    client.release();
  }
}

export async function setOfferStatus(id, nextStatus, actor) {
  if (!["draft", "active", "paused", "expired"].includes(nextStatus)) {
    return { ok: false, status: 400, code: "INVALID_STATUS", error: "Invalid offer status." };
  }
  const pool = getPool();
  const { rows } = await pool.query(
    `UPDATE offers
     SET status = $2,
         ends_at = CASE WHEN $2 = 'expired' AND (ends_at IS NULL OR ends_at > NOW()) THEN NOW() ELSE ends_at END,
         updated_by = $3,
         updated_at = NOW()
     WHERE id = $1
     RETURNING id`,
    [id, nextStatus, actor?.id ?? null]
  );
  if (rows.length === 0) {
    return { ok: false, status: 404, code: "OFFER_NOT_FOUND", error: "Offer not found." };
  }
  const updated = await getOfferAdminById(id);
  return { ok: true, offer: updated };
}

export async function deleteOffer(id, { actor = null } = {}) {
  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const existsRes = await client.query(
      "SELECT id, title FROM offers WHERE id = $1 FOR UPDATE",
      [id]
    );
    if (existsRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return { ok: false, status: 404, code: "OFFER_NOT_FOUND", error: "Offer not found." };
    }
    const redemptionRes = await client.query(
      "SELECT 1 FROM offer_redemptions WHERE offer_id = $1 LIMIT 1",
      [id]
    );
    if (redemptionRes.rows.length > 0) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 409,
        code: "OFFER_HAS_REDEMPTIONS",
        error:
          "This offer has redemption history and cannot be deleted. Pause or expire it instead to preserve order records.",
      };
    }
    const deletedTitle = existsRes.rows[0].title;
    await client.query("DELETE FROM offers WHERE id = $1", [id]);
    const auditId = `aud_${Date.now().toString(36)}_${crypto.randomBytes(3).toString("hex")}`;
    await client.query(
      `INSERT INTO audit_logs (id, actor_id, actor_email, actor_role, action, target_id, details)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        auditId,
        actor?.id ?? null,
        actor?.email ?? "anonymous",
        actor?.role ?? "none",
        "OFFER_DELETED",
        id,
        deletedTitle || id,
      ]
    );
    await client.query("COMMIT");
    return { ok: true, id, title: deletedTitle, auditId };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function listOfferRedemptions(offerId, { limit = 100 } = {}) {
  const pool = getPool();
  const safeLimit = Math.max(1, Math.min(200, Math.floor(Number(limit || 100))));
  const { rows } = await pool.query(
    `SELECT r.*, o.status AS order_status, o.customer_name, c.email AS customer_email
     FROM offer_redemptions r
     LEFT JOIN orders o ON o.id = r.order_id
     LEFT JOIN customers c ON c.id = r.customer_id
     WHERE r.offer_id = $1
     ORDER BY r.created_at DESC
     LIMIT $2`,
    [offerId, safeLimit]
  );
  return rows.map((r) => ({
    id: r.id,
    offerId: r.offer_id,
    orderId: r.order_id,
    orderStatus: r.order_status ?? null,
    customerId: r.customer_id ?? null,
    customerName: r.customer_name ?? null,
    isGuest: !r.customer_id,
    couponCode: r.coupon_code ?? null,
    discountAmountInr: Number(r.discount_amount_inr),
    orderSubtotalInr: Number(r.order_subtotal_inr),
    status: r.status,
    reversalReason: r.reversal_reason ?? null,
    createdAt: iso(r.created_at),
    reversedAt: iso(r.reversed_at),
  }));
}

async function getPriorCompletedOrderCount(db, customerId, guestPhoneHash) {
  if (customerId) {
    const res = await db.query(
      "SELECT COUNT(*)::int AS cnt FROM orders WHERE customer_id = $1 AND status <> 'REJECTED'",
      [customerId]
    );
    return Number(res.rows[0]?.cnt ?? 0);
  }
  if (guestPhoneHash) {
    const res = await db.query(
      "SELECT COUNT(*)::int AS cnt FROM offer_redemptions WHERE guest_identity_hash = $1 AND status = 'applied'",
      [guestPhoneHash]
    );
    return Number(res.rows[0]?.cnt ?? 0);
  }
  return 0;
}

async function getUsageByCustomer(db, offerId, customerId, guestPhoneHash) {
  if (customerId) {
    const res = await db.query(
      "SELECT COUNT(*)::int AS cnt FROM offer_redemptions WHERE offer_id = $1 AND customer_id = $2 AND status = 'applied'",
      [offerId, customerId]
    );
    return Number(res.rows[0]?.cnt ?? 0);
  }
  if (guestPhoneHash) {
    const res = await db.query(
      "SELECT COUNT(*)::int AS cnt FROM offer_redemptions WHERE offer_id = $1 AND guest_identity_hash = $2 AND status = 'applied'",
      [offerId, guestPhoneHash]
    );
    return Number(res.rows[0]?.cnt ?? 0);
  }
  return 0;
}

/**
 * Preview coupon or best auto-applied cart offer against authoritative DB-priced lines.
 */
export async function previewCartOffer({
  couponCode = null,
  lines = [],
  branchIds = [],
  customerId = null,
  customerPhone = null,
  now = new Date(),
}) {
  const pool = getPool();
  const normalizedCode = normalizeCouponCode(couponCode);
  const guestHash = hashGuestIdentity(customerPhone);

  let offers;
  if (normalizedCode) {
    const { rows } = await pool.query(
      "SELECT * FROM offers WHERE UPPER(coupon_code) = $1 LIMIT 1",
      [normalizedCode]
    );
    offers = await hydrateOffers(pool, rows);
  } else {
    offers = await listActiveOffers({ client: pool, now });
  }

  const priorCount = await getPriorCompletedOrderCount(pool, customerId, guestHash);
  const usageByOfferId = new Map();
  for (const o of offers) {
    usageByOfferId.set(
      o.id,
      await getUsageByCustomer(pool, o.id, customerId, guestHash)
    );
  }

  return selectBestCartOffer({
    couponCode: normalizedCode,
    offers,
    lines,
    branchIds,
    customerId,
    priorCompletedOrderCount: priorCount,
    usageByOfferId,
    requireIdentityForNewCustomer: true,
    hasCustomerIdentity: Boolean(customerId || guestHash),
    now,
  });
}

/**
 * Evaluate strictly which active coupon offers the caller's cart qualifies for right now.
 * Uses the exact same rules as previewCartOffer / validateAndReserveOfferTx.
 */
export async function listEligibleCartOffers({
  lines = [],
  branchIds = [],
  customerId = null,
  customerPhone = null,
  now = new Date(),
}) {
  if (!Array.isArray(lines) || lines.length === 0) return [];
  const pool = getPool();
  const guestHash = hashGuestIdentity(customerPhone);
  const offers = await listActiveOffers({ client: pool, now });
  const couponOffers = offers.filter((o) => Boolean(normalizeCouponCode(o.couponCode)));
  if (couponOffers.length === 0) return [];

  const priorCount = await getPriorCompletedOrderCount(pool, customerId, guestHash);
  const usageByOfferId = new Map();
  for (const o of couponOffers) {
    usageByOfferId.set(
      o.id,
      await getUsageByCustomer(pool, o.id, customerId, guestHash)
    );
  }

  return listEligibleCouponOffers({
    offers: couponOffers,
    lines,
    branchIds,
    customerId,
    priorCompletedOrderCount: priorCount,
    usageByOfferId,
    requireIdentityForNewCustomer: true,
    hasCustomerIdentity: Boolean(customerId || guestHash),
    now,
  });
}

/**
 * Inside order-creation transaction:
 * Locks target offer row `FOR UPDATE`, revalidates every rule atomically,
 * increments `used_count` under DB CHECK constraint, and returns reservation.
 */
export async function validateAndReserveOfferTx(
  client,
  { couponCode = null, lines = [], branchIds = [], customerId = null, customerPhone = null, now = new Date() }
) {
  const normalizedCode = normalizeCouponCode(couponCode);
  const guestHash = hashGuestIdentity(customerPhone);
  const nowIso = now instanceof Date ? now.toISOString() : new Date(now).toISOString();

  let targetRow = null;
  if (normalizedCode) {
    const res = await client.query(
      "SELECT * FROM offers WHERE UPPER(coupon_code) = $1 FOR UPDATE",
      [normalizedCode]
    );
    if (res.rows.length === 0) {
      return {
        ok: false,
        status: 404,
        code: "COUPON_INVALID",
        error: "Invalid coupon code. Please check and try again.",
      };
    }
    targetRow = res.rows[0];
  } else {
    // Auto-select best eligible non-coupon offer, then lock it FOR UPDATE
    const activeRes = await client.query(
      `SELECT * FROM offers
       WHERE status = 'active'
         AND coupon_code IS NULL
         AND starts_at <= $1
         AND (ends_at IS NULL OR ends_at > $1)
         AND (total_usage_limit IS NULL OR used_count < total_usage_limit)
       ORDER BY created_at DESC`,
      [nowIso]
    );
    const hydrated = await hydrateOffers(client, activeRes.rows);
    const priorCount = await getPriorCompletedOrderCount(client, customerId, guestHash);
    const usageByOfferId = new Map();
    for (const o of hydrated) {
      usageByOfferId.set(o.id, await getUsageByCustomer(client, o.id, customerId, guestHash));
    }
    const selection = selectBestCartOffer({
      couponCode: null,
      offers: hydrated,
      lines,
      branchIds,
      customerId,
      priorCompletedOrderCount: priorCount,
      usageByOfferId,
      now,
    });
    if (!selection.ok || !selection.applied) {
      return { ok: true, reservation: null };
    }
    const lockRes = await client.query("SELECT * FROM offers WHERE id = $1 FOR UPDATE", [
      selection.applied.offer.id,
    ]);
    if (lockRes.rows.length === 0) {
      return { ok: true, reservation: null };
    }
    targetRow = lockRes.rows[0];
  }

  const hydratedOne = (await hydrateOffers(client, [targetRow]))[0];
  const priorCount = await getPriorCompletedOrderCount(client, customerId, guestHash);
  const usedByCustomer = await getUsageByCustomer(client, hydratedOne.id, customerId, guestHash);

  const check = evaluateOfferForCart({
    offer: hydratedOne,
    lines,
    branchIds,
    customerId,
    priorCompletedOrderCount: priorCount,
    offerUsedByCustomerCount: usedByCustomer,
    now,
  });

  if (!check.eligible) {
    // Auto-offer race -> safely proceed without discount; explicit coupon -> reject!
    if (!normalizedCode) {
      return { ok: true, reservation: null };
    }
    return {
      ok: false,
      status: 409,
      code: check.code,
      error: check.error,
    };
  }

  const upd = await client.query(
    `UPDATE offers
     SET used_count = used_count + 1, updated_at = NOW()
     WHERE id = $1
       AND status = 'active'
       AND (total_usage_limit IS NULL OR used_count < total_usage_limit)
     RETURNING id`,
    [hydratedOne.id]
  );
  if (upd.rowCount !== 1) {
    if (!normalizedCode) return { ok: true, reservation: null };
    return {
      ok: false,
      status: 409,
      code: "OFFER_USAGE_LIMIT_REACHED",
      error: "This offer has reached its maximum redemptions.",
    };
  }

  return {
    ok: true,
    reservation: {
      offerId: hydratedOne.id,
      couponCode: normalizedCode || hydratedOne.couponCode || null,
      discountAmountInr: check.discountInr,
      orderSubtotalInr: check.originalSubtotalInr,
      payableTotalInr: check.payableTotalInr,
      badgeLabel: check.badgeLabel,
      guestIdentityHash: guestHash,
    },
  };
}

export async function recordOfferRedemptionTx(client, { reservation, orderId, customerId = null }) {
  if (!reservation) return null;
  const id = `ordr_${crypto.randomBytes(8).toString("hex")}`;
  await client.query(
    `INSERT INTO offer_redemptions (
      id, offer_id, order_id, customer_id, guest_identity_hash,
      coupon_code, discount_amount_inr, order_subtotal_inr, status
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'applied')`,
    [
      id,
      reservation.offerId,
      orderId,
      customerId,
      customerId ? null : reservation.guestIdentityHash ?? null,
      reservation.couponCode ?? null,
      reservation.discountAmountInr,
      reservation.orderSubtotalInr,
    ]
  );
  return id;
}

/**
 * Inside whole-order rejection transaction: reverse any applied offer redemption
 * and safely decrement `offers.used_count` so cancelled orders don't burn quota.
 */
export async function reverseOfferRedemptionForOrderTx(client, { orderId, reason }) {
  const res = await client.query(
    `UPDATE offer_redemptions
     SET status = 'reversed',
         reversal_reason = $2,
         reversed_at = NOW()
     WHERE order_id = $1 AND status = 'applied'
     RETURNING offer_id`,
    [orderId, String(reason || "Order rejected").slice(0, 300)]
  );
  if (res.rowCount > 0) {
    const offerId = res.rows[0].offer_id;
    await client.query(
      `UPDATE offers
       SET used_count = GREATEST(0, used_count - 1), updated_at = NOW()
       WHERE id = $1`,
      [offerId]
    );
    return { reversed: true, offerId };
  }
  return { reversed: false, offerId: null };
}
