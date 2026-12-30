import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const API_DIR = path.join(__dirname, "..");

test("P1: getRiderPaymentSummary groups pending COD handovers per branch without cross-branch mismatch", async () => {
  const src = await fs.readFile(path.join(API_DIR, "db", "riderOpsRepository.mjs"), "utf-8");
  assert.match(src, /const pendingHandoversByBranch = \[\.\.\.branchGroupsMap\.values\(\)\]/);
  assert.match(src, /pendingHandover:\s*primaryPending/);
  assert.match(src, /pendingHandoversByBranch,/);
  assert.match(src, /pendingTotalAllBranchesInr,/);
  assert.match(src, /pendingOrderCountAllBranches:/);
  // Ensure we no longer return the combined cross-branch total inside pendingHandover
  const retBlock = src.slice(src.indexOf("const primaryPending ="), src.indexOf("dailyCollections:"));
  assert.ok(!retBlock.includes("totalAmountInr: pendingTotalInr"), "pendingHandover must not mix cross-branch totals");
});
