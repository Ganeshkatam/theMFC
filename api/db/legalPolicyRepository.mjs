import crypto from "node:crypto";
import { getPool } from "./client.mjs";
import {
  DEFAULT_LEGAL_POLICIES,
  getDefaultPolicyBySlug,
  isValidLegalPolicySlug,
} from "../lib/legalPolicies.mjs";

function formatDateOnly(val) {
  if (!val) return "";
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  return String(val).slice(0, 10);
}

function mapPolicyRow(row) {
  return {
    slug: row.slug,
    title: row.title,
    eyebrow: row.eyebrow,
    summary: row.summary,
    version: row.version,
    effectiveDate: formatDateOnly(row.effective_date),
    lastUpdated: formatDateOnly(row.last_updated),
    sections: Array.isArray(row.sections_json) ? row.sections_json : [],
    published: Boolean(row.published),
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : null,
  };
}

function isMissingRelationError(err) {
  return err?.code === "42P01";
}

export async function listPublishedPolicies() {
  const pool = getPool();
  if (!pool) return DEFAULT_LEGAL_POLICIES;

  try {
    const { rows } = await pool.query(
      `SELECT slug, title, eyebrow, summary, version, effective_date, last_updated,
              sections_json, published, updated_at
       FROM public.legal_policies
       WHERE published = TRUE
       ORDER BY CASE slug
         WHEN 'privacy-policy' THEN 1
         WHEN 'terms-and-conditions' THEN 2
         WHEN 'refund-and-cancellation-policy' THEN 3
         WHEN 'delivery-policy' THEN 4
         WHEN 'cookie-policy' THEN 5
         ELSE 6
       END`
    );
    if (rows.length === 0) return DEFAULT_LEGAL_POLICIES;
    return rows.map(mapPolicyRow);
  } catch (err) {
    if (isMissingRelationError(err)) return DEFAULT_LEGAL_POLICIES;
    throw err;
  }
}

export async function getPublishedPolicy(slug) {
  if (!isValidLegalPolicySlug(slug)) return null;
  const pool = getPool();
  if (!pool) return getDefaultPolicyBySlug(slug);

  try {
    const { rows } = await pool.query(
      `SELECT slug, title, eyebrow, summary, version, effective_date, last_updated,
              sections_json, published, updated_at
       FROM public.legal_policies
       WHERE slug = $1 AND published = TRUE`,
      [slug]
    );
    if (rows.length === 0) return getDefaultPolicyBySlug(slug);
    return mapPolicyRow(rows[0]);
  } catch (err) {
    if (isMissingRelationError(err)) return getDefaultPolicyBySlug(slug);
    throw err;
  }
}

export async function listPoliciesWithHistory() {
  const pool = getPool();
  if (!pool) {
    return DEFAULT_LEGAL_POLICIES.map((p) => ({ ...p, versions: [] }));
  }

  try {
    const [policiesRes, versionsRes] = await Promise.all([
      pool.query(
        `SELECT slug, title, eyebrow, summary, version, effective_date, last_updated,
                sections_json, published, updated_at
         FROM public.legal_policies
         ORDER BY slug ASC`
      ),
      pool.query(
        `SELECT id, policy_slug, version, title, summary, effective_date, last_updated,
                change_note, published_by, published_at
         FROM public.legal_policy_versions
         ORDER BY published_at DESC`
      ),
    ]);

    const versionsBySlug = new Map();
    for (const v of versionsRes.rows) {
      const list = versionsBySlug.get(v.policy_slug) ?? [];
      list.push({
        id: v.id,
        version: v.version,
        title: v.title,
        effectiveDate: formatDateOnly(v.effective_date),
        lastUpdated: formatDateOnly(v.last_updated),
        changeNote: v.change_note ?? null,
        publishedBy: v.published_by ?? null,
        publishedAt: v.published_at ? new Date(v.published_at).toISOString() : null,
      });
      versionsBySlug.set(v.policy_slug, list);
    }

    return policiesRes.rows.map((row) => ({
      ...mapPolicyRow(row),
      versions: versionsBySlug.get(row.slug) ?? [],
    }));
  } catch (err) {
    if (isMissingRelationError(err)) {
      return DEFAULT_LEGAL_POLICIES.map((p) => ({ ...p, versions: [] }));
    }
    throw err;
  }
}

export async function publishPolicyVersion({
  slug,
  version,
  title,
  eyebrow,
  summary,
  effectiveDate,
  lastUpdated,
  sections,
  changeNote,
  published = true,
  actorId = null,
}) {
  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query(
      `INSERT INTO public.legal_policies (
         slug, title, eyebrow, summary, version, effective_date, last_updated,
         sections_json, published, updated_by, updated_at
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,NOW())
       ON CONFLICT (slug) DO UPDATE SET
         title = EXCLUDED.title,
         eyebrow = EXCLUDED.eyebrow,
         summary = EXCLUDED.summary,
         version = EXCLUDED.version,
         effective_date = EXCLUDED.effective_date,
         last_updated = EXCLUDED.last_updated,
         sections_json = EXCLUDED.sections_json,
         published = EXCLUDED.published,
         updated_by = EXCLUDED.updated_by,
         updated_at = NOW()
       RETURNING slug, title, eyebrow, summary, version, effective_date, last_updated,
                 sections_json, published, updated_at`,
      [
        slug,
        title,
        eyebrow,
        summary,
        version,
        effectiveDate,
        lastUpdated,
        JSON.stringify(sections),
        published,
        actorId,
      ]
    );

    const versionId = `lpv_${crypto.randomBytes(8).toString("hex")}`;
    await client.query(
      `INSERT INTO public.legal_policy_versions (
         id, policy_slug, version, title, summary, effective_date, last_updated,
         sections_json, change_note, published_by
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10)`,
      [
        versionId,
        slug,
        version,
        title,
        summary,
        effectiveDate,
        lastUpdated,
        JSON.stringify(sections),
        changeNote ?? null,
        actorId,
      ]
    );

    await client.query("COMMIT");
    return mapPolicyRow(rows[0]);
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Records customer acceptance of active policies using the authoritative
 * server-side version (never trusting a client-supplied version string).
 * Gracefully skips if migration 030 has not been applied yet.
 */
export async function recordPolicyAcceptances({
  customerId,
  policySlugs,
  context,
  orderId = null,
}) {
  if (!customerId || !Array.isArray(policySlugs) || policySlugs.length === 0) {
    return { recorded: 0 };
  }
  const uniqueSlugs = [...new Set(policySlugs.filter(isValidLegalPolicySlug))];
  if (uniqueSlugs.length === 0) return { recorded: 0 };

  const pool = getPool();
  if (!pool) return { recorded: 0 };

  try {
    const { rows } = await pool.query(
      `SELECT slug, version FROM public.legal_policies WHERE slug = ANY($1::text[]) AND published = TRUE`,
      [uniqueSlugs]
    );
    const versionBySlug = new Map(rows.map((r) => [r.slug, r.version]));

    let recorded = 0;
    for (const slug of uniqueSlugs) {
      const version = versionBySlug.get(slug);
      if (!version) continue;
      const id = `pa_${crypto.randomBytes(8).toString("hex")}`;
      await pool.query(
        `INSERT INTO public.policy_acceptances (
           id, customer_id, policy_slug, policy_version, context, order_id
         ) VALUES ($1,$2,$3,$4,$5,$6)`,
        [id, customerId, slug, version, context, orderId]
      );
      recorded += 1;
    }
    return { recorded };
  } catch (err) {
    if (isMissingRelationError(err) || err?.code === "23503") {
      return { recorded: 0 };
    }
    throw err;
  }
}

export async function listCustomerPolicyAcceptances(customerId) {
  const pool = getPool();
  if (!pool || !customerId) return [];

  try {
    const { rows } = await pool.query(
      `SELECT id, policy_slug, policy_version, context, order_id, accepted_at
       FROM public.policy_acceptances
       WHERE customer_id = $1
       ORDER BY accepted_at DESC
       LIMIT 100`,
      [customerId]
    );
    return rows.map((r) => ({
      id: r.id,
      policySlug: r.policy_slug,
      policyVersion: r.policy_version,
      context: r.context,
      orderId: r.order_id ?? null,
      acceptedAt: r.accepted_at ? new Date(r.accepted_at).toISOString() : null,
    }));
  } catch (err) {
    if (isMissingRelationError(err)) return [];
    throw err;
  }
}
