import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_SRC = path.resolve(__dirname, "..", "src");

function readSrc(rel) {
  return fs.readFileSync(path.join(WEB_SRC, rel), "utf8");
}

function walkFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkFiles(full));
    } else if (/\.(ts|tsx|css)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

test("Phase 4: homepage categories and chef combos are database-driven with no hardcoded lists", () => {
  const catsSrc = readSrc("components/home/RestaurantCategoriesSection.tsx");
  assert.equal(catsSrc.includes("BENTO_TOP_CARDS"), false);
  assert.equal(catsSrc.includes("BENTO_BOTTOM_CARDS"), false);
  assert.equal(catsSrc.includes("isSpotlight"), true);
  assert.equal(catsSrc.includes("sortOrder"), true);

  const combosSrc = readSrc("components/home/ChefCombosSection.tsx");
  const showcaseCoreSrc = readSrc("lib/chefShowcaseCore.ts");
  assert.equal(combosSrc.includes("COMBO_IDS"), false);
  assert.equal(/bucket\|combo\|family\|khazana\|platter/i.test(combosSrc), false);
  assert.equal(showcaseCoreSrc.includes("isChefCombo"), true);
  assert.equal(showcaseCoreSrc.includes("comboSortOrder"), true);
});

test("Phase 4: no maroon aliases or hardcoded #4A0E14 remain in web/src", () => {
  const globalsCss = readSrc("app/globals.css");
  assert.equal(globalsCss.includes("--color-maroon"), false);

  const offenders = [];
  for (const file of walkFiles(WEB_SRC)) {
    const text = fs.readFileSync(file, "utf8");
    if (/maroon|#4A0E14|#35090E|#360A0E|#5C121A/i.test(text)) {
      offenders.push(path.relative(WEB_SRC, file));
    }
  }
  assert.deepEqual(offenders, []);
});

test("Phase 4: OrderTrackingClient stops polling at terminal order states", () => {
  const trackingSrc = readSrc("app/orders/[orderId]/OrderTrackingClient.tsx");
  const progressSrc = readSrc("lib/orderProgress.ts");
  assert.equal(progressSrc.includes("DELIVERED_STATUSES"), true);
  assert.equal(progressSrc.includes("CANCELLED_STATUSES"), true);
  assert.equal(progressSrc.includes("COMPLETED"), true);
  assert.equal(progressSrc.includes("REJECTED"), true);
  assert.equal(trackingSrc.includes("isTerminalStatus"), true);
  assert.equal(trackingSrc.includes("resolveOrderPollDelayMs"), true);
  assert.equal(trackingSrc.includes("clearPollTimer()"), true);
});

test("Phase 4: AccountClient removes unused branchName and /manager supports server redirect", () => {
  const accountSrc = readSrc("app/account/AccountClient.tsx");
  assert.equal(accountSrc.includes("branchName"), false);

  const managerSrc = readSrc("app/manager/page.tsx");
  assert.equal(managerSrc.includes("redirect("), true);
  assert.equal(managerSrc.includes("NEXT_PUBLIC_ADMIN_URL"), true);
});
