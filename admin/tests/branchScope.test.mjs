import test from "node:test";
import assert from "node:assert/strict";
import {
  formatBranchScopeSubtitle,
  getBranchLabel,
  mergeBranchResults,
  resolveTargetBranchIds,
} from "../src/lib/branchScope.ts";

const branches = [
  { id: "thagarapuvalasa", name: "Thagarapuvalasa (The Primary)", shortName: "Thagarapuvalasa" },
  { id: "sangivalasa", name: "Sangivalasa (NRI Medical Area)", shortName: "Sangivalasa" },
];

test("owner with All branches targets every branch instead of defaulting to first", () => {
  assert.deepEqual(resolveTargetBranchIds(null, branches, null), [
    "thagarapuvalasa",
    "sangivalasa",
  ]);
});

test("explicit selectedBranchId narrows target to that branch", () => {
  assert.deepEqual(resolveTargetBranchIds("sangivalasa", branches, null), [
    "sangivalasa",
  ]);
});

test("scoped staff with null selection only targets permitted branches", () => {
  assert.deepEqual(resolveTargetBranchIds(null, branches, ["sangivalasa"]), [
    "sangivalasa",
  ]);
});

test("subtitle reflects single vs all branches", () => {
  assert.equal(
    formatBranchScopeSubtitle(branches, []),
    "Select a branch in the header"
  );
  assert.equal(
    formatBranchScopeSubtitle(branches, ["sangivalasa"]),
    "Branch: Sangivalasa"
  );
  assert.equal(
    formatBranchScopeSubtitle(branches, ["thagarapuvalasa", "sangivalasa"]),
    "All branches (Thagarapuvalasa · Sangivalasa)"
  );
});

test("getBranchLabel prefers shortName and falls back to branchId", () => {
  assert.equal(getBranchLabel(branches, "thagarapuvalasa"), "Thagarapuvalasa");
  assert.equal(getBranchLabel(branches, "unknown"), "unknown");
});

test("mergeBranchResults preserves fulfilled data and reports partial failures", () => {
  const merged = mergeBranchResults(
    ["thagarapuvalasa", "sangivalasa"],
    [
      { status: "fulfilled", value: [{ id: "1" }] },
      { status: "rejected", reason: new Error("Sangivalasa unavailable") },
    ],
    "Failed"
  );
  assert.deepEqual(merged.items, [{ id: "1" }]);
  assert.deepEqual(merged.failedBranchIds, ["sangivalasa"]);
  assert.equal(merged.firstError, "Sangivalasa unavailable");
});
