import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  buildGalleryHomepageSlots,
  isSafeGalleryImageUrl,
  listAvailableGalleryGroups,
  normalizeGalleryImages,
} from "../src/lib/galleryCore.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_ROOT = path.join(__dirname, "..");

const SUPA_BASE = "https://iufrorvgbxundoxeoome.supabase.co/storage/v1/object/public/menu-images";

function makeImg(idx, overrides = {}) {
  return {
    id: `gal_${idx}`,
    imageUrl: `${SUPA_BASE}/photo-${idx}.webp`,
    altText: `Verified MFC photo ${idx}`,
    caption: idx % 2 === 0 ? `Caption ${idx}` : null,
    categoryGroup: idx % 2 === 0 ? "dining" : "food",
    sortOrder: idx,
    updatedAt: null,
    ...overrides,
  };
}

test("isSafeGalleryImageUrl blocks unsafe URLs and accepts safe HTTPS /images/ paths", () => {
  assert.equal(isSafeGalleryImageUrl(`${SUPA_BASE}/a.webp`), true);
  assert.equal(isSafeGalleryImageUrl("/images/verified/hall.jpg"), true);
  assert.equal(isSafeGalleryImageUrl("/media/gallery/hall-1.webp"), true);
  assert.equal(isSafeGalleryImageUrl("https://api.mfc.grkone.in/media/gallery/hall-1.webp"), true);
  assert.equal(isSafeGalleryImageUrl("/media/../secret.webp"), false);
  assert.equal(isSafeGalleryImageUrl("http://example.com/a.webp"), false);
  assert.equal(isSafeGalleryImageUrl("javascript:alert(1)"), false);
  assert.equal(isSafeGalleryImageUrl("data:image/png;base64,abc"), false);
  assert.equal(isSafeGalleryImageUrl("/images/../secret.webp"), false);
  assert.equal(isSafeGalleryImageUrl(`${SUPA_BASE}/a.webp?foo=1`), false);
});

test("normalizeGalleryImages filters invalid records, deduplicates, sorts by sortOrder, and handles missing optional metadata", () => {
  const result = normalizeGalleryImages([
    makeImg(3, { sortOrder: 10 }),
    makeImg(1, { sortOrder: 1, caption: undefined, categoryGroup: undefined }),
    makeImg(1, { sortOrder: 0 }), // duplicate id dropped
    { id: "bad_url", imageUrl: "javascript:void(0)", altText: "Invalid URL" },
    { id: "bad_alt", imageUrl: `${SUPA_BASE}/ok.webp`, altText: "x" },
    makeImg(2, { sortOrder: 5 }),
  ]);

  assert.deepEqual(
    result.map((r) => r.id),
    ["gal_1", "gal_2", "gal_3"]
  );
  assert.equal(result[0].caption, null);
  assert.equal(result[0].categoryGroup, "general");
});

test("buildGalleryHomepageSlots adapts cleanly for 0, 1, 2, 3, 4, and 7 images with zero blank slots", () => {
  assert.deepEqual(buildGalleryHomepageSlots([]), {
    primary: [],
    secondary: [],
    overflowCount: 0,
  });

  const one = buildGalleryHomepageSlots(normalizeGalleryImages([makeImg(1)]));
  assert.equal(one.primary.length, 1);
  assert.equal(one.secondary.length, 0);
  assert.equal(one.overflowCount, 0);

  const two = buildGalleryHomepageSlots(normalizeGalleryImages([makeImg(1), makeImg(2)]));
  assert.equal(two.primary.length, 2);
  assert.equal(two.secondary.length, 0);
  assert.equal(two.overflowCount, 0);

  const five = buildGalleryHomepageSlots(
    normalizeGalleryImages([1, 2, 3, 4, 5].map((i) => makeImg(i)))
  );
  assert.equal(five.primary.length, 2);
  assert.equal(five.secondary.length, 3);
  assert.equal(five.overflowCount, 0);

  const seven = buildGalleryHomepageSlots(
    normalizeGalleryImages([1, 2, 3, 4, 5, 6, 7].map((i) => makeImg(i)))
  );
  assert.equal(seven.primary.length, 2);
  assert.equal(seven.secondary.length, 3);
  assert.equal(seven.overflowCount, 2);
});

test("listAvailableGalleryGroups returns canonical ordered unique groups", () => {
  const imgs = normalizeGalleryImages([
    makeImg(1, { categoryGroup: "kitchen" }),
    makeImg(2, { categoryGroup: "food" }),
    makeImg(3, { categoryGroup: "kitchen" }),
  ]);
  assert.deepEqual(listAvailableGalleryGroups(imgs), ["food", "kitchen"]);
});

test("FoodGallerySection and GalleryLightbox contain zero hardcoded images, pricing, cart, or forbidden terms", async () => {
  const sectionSrc = await fs.readFile(
    path.join(WEB_ROOT, "src", "components", "home", "FoodGallerySection.tsx"),
    "utf-8"
  );
  const lightboxSrc = await fs.readFile(
    path.join(WEB_ROOT, "src", "components", "gallery", "GalleryLightbox.tsx"),
    "utf-8"
  );

  // Zero hardcoded local food image arrays
  assert.equal(/GALLERY_ITEMS/.test(sectionSrc), false);
  assert.equal(/\/images\/hero-spread|\/images\/categories\//.test(sectionSrc), false);
  assert.equal(/experience-dining/.test(sectionSrc), false);

  // Zero commerce/promo clutter in gallery
  assert.equal(/Add to Cart|useCart|activeOffer|sellingPrice|₹/.test(sectionSrc), false);
  assert.equal(/catering|sweets|bakery|namkeen|mocktail|cake/i.test(sectionSrc), false);

  // Real destination route & next/image
  assert.ok(sectionSrc.includes('href="/gallery"'));
  assert.ok(sectionSrc.includes('from "next/image"'));

  // Accessible native modal dialog lightbox
  assert.ok(lightboxSrc.includes("<dialog"));
  assert.ok(lightboxSrc.includes("showModal()"));
  assert.ok(lightboxSrc.includes('closedby: "any"'));
  assert.ok(lightboxSrc.includes("ArrowLeft"));
  assert.ok(lightboxSrc.includes("ArrowRight"));
});
