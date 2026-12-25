import assert from "node:assert/strict";
import test from "node:test";
import {
  applyCatalogueItemPatches,
  classifyStoreVersionChange,
} from "../src/lib/cataloguePatchCore.ts";

const baseVersions = {
  brand: "2026-12-25T00:00:00.000Z",
  branches: "2026-12-25T00:00:00.000Z",
  offers: "2026-12-25T00:00:00.000Z",
  menu: "2026-12-25T00:00:00.000Z",
  overrides: "2026-12-25T00:00:00.000Z",
};

test("Unchanged store version produces noop", () => {
  const prev = { updatedAt: "2026-12-25T00:00:00.000Z", versions: baseVersions };
  const next = { updatedAt: "2026-12-25T00:00:00.000Z", versions: baseVersions };
  assert.deepEqual(classifyStoreVersionChange(prev, next), { type: "noop" });
});

test("Single menu item update triggers targeted patch_items (no structural refresh)", () => {
  const prev = { updatedAt: "2026-12-25T00:00:00.000Z", versions: baseVersions };
  const next = {
    updatedAt: "2026-12-25T00:05:00.000Z",
    versions: { ...baseVersions, menu: "2026-12-25T00:05:00.000Z" },
    changedItemIds: ["chicken-dum-biryani"],
  };
  assert.deepEqual(classifyStoreVersionChange(prev, next), {
    type: "patch_items",
    itemIds: ["chicken-dum-biryani"],
  });
});

test("Branch override update triggers targeted patch_items", () => {
  const prev = { updatedAt: "2026-12-25T00:00:00.000Z", versions: baseVersions };
  const next = {
    updatedAt: "2026-12-25T00:06:00.000Z",
    versions: { ...baseVersions, overrides: "2026-12-25T00:06:00.000Z" },
    changedItemIds: ["paneer-butter-masala"],
  };
  assert.deepEqual(classifyStoreVersionChange(prev, next), {
    type: "patch_items",
    itemIds: ["paneer-butter-masala"],
  });
});

test("Bulk menu update (>20 IDs) falls back to menu_refresh without invalidating branches", () => {
  const prev = { updatedAt: "2026-12-25T00:00:00.000Z", versions: baseVersions };
  const next = {
    updatedAt: "2026-12-25T00:10:00.000Z",
    versions: { ...baseVersions, menu: "2026-12-25T00:10:00.000Z" },
    changedItemIds: Array.from({ length: 25 }, (_, i) => `item-${i}`),
  };
  assert.deepEqual(classifyStoreVersionChange(prev, next), { type: "menu_refresh" });
});

test("Brand or branch change triggers scoped structural_refresh", () => {
  const prev = { updatedAt: "2026-12-25T00:00:00.000Z", versions: baseVersions };
  const branchChange = {
    updatedAt: "2026-12-25T00:12:00.000Z",
    versions: { ...baseVersions, branches: "2026-12-25T00:12:00.000Z" },
  };
  assert.deepEqual(classifyStoreVersionChange(prev, branchChange), {
    type: "structural_refresh",
    invalidateStore: false,
    invalidateBranches: true,
  });

  const offerChange = {
    updatedAt: "2026-12-25T00:13:00.000Z",
    versions: { ...baseVersions, offers: "2026-12-25T00:13:00.000Z" },
  };
  assert.deepEqual(classifyStoreVersionChange(prev, offerChange), {
    type: "structural_refresh",
    invalidateStore: true,
    invalidateBranches: false,
  });
});

test("applyCatalogueItemPatches patches, appends, removes, and preserves identity on noop", () => {
  const initial = [
    { id: "a", name: "A", rate: 100 },
    { id: "b", name: "B", rate: 200 },
    { id: "c", name: "C", rate: 300 },
  ];

  // Noop keeps exact array reference
  assert.equal(applyCatalogueItemPatches(initial, {}, {}), initial);

  const patched = applyCatalogueItemPatches(
    initial,
    {
      b: { id: "b", name: "B", rate: 240 },
      d: { id: "d", name: "D", rate: 150 },
    },
    { c: true }
  );

  assert.deepEqual(patched, [
    { id: "a", name: "A", rate: 100 },
    { id: "b", name: "B", rate: 240 },
    { id: "d", name: "D", rate: 150 },
  ]);
});
