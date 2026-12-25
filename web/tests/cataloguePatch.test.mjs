import assert from "node:assert/strict";
import test from "node:test";
import {
  applyCatalogueItemPatches,
  classifyStoreVersionChange,
  maxIsoVersion,
  processStoreSyncUpdate,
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

test("processStoreSyncUpdate rolls back both cursor refs on failed targeted fetch and retries cleanly without broad invalidation", async () => {
  const initialSnapshot = {
    updatedAt: "2026-12-25T00:00:00.000Z",
    versions: baseVersions,
  };
  const nextSnapshot = {
    updatedAt: "2026-12-25T00:05:00.000Z",
    versions: { ...baseVersions, menu: "2026-12-25T00:05:00.000Z" },
    changedItemIds: ["biryani-1"],
  };
  const cursor = {
    lastSnapshot: initialSnapshot,
    lastItemVersion: "2026-12-25T00:00:00.000Z",
  };

  let menuInvalidations = 0;
  let storeInvalidations = 0;
  let branchInvalidations = 0;
  let routeRefreshes = 0;
  let patchCalls = 0;
  const cachedSet = [];
  let attempt = 0;
  const requestedBatches = [];

  const deps = {
    fetchItemsByIds: async (ids) => {
      attempt += 1;
      requestedBatches.push([...ids]);
      if (attempt === 1) {
        throw new Error("Simulated transient network error");
      }
      return {
        items: [{ id: "biryani-1", name: "Dum Biryani", rate: 299 }],
        removedIds: [],
      };
    },
    applyPatch: (items) => {
      patchCalls += items.length;
    },
    setCachedItem: (item) => {
      cachedSet.push(item);
    },
    removeCachedItem: () => {},
    invalidateMenuQueries: () => {
      menuInvalidations += 1;
    },
    invalidateStoreQueries: () => {
      storeInvalidations += 1;
    },
    invalidateBranchQueries: () => {
      branchInvalidations += 1;
    },
    clearPatches: () => {},
    refreshRoute: () => {
      routeRefreshes += 1;
    },
  };

  // Attempt 1 fails: both snapshot & itemVersion MUST roll back, zero broad invalidation
  const first = await processStoreSyncUpdate(cursor, nextSnapshot, deps);
  assert.equal(first.action.type, "patch_items");
  assert.equal(first.rolledBack, true);
  assert.deepEqual(cursor.lastSnapshot, initialSnapshot);
  assert.equal(cursor.lastItemVersion, "2026-12-25T00:00:00.000Z");
  assert.equal(menuInvalidations, 0);
  assert.equal(storeInvalidations, 0);
  assert.equal(branchInvalidations, 0);
  assert.equal(routeRefreshes, 0);
  assert.equal(patchCalls, 0);

  // Attempt 2 retries with rolled-back baseline and succeeds cleanly
  const second = await processStoreSyncUpdate(cursor, nextSnapshot, deps);
  assert.equal(second.action.type, "patch_items");
  assert.equal(second.rolledBack, false);
  assert.deepEqual(cursor.lastSnapshot, nextSnapshot);
  assert.equal(cursor.lastItemVersion, "2026-12-25T00:05:00.000Z");
  assert.deepEqual(requestedBatches, [["biryani-1"], ["biryani-1"]]);
  assert.equal(patchCalls, 1);
  assert.deepEqual(cachedSet, [{ id: "biryani-1", name: "Dum Biryani", rate: 299 }]);
  assert.equal(menuInvalidations, 0);
  assert.equal(storeInvalidations, 0);
  assert.equal(branchInvalidations, 0);
  assert.equal(routeRefreshes, 0);
});

test("maxIsoVersion compares UTC and non-UTC offsets with microsecond precision", () => {
  // Same instant in UTC vs +05:30; non-UTC timestamp has higher microseconds
  assert.equal(
    maxIsoVersion("2026-12-25T00:00:00.123100Z", "2026-12-25T05:30:00.123456+05:30"),
    "2026-12-25T05:30:00.123456+05:30"
  );
  // Reverse order still picks the greater microsecond fraction
  assert.equal(
    maxIsoVersion("2026-12-25T05:30:00.123456+05:30", "2026-12-25T00:00:00.123100Z"),
    "2026-12-25T05:30:00.123456+05:30"
  );
  // Timestamp with no fractional part loses to .000001
  assert.equal(
    maxIsoVersion("2026-12-25T00:00:00Z", "2026-12-25T00:00:00.000001Z"),
    "2026-12-25T00:00:00.000001Z"
  );
  // Malformed values are ignored safely
  assert.equal(maxIsoVersion("not-a-date", "2026-12-25T00:00:00.000Z"), "2026-12-25T00:00:00.000Z");
  assert.equal(maxIsoVersion("bad-a", "bad-b"), null);
});

test("processStoreSyncUpdate does not let an older failed poll overwrite a newer cursor", async () => {
  const initialSnapshot = {
    updatedAt: "2026-12-25T00:00:00.000Z",
    versions: baseVersions,
  };
  const olderSnapshot = {
    updatedAt: "2026-12-25T00:01:00.000Z",
    versions: { ...baseVersions, menu: "2026-12-25T00:01:00.000Z" },
    changedItemIds: ["item-old"],
  };
  const newerSnapshot = {
    updatedAt: "2026-12-25T00:02:00.000Z",
    versions: { ...baseVersions, menu: "2026-12-25T00:02:00.000Z" },
    changedItemIds: ["item-new"],
  };
  const cursor = {
    lastSnapshot: initialSnapshot,
    lastItemVersion: "2026-12-25T00:00:00.000Z",
  };

  let rejectOld;
  const oldFetchPromise = new Promise((_, reject) => {
    rejectOld = reject;
  });

  let applied = 0;
  const commonDeps = {
    applyPatch: () => {
      applied += 1;
    },
    setCachedItem: () => {},
    removeCachedItem: () => {},
    invalidateMenuQueries: () => {},
    invalidateStoreQueries: () => {},
    invalidateBranchQueries: () => {},
    clearPatches: () => {},
    refreshRoute: () => {},
  };

  const olderRun = processStoreSyncUpdate(cursor, olderSnapshot, {
    ...commonDeps,
    fetchItemsByIds: () => oldFetchPromise,
  });

  const newerRun = await processStoreSyncUpdate(cursor, newerSnapshot, {
    ...commonDeps,
    fetchItemsByIds: async () => ({
      items: [{ id: "item-new", name: "New", rate: 199 }],
      removedIds: [],
    }),
  });
  assert.equal(newerRun.rolledBack, false);
  assert.equal(applied, 1);

  rejectOld(new Error("Late failure from older poll"));
  const olderResult = await olderRun;
  assert.equal(olderResult.rolledBack, false);
  assert.deepEqual(cursor.lastSnapshot, newerSnapshot);
  assert.equal(cursor.lastItemVersion, "2026-12-25T00:02:00.000Z");
});
