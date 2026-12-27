import assert from "node:assert/strict";
import test from "node:test";
import {
  sanitizeGalleryImageForAdmin,
  sanitizeGalleryImageForPublic,
  validateCreateGalleryPayload,
  validateGalleryImageUrl,
  validateReorderGalleryPayload,
  validateUpdateGalleryPayload,
} from "../lib/galleryPolicy.mjs";

const SUPABASE_ORIGIN = "https://iufrorvgbxundoxeoome.supabase.co";

test("validateGalleryImageUrl allows gallery bucket, /media/gallery proxy URLs, and safe /images/ paths only", () => {
  const gallery = validateGalleryImageUrl(
    `${SUPABASE_ORIGIN}/storage/v1/object/public/gallery/biryani-room-123.webp`,
    { supabaseOrigin: SUPABASE_ORIGIN }
  );
  assert.equal(gallery.ok, true);
  assert.equal(gallery.storageObjectPath, "biryani-room-123.webp");

  const proxyAbs = validateGalleryImageUrl(
    "https://api.mfc.grkone.in/media/gallery/dining-hall-1.webp",
    { supabaseOrigin: SUPABASE_ORIGIN, apiOrigin: "https://api.mfc.grkone.in" }
  );
  assert.equal(proxyAbs.ok, true);
  assert.equal(
    proxyAbs.imageUrl,
    `${SUPABASE_ORIGIN}/storage/v1/object/public/gallery/dining-hall-1.webp`
  );
  assert.equal(proxyAbs.storageObjectPath, "dining-hall-1.webp");

  const proxyRel = validateGalleryImageUrl("/media/gallery/dining-hall-2.webp", {
    supabaseOrigin: SUPABASE_ORIGIN,
  });
  assert.equal(proxyRel.ok, true);
  assert.equal(proxyRel.storageObjectPath, "dining-hall-2.webp");

  const wrongBucketProxy = validateGalleryImageUrl("/media/branches/a.webp", {
    supabaseOrigin: SUPABASE_ORIGIN,
  });
  assert.equal(wrongBucketProxy.ok, false);

  const local = validateGalleryImageUrl("/images/verified/dining-hall.jpg", {
    supabaseOrigin: SUPABASE_ORIGIN,
  });
  assert.equal(local.ok, true);
  assert.equal(local.storageObjectPath, null);
});

test("validateGalleryImageUrl rejects arbitrary external URLs, http, data URIs, javascript, query strings, and traversal", () => {
  const bad = [
    "",
    "https://evil.example.com/photo.jpg",
    "http://iufrorvgbxundoxeoome.supabase.co/storage/v1/object/public/gallery/a.webp",
    "data:image/png;base64,iVBORw0KGgo=",
    "javascript:alert(1)",
    `${SUPABASE_ORIGIN}/storage/v1/object/public/other-bucket/a.webp`,
    `${SUPABASE_ORIGIN}/storage/v1/object/public/menu-images/a.webp`,
    `${SUPABASE_ORIGIN}/storage/v1/object/public/branches/a.webp`,
    `${SUPABASE_ORIGIN}/storage/v1/object/public/gallery/../secret.webp`,
    `${SUPABASE_ORIGIN}/storage/v1/object/public/gallery/a.webp?token=1`,
    `${SUPABASE_ORIGIN}/storage/v1/object/public/gallery/a.svg`,
    "/images/../secret.png",
    "/other/photo.png",
  ];

  for (const url of bad) {
    const res = validateGalleryImageUrl(url, { supabaseOrigin: SUPABASE_ORIGIN });
    assert.equal(res.ok, false, `Expected rejection for: ${url}`);
  }
});

test("validateCreateGalleryPayload validates metadata and applies safe defaults", () => {
  const ok = validateCreateGalleryPayload(
    {
      imageUrl: `${SUPABASE_ORIGIN}/storage/v1/object/public/gallery/mfc-table.webp`,
      altText: "  MFC dining area  ",
      caption: "",
      categoryGroup: "DINING",
      sortOrder: 2,
    },
    { supabaseOrigin: SUPABASE_ORIGIN }
  );
  assert.equal(ok.ok, true);
  assert.equal(ok.value.altText, "MFC dining area");
  assert.equal(ok.value.caption, null);
  assert.equal(ok.value.categoryGroup, "dining");
  assert.equal(ok.value.sortOrder, 2);
  assert.equal(ok.value.isActive, true);

  const missingAlt = validateCreateGalleryPayload(
    {
      imageUrl: `${SUPABASE_ORIGIN}/storage/v1/object/public/gallery/mfc-table.webp`,
      altText: "hi",
    },
    { supabaseOrigin: SUPABASE_ORIGIN }
  );
  assert.equal(missingAlt.ok, false);

  const badGroup = validateCreateGalleryPayload(
    {
      imageUrl: `${SUPABASE_ORIGIN}/storage/v1/object/public/gallery/mfc-table.webp`,
      altText: "Valid alt description",
      categoryGroup: "bakery",
    },
    { supabaseOrigin: SUPABASE_ORIGIN }
  );
  assert.equal(badGroup.ok, false);

  const badOrder = validateCreateGalleryPayload(
    {
      imageUrl: `${SUPABASE_ORIGIN}/storage/v1/object/public/gallery/mfc-table.webp`,
      altText: "Valid alt description",
      sortOrder: -1,
    },
    { supabaseOrigin: SUPABASE_ORIGIN }
  );
  assert.equal(badOrder.ok, false);
});

test("validateUpdateGalleryPayload requires valid fields and rejects empty patch", () => {
  assert.equal(validateUpdateGalleryPayload({}).ok, false);
  assert.equal(validateUpdateGalleryPayload({ isActive: "yes" }).ok, false);

  const res = validateUpdateGalleryPayload({ isActive: false, caption: "Evening service" });
  assert.equal(res.ok, true);
  assert.deepEqual(res.value, { isActive: false, caption: "Evening service" });
});

test("validateReorderGalleryPayload enforces non-empty unique IDs", () => {
  assert.equal(validateReorderGalleryPayload({}).ok, false);
  assert.equal(validateReorderGalleryPayload({ orderedIds: [] }).ok, false);
  assert.equal(validateReorderGalleryPayload({ orderedIds: ["gal_1", "gal_1"] }).ok, false);
  assert.equal(validateReorderGalleryPayload({ orderedIds: ["gal_1", "../bad"] }).ok, false);

  const ok = validateReorderGalleryPayload({ orderedIds: ["gal_2", "gal_1"] });
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.orderedIds, ["gal_2", "gal_1"]);
});

test("sanitizeGalleryImageForPublic hides inactive rows and internal fields", () => {
  assert.equal(
    sanitizeGalleryImageForPublic({
      id: "gal_1",
      image_url: `${SUPABASE_ORIGIN}/storage/v1/object/public/menu-images/a.webp`,
      alt_text: "Hidden photo",
      is_active: false,
    }),
    null
  );

  const pub = sanitizeGalleryImageForPublic({
    id: "gal_2",
    image_url: `${SUPABASE_ORIGIN}/storage/v1/object/public/menu-images/b.webp`,
    storage_object_path: "b.webp",
    alt_text: "MFC kitchen pass",
    caption: "Evening prep",
    category_group: "kitchen",
    sort_order: 1,
    is_active: true,
    created_by: "user_owner",
    updated_at: new Date("2026-12-25T10:00:00.000Z"),
  });
  assert.equal(pub.id, "gal_2");
  assert.equal(pub.storageObjectPath, undefined);
  assert.equal(pub.createdBy, undefined);
  assert.equal(pub.updatedAt, "2026-12-25T10:00:00.000Z");

  const adm = sanitizeGalleryImageForAdmin({
    id: "gal_2",
    image_url: `${SUPABASE_ORIGIN}/storage/v1/object/public/menu-images/b.webp`,
    storage_object_path: "b.webp",
    alt_text: "MFC kitchen pass",
    is_active: false,
    created_by: "user_owner",
  });
  assert.equal(adm.isActive, false);
  assert.equal(adm.storageObjectPath, "b.webp");
  assert.equal(adm.createdBy, "user_owner");
});
