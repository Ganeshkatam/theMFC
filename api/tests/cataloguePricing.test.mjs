import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  resolveEffectiveItem,
  resolveEffectiveLinePrice,
} from "../lib/pricingEngine.mjs";
import {
  evaluateBranchAuthorization,
  hasPermission,
} from "../lib/permissions.mjs";
import { computeOrderFingerprint } from "../db/repository.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const BASE_SWEET = {
  id: "motichoor-laddu",
  name: "Motichoor Laddu",
  category: "sweets",
  floor: "ground",
  dietary: "veg",
  rate: 560,
  unit: "per kg",
  available: true,
  variants: [
    { id: 101, label: "250 g", shortLabel: "250g", multiplier: 0.25, available: true },
    { id: 102, label: "500 g", shortLabel: "500g", multiplier: 0.5, available: true, overrideRate: 290 },
    { id: 103, label: "1 kg", shortLabel: "1kg", multiplier: 1, available: true },
  ],
};

test("B3.5: global price resolution with no branch overrides", () => {
  const effective = resolveEffectiveItem({ item: BASE_SWEET });
  assert.equal(effective.rate, 560);
  assert.equal(effective.globalRate, 560);
  assert.equal(effective.available, true);
  assert.equal(effective.visible, true);
  assert.equal(effective.priceSource, "global-item-rate");

  const line250 = resolveEffectiveLinePrice({ item: BASE_SWEET, packMultiplier: 0.25 });
  assert.equal(line250.ok, true);
  assert.equal(line250.unitRate, 140);
  assert.equal(line250.unit, "250 g");
  assert.equal(line250.priceSource, "global-item-rate");

  // Global variant override (500g = 290 instead of 280)
  const line500 = resolveEffectiveLinePrice({ item: BASE_SWEET, packMultiplier: 0.5 });
  assert.equal(line500.ok, true);
  assert.equal(line500.unitRate, 290);
  assert.equal(line500.priceSource, "global-variant-override");

  const line1kg = resolveEffectiveLinePrice({ item: BASE_SWEET });
  assert.equal(line1kg.ok, true);
  assert.equal(line1kg.unitRate, 560);
  assert.equal(line1kg.unit, "1 kg");
});

test("B3.2 & B3.3: branch item override and branch variant override precedence", () => {
  const itemOverride = { overrideRate: 600, available: null, visible: true };
  const variantOverridesById = new Map([
    ["101", { variantId: 101, overrideRate: 165, available: null }],
    ["103", { variantId: 103, overrideRate: 585, available: null }],
  ]);

  const effective = resolveEffectiveItem({
    item: BASE_SWEET,
    itemOverride,
    variantOverridesById,
  });

  // Base item uses branch item override
  assert.equal(effective.rate, 600);
  assert.equal(effective.globalRate, 560);
  assert.equal(effective.priceSource, "branch-item-override");

  // 250g: branch variant override (165) beats branch item × 0.25 (150)
  const p250 = resolveEffectiveLinePrice({
    item: BASE_SWEET,
    itemOverride,
    variantOverridesById,
    packMultiplier: 0.25,
  });
  assert.equal(p250.ok, true);
  assert.equal(p250.unitRate, 165);
  assert.equal(p250.priceSource, "branch-variant-override");

  // 500g: global variant override (290) beats branch item × 0.5 (300)
  const p500 = resolveEffectiveLinePrice({
    item: BASE_SWEET,
    itemOverride,
    variantOverridesById,
    packMultiplier: 0.5,
  });
  assert.equal(p500.ok, true);
  assert.equal(p500.unitRate, 290);
  assert.equal(p500.priceSource, "global-variant-override");

  // 1kg default (packMultiplier omitted): explicit 1× branch variant override (585) beats branch item (600)
  const p1kg = resolveEffectiveLinePrice({
    item: BASE_SWEET,
    itemOverride,
    variantOverridesById,
  });
  assert.equal(p1kg.ok, true);
  assert.equal(p1kg.unitRate, 585);
  assert.equal(p1kg.priceSource, "branch-variant-override");

  // Item without global variant override falls back to branch item × multiplier
  const plainSweet = {
    ...BASE_SWEET,
    variants: [{ id: 201, label: "500 g", shortLabel: "500g", multiplier: 0.5, available: true }],
  };
  const pPlain = resolveEffectiveLinePrice({
    item: plainSweet,
    itemOverride,
    packMultiplier: 0.5,
  });
  assert.equal(pPlain.ok, true);
  assert.equal(pPlain.unitRate, 300);
  assert.equal(pPlain.priceSource, "branch-item-override");
});

test("B3.4: unavailable/hidden items and variants are rejected; global unavailable cannot be bypassed", () => {
  // Global unavailable CANNOT be overridden to true at branch level
  const globalOff = { ...BASE_SWEET, available: false };
  const tryForceOn = resolveEffectiveLinePrice({
    item: globalOff,
    itemOverride: { overrideRate: null, available: true, visible: true },
  });
  assert.equal(tryForceOn.ok, false);
  assert.equal(tryForceOn.status, 409);

  // Branch unavailable rejects even if global available
  const branchOff = resolveEffectiveLinePrice({
    item: BASE_SWEET,
    itemOverride: { overrideRate: null, available: false, visible: true },
  });
  assert.equal(branchOff.ok, false);
  assert.equal(branchOff.status, 409);

  // Hidden item (visible: false) rejects
  const hidden = resolveEffectiveLinePrice({
    item: BASE_SWEET,
    itemOverride: { overrideRate: null, available: true, visible: false },
  });
  assert.equal(hidden.ok, false);
  assert.equal(hidden.status, 409);

  // Single variant unavailable at branch rejects only that variant
  const varOffMap = new Map([["102", { variantId: 102, overrideRate: null, available: false }]]);
  const v500 = resolveEffectiveLinePrice({
    item: BASE_SWEET,
    variantOverridesById: varOffMap,
    packMultiplier: 0.5,
  });
  assert.equal(v500.ok, false);
  assert.equal(v500.status, 409);

  const v250 = resolveEffectiveLinePrice({
    item: BASE_SWEET,
    variantOverridesById: varOffMap,
    packMultiplier: 0.25,
  });
  assert.equal(v250.ok, true);

  // Invalid multiplier returns 400
  const badMult = resolveEffectiveLinePrice({ item: BASE_SWEET, packMultiplier: 9.5 });
  assert.equal(badMult.ok, false);
  assert.equal(badMult.status, 400);
});

test("B3.6: cross-branch override isolation and cart repricing", () => {
  const branchAOverrides = {
    itemOverride: { overrideRate: 620, available: true, visible: true },
    variantOverridesById: new Map(),
  };
  const branchBOverrides = {
    itemOverride: null,
    variantOverridesById: new Map([["101", { variantId: 101, overrideRate: 130, available: true }]]),
  };

  // Same cart item reprices deterministically per branch
  const quoteA = resolveEffectiveLinePrice({
    item: BASE_SWEET,
    ...branchAOverrides,
    packMultiplier: 0.25,
  });
  const quoteB = resolveEffectiveLinePrice({
    item: BASE_SWEET,
    ...branchBOverrides,
    packMultiplier: 0.25,
  });
  assert.equal(quoteA.unitRate, 155); // 620 * 0.25
  assert.equal(quoteB.unitRate, 130); // branch B variant override
  assert.notEqual(quoteA.unitRate, quoteB.unitRate);

  // Unlisted item rate stays null without crashing
  const unlisted = { id: "custom-cake", name: "Custom Cake", rate: null, unit: "custom", available: true };
  const qUnlisted = resolveEffectiveLinePrice({ item: unlisted });
  assert.equal(qUnlisted.ok, true);
  assert.equal(qUnlisted.unitRate, null);
  assert.equal(qUnlisted.priceSource, "unlisted");
});

test("B3 authz: branch_manager manages own branch only; kitchen & handover are read-only; owner allowed", () => {
  // Permission matrix
  assert.equal(hasPermission({ role: "branch_manager", status: "active" }, "catalogue.view"), true);
  assert.equal(hasPermission({ role: "branch_manager", status: "active" }, "catalogue.manage"), true);
  assert.equal(hasPermission({ role: "order_handover_staff", status: "active" }, "catalogue.view"), true);
  assert.equal(hasPermission({ role: "order_handover_staff", status: "active" }, "catalogue.manage"), false);
  assert.equal(hasPermission({ role: "kitchen_staff", status: "active" }, "catalogue.view"), true);
  assert.equal(hasPermission({ role: "kitchen_staff", status: "active" }, "catalogue.manage"), false);

  const mgr = { id: "u_mgr", role: "manager", active: true };
  const mgrMems = [{ branchId: "thagarapuvalasa", role: "branch_manager", status: "active", extraPermissions: [] }];

  assert.equal(
    evaluateBranchAuthorization({
      user: mgr,
      memberships: mgrMems,
      targetBranchId: "thagarapuvalasa",
      requiredPermission: "catalogue.manage",
    }).allowed,
    true
  );
  // Cross-branch write denied
  const crossWrite = evaluateBranchAuthorization({
    user: mgr,
    memberships: mgrMems,
    targetBranchId: "sangivalasa",
    requiredPermission: "catalogue.manage",
  });
  assert.equal(crossWrite.allowed, false);
  assert.equal(crossWrite.status, 403);

  // Kitchen & handover write denied on own branch
  for (const role of ["kitchen_staff", "order_handover_staff"]) {
    const decision = evaluateBranchAuthorization({
      user: { id: `u_${role}`, role: "manager", active: true },
      memberships: [{ branchId: "thagarapuvalasa", role, status: "active", extraPermissions: [] }],
      targetBranchId: "thagarapuvalasa",
      requiredPermission: "catalogue.manage",
    });
    assert.equal(decision.allowed, false);
    assert.equal(decision.status, 403);
  }

  // Owner retains central management access
  assert.equal(
    evaluateBranchAuthorization({
      user: { id: "u_owner", role: "owner", active: true },
      memberships: [],
      targetBranchId: "pydibhimavaram",
      requiredPermission: "catalogue.manage",
    }).allowed,
    true
  );
});

test("B3 schema, concurrency locking, immutable audit, authoritative checkout, and historical snapshot invariants", async () => {
  const schema = await fs.readFile(path.join(__dirname, "..", "db", "schema.sql"), "utf-8");
  const repo = await fs.readFile(
    path.join(__dirname, "..", "db", "cataloguePricingRepository.mjs"),
    "utf-8"
  );
  const storeRepo = await fs.readFile(path.join(__dirname, "..", "db", "repository.mjs"), "utf-8");
  const server = await fs.readFile(path.join(__dirname, "..", "server.mjs"), "utf-8");

  // Additive tables + RLS + unique constraints + immutable trigger
  for (const tbl of [
    "branch_menu_item_overrides",
    "branch_variant_overrides",
    "catalogue_price_audit_logs",
  ]) {
    assert.ok(schema.includes(`CREATE TABLE IF NOT EXISTS ${tbl}`), `Missing table ${tbl}`);
    assert.ok(schema.includes(`ALTER TABLE ${tbl} ENABLE ROW LEVEL SECURITY;`), `RLS missing on ${tbl}`);
  }
  assert.ok(schema.includes("UNIQUE (branch_id, menu_item_id)"));
  assert.ok(schema.includes("UNIQUE (branch_id, variant_id)"));
  assert.ok(schema.includes("prevent_catalogue_audit_mutation"));
  assert.ok(schema.includes("BEFORE UPDATE OR DELETE ON catalogue_price_audit_logs"));

  // Concurrency locking + cache invalidation after COMMIT
  const forUpdateMatches = repo.match(/FOR UPDATE/g) || [];
  assert.ok(forUpdateMatches.length >= 2, "Expected FOR UPDATE locks for both item and variant upserts");
  assert.ok(repo.includes("publicCache.invalidateProduct"));
  assert.ok(repo.includes("publicCache.invalidateBranch"));

  // Repository exposes variant id & available for branch_variant_overrides matching
  assert.ok(storeRepo.includes("SELECT id, menu_item_id, label, short_label, multiplier, override_rate, available, sort_order"));
  assert.ok(storeRepo.includes("id: Number(v.id)"));

  // Historical order snapshots untouched (order_items stores unit_rate, unit, rate_label, line_subtotal)
  assert.ok(storeRepo.includes("INSERT INTO order_items"));
  assert.ok(storeRepo.includes("unit_rate, unit, rate_label, line_subtotal"));

  // Server wires authoritative pricing in both /orders/quote and POST /orders
  assert.ok(server.includes("loadBranchOverrides(branch.id)"));
  assert.ok(server.includes("resolveEffectiveLinePrice("));
  assert.ok(!server.includes("resolveOrderLinePack"));

  // Idempotency fingerprint still deterministic
  const fp1 = computeOrderFingerprint({
    branchId: "thagarapuvalasa",
    fulfillment: "pickup",
    customerName: "Ravi",
    customerPhone: "9876543210",
    items: [{ productId: "motichoor-laddu", quantity: 1 }],
  });
  const fp2 = computeOrderFingerprint({
    branchId: "sangivalasa",
    fulfillment: "pickup",
    customerName: "Ravi",
    customerPhone: "9876543210",
    items: [{ productId: "motichoor-laddu", quantity: 1 }],
  });
  assert.notEqual(fp1, fp2);
});
