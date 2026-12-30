import assert from "node:assert/strict";
import test from "node:test";
import { sanitizeMediaUrlsDeep, toFrontendMediaUrl } from "../src/lib/mediaUrl.ts";

test("toFrontendMediaUrl masks Supabase and backend API media URLs to same-origin /media/", () => {
  assert.equal(
    toFrontendMediaUrl(
      "https://iufrorvgbxundoxeoome.supabase.co/storage/v1/object/public/branches/thagarapuvalasa.webp?v=2"
    ),
    "/media/branches/thagarapuvalasa.webp?v=2"
  );
  assert.equal(
    toFrontendMediaUrl("https://api.mfc.grkone.in/media/menu/biryani-1.webp"),
    "/media/menu/biryani-1.webp"
  );
  assert.equal(
    toFrontendMediaUrl("http://localhost:4000/media/categories/curries.webp"),
    "/media/categories/curries.webp"
  );
  assert.equal(toFrontendMediaUrl("/media/gallery/hall-1.webp"), "/media/gallery/hall-1.webp");
  assert.equal(toFrontendMediaUrl("/images/categories/biryani.webp"), "/images/categories/biryani.webp");
});

test("toFrontendMediaUrl blocks unexpected supabase hosts, bad buckets, and traversal", () => {
  assert.equal(
    toFrontendMediaUrl("https://evil.supabase.co/storage/v1/object/public/secret/file.png"),
    ""
  );
  assert.equal(
    toFrontendMediaUrl("https://iufrorvgbxundoxeoome.supabase.co/storage/v1/object/sign/menu/a.webp?token=123"),
    ""
  );
  assert.equal(toFrontendMediaUrl("/media/../secret.webp"), "");
  assert.equal(toFrontendMediaUrl("/media/unknown/a.webp"), "");
  assert.equal(toFrontendMediaUrl("/media/menu/a.webp?token=1"), "");
  assert.equal(toFrontendMediaUrl("//evil.example.com/a.webp"), "");
  assert.equal(toFrontendMediaUrl("/arbitrary/path.webp"), "");
  assert.equal(toFrontendMediaUrl("/images/categories/biryani.webp"), "/images/categories/biryani.webp");
});

test("sanitizeMediaUrlsDeep removes every exposed storage URL from nested payloads", () => {
  const input = {
    branches: [
      {
        id: "sangivalasa",
        imageUrl: "https://iufrorvgbxundoxeoome.supabase.co/storage/v1/object/public/branches/mfc-sangivalasa-1.png",
      },
    ],
    menu: [
      {
        id: "m1",
        imageUrl: "https://api.mfc.grkone.in/media/menu/biryani.webp",
      },
    ],
    staticImg: "/images/hero.webp",
  };
  const output = sanitizeMediaUrlsDeep(input);
  const serialized = JSON.stringify(output);
  assert.equal(serialized.includes("supabase.co"), false);
  assert.equal(serialized.includes("api.mfc.grkone.in"), false);
  assert.equal(output.branches[0].imageUrl, "/media/branches/mfc-sangivalasa-1.png");
  assert.equal(output.menu[0].imageUrl, "/media/menu/biryani.webp");
  assert.equal(output.staticImg, "/images/hero.webp");
});
