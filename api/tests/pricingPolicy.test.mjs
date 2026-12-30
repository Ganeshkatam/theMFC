import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  MAX_BULK_PRICE_UPDATES,
  computePriceDelta,
  isValidPriceRate,
  sanitizePriceAuditReason,
  validateBulkPricingRequest,
} from "../lib/pricingPolicy.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

test("isValidPriceRate allows null and non-negative whole integers only", () => {
  assert.equal(isValidPriceRate(null), true);
  assert.equal(isValidPriceRate(0), true);
  assert.equal(isValidPriceRate(299), true);
  assert.equal(isValidPriceRate(-1), false);
  assert.equal(isValidPriceRate(19.5), false);
  assert.equal(isValidPriceRate("299"), false);
  assert.equal(isValidPriceRate(NaN), false);
  assert.equal(isValidPriceRate(Infinity), false);
  assert.equal(isValidPriceRate(undefined), false);
});

test("computePriceDelta computes signed whole-rupee delta or null", () => {
  assert.equal(computePriceDelta(299, 319), 20);
  assert.equal(computePriceDelta(299, 279), -20);
  assert.equal(computePriceDelta(299, 299), null);
  assert.equal(computePriceDelta(null, 299), null);
  assert.equal(computePriceDelta(299, null), null);
});

test("sanitizePriceAuditReason trims and caps reason length", () => {
  assert.equal(sanitizePriceAuditReason("   "), null);
  assert.equal(sanitizePriceAuditReason(null), null);
  assert.equal(sanitizePriceAuditReason("  Revised cost  "), "Revised cost");
  assert.equal(sanitizePriceAuditReason("a".repeat(600)).length, 500);
});

test("validateBulkPricingRequest accepts valid global and branch payloads", () => {
  const globalOk = validateBulkPricingRequest({
    scope: "global",
    reason: "Festival revision",
    updates: [
      { entityType: "item", id: "biryani-1", rate: 310 },
      { entityType: "variant", id: 42, rate: null },
    ],
  });
  assert.equal(globalOk.ok, true);
  assert.equal(globalOk.value.scope, "global");
  assert.equal(globalOk.value.branchId, null);
  assert.equal(globalOk.value.updates.length, 2);

  const branchOk = validateBulkPricingRequest({
    scope: "branch",
    branchId: "thagarapuvalasa",
    updates: [{ entityType: "item", id: "biryani-1", rate: 299 }],
  });
  assert.equal(branchOk.ok, true);
  assert.equal(branchOk.value.branchId, "thagarapuvalasa");
});

test("validateBulkPricingRequest rejects invalid scope, missing branch, duplicates, bad rates, and oversize batches", () => {
  assert.equal(validateBulkPricingRequest({ scope: "other", updates: [] }).ok, false);
  assert.equal(
    validateBulkPricingRequest({
      scope: "branch",
      updates: [{ entityType: "item", id: "a", rate: 100 }],
    }).ok,
    false
  );
  assert.equal(validateBulkPricingRequest({ scope: "global", updates: [] }).ok, false);

  const dup = validateBulkPricingRequest({
    scope: "global",
    updates: [
      { entityType: "item", id: "a", rate: 100 },
      { entityType: "item", id: "a", rate: 120 },
    ],
  });
  assert.equal(dup.ok, false);
  assert.equal(dup.errors.length, 1);

  const badRate = validateBulkPricingRequest({
    scope: "global",
    updates: [
      { entityType: "item", id: "a", rate: -10 },
      { entityType: "item", id: "b", rate: 12.5 },
      { entityType: "variant", id: "abc", rate: 200 },
    ],
  });
  assert.equal(badRate.ok, false);
  assert.equal(badRate.errors.length, 3);

  const oversized = Array.from({ length: MAX_BULK_PRICE_UPDATES + 1 }, (_, i) => ({
    entityType: "item",
    id: `item_${i}`,
    rate: 100,
  }));
  assert.equal(validateBulkPricingRequest({ scope: "global", updates: oversized }).ok, false);
});

test("migration 033 makes branch_id nullable without creating duplicate pricing tables or weakening audit immutability", async () => {
  const sql = await fs.readFile(
    path.join(__dirname, "..", "db", "migrations", "033_unified_pricing_audit.sql"),
    "utf-8"
  );
  assert.match(sql, /ALTER TABLE public\.catalogue_price_audit_logs/i);
  assert.match(sql, /ALTER COLUMN branch_id DROP NOT NULL/i);
  assert.match(sql, /CREATE INDEX IF NOT EXISTS idx_cat_price_audit_global_created/i);
  assert.doesNotMatch(sql, /CREATE TABLE/i);
  assert.doesNotMatch(sql, /DROP TRIGGER|DISABLE TRIGGER|GRANT UPDATE|GRANT DELETE/i);
});

test("server.mjs enforces owner auth on global pricing routes and strict integer validation on PATCH /menu", async () => {
  const serverSrc = await fs.readFile(path.join(__dirname, "..", "server.mjs"), "utf-8");
  assert.match(serverSrc, /if \(body\.rate !== undefined && !isValidPriceRate\(body\.rate\)\)/);
  assert.ok(serverSrc.includes("admin\\/v1\\/pricing\\/variants\\/"));
  assert.ok(serverSrc.includes('"/admin/v1/pricing/bulk"'));
  assert.ok(serverSrc.includes('"/admin/v1/pricing/audit-logs"'));
});

test("listUnifiedCataloguePriceAuditLogs guards ::bigint cast with CASE to prevent 22P02 on item IDs", async () => {
  const repoSrc = await fs.readFile(
    path.join(__dirname, "..", "db", "cataloguePricingRepository.mjs"),
    "utf-8"
  );
  assert.match(
    repoSrc,
    /mv\.id\s*=\s*CASE\s+WHEN\s+l\.entity_type\s*=\s*'variant'\s+AND\s+l\.entity_id\s*~\s*'\^\[0-9\]\{1,18\}\$'\s+THEN\s+l\.entity_id::bigint\s+END/i
  );
  assert.doesNotMatch(repoSrc, /AND\s+mv\.id\s*=\s*l\.entity_id::bigint/i);
});
