import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  isSafeCategoryImageUrl,
  isValidCategoryId,
  slugifyCategoryId,
} from "../db/categoryRepository.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const API_ROOT = path.join(__dirname, "..");

test("categoryRepository validates slugs and image URLs strictly", () => {
  assert.equal(slugifyCategoryId("Signature Biryani!"), "signature-biryani");
  assert.equal(slugifyCategoryId("  Roti & Naans  "), "roti-naans");
  assert.equal(isValidCategoryId("biryani"), true);
  assert.equal(isValidCategoryId("signature-biryani"), true);
  assert.equal(isValidCategoryId("A"), false);
  assert.equal(isValidCategoryId("../etc"), false);
  assert.equal(isValidCategoryId("BAD_UPPER"), false);

  assert.equal(isSafeCategoryImageUrl(""), true);
  assert.equal(isSafeCategoryImageUrl("/images/categories/biryani.webp"), true);
  assert.equal(isSafeCategoryImageUrl("https://cdn.example.com/cat.webp"), true);
  assert.equal(isSafeCategoryImageUrl("http://insecure.example.com/cat.webp"), false);
  assert.equal(isSafeCategoryImageUrl("javascript:alert(1)"), false);
  assert.equal(isSafeCategoryImageUrl("/images/../secret.env"), false);
});

test("server exposes owner-only category CRUD with cache invalidation and safe delete", async () => {
  const serverSrc = await fs.readFile(path.join(API_ROOT, "server.mjs"), "utf-8");
  const repoSrc = await fs.readFile(
    path.join(API_ROOT, "db/categoryRepository.mjs"),
    "utf-8"
  );

  for (const needle of [
    'pathname === "/admin/categories"',
    'pathname === "/admin/categories/reorder"',
    "CATEGORY_CREATED",
    "CATEGORY_UPDATED",
    "CATEGORIES_REORDERED",
    "CATEGORY_DELETED",
    "deleteSupabaseStorageObjectIfUnreferenced",
    "publicCache.invalidateCategory",
  ]) {
    assert.ok(serverSrc.includes(needle), `server.mjs missing ${needle}`);
  }

  assert.ok(repoSrc.includes("CATEGORY_IN_USE"));
  assert.ok(repoSrc.includes("bumpStoreVersion"));
});
