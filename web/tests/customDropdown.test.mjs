import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_SRC = path.join(__dirname, "..", "src");

async function walkTsx(dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await walkTsx(full)));
    } else if (entry.name.endsWith(".tsx")) {
      files.push(full);
    }
  }
  return files;
}

test("CustomDropdown replaces all native select elements across customer web", async () => {
  const files = await walkTsx(WEB_SRC);
  const offenders = [];
  for (const file of files) {
    const src = await fs.readFile(file, "utf8");
    if (/<select\b/.test(src)) {
      offenders.push(path.relative(WEB_SRC, file));
    }
  }
  assert.deepEqual(offenders, [], `Unexpected native <select> in: ${offenders.join(", ")}`);
});

test("CustomDropdown exposes accessible combobox/listbox keyboard semantics", async () => {
  const src = await fs.readFile(
    path.join(WEB_SRC, "components", "ui", "CustomDropdown.tsx"),
    "utf8"
  );
  assert.match(src, /role="combobox"/);
  assert.match(src, /role="listbox"/);
  assert.match(src, /role="option"/);
  assert.match(src, /aria-activedescendant/);
  assert.match(src, /Escape/);
  assert.match(src, /ArrowDown/);
  assert.match(src, /ArrowUp/);
  assert.match(src, /motion-reduce:transition-none/);
});
