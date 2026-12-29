import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import {
  MAX_RAW_UPLOAD_BYTES,
  MAX_STORED_WEBP_BYTES,
  optimizeImageToWebp,
} from "../lib/imageOptimizer.mjs";

test("optimizeImageToWebp converts PNG and JPEG buffers to WebP without upscaling small images", async () => {
  const pngBuf = await sharp({
    create: { width: 640, height: 480, channels: 4, background: { r: 234, g: 88, b: 12, alpha: 1 } },
  })
    .png()
    .toBuffer();

  const outPng = await optimizeImageToWebp(pngBuf);
  assert.equal(outPng.contentType, "image/webp");
  assert.equal(outPng.ext, "webp");
  assert.equal(outPng.width, 640);
  assert.equal(outPng.height, 480);
  const metaPng = await sharp(outPng.buffer).metadata();
  assert.equal(metaPng.format, "webp");

  const jpgBuf = await sharp({
    create: { width: 800, height: 600, channels: 3, background: { r: 36, g: 19, b: 9 } },
  })
    .jpeg({ quality: 92 })
    .toBuffer();

  const outJpg = await optimizeImageToWebp(jpgBuf);
  assert.equal(outJpg.contentType, "image/webp");
  assert.equal(outJpg.width, 800);
  assert.equal(outJpg.height, 600);
  const metaJpg = await sharp(outJpg.buffer).metadata();
  assert.equal(metaJpg.format, "webp");
});

test("optimizeImageToWebp downscales oversized images preserving aspect ratio and rejects invalid inputs", async () => {
  const bigPng = await sharp({
    create: { width: 3200, height: 2400, channels: 3, background: { r: 200, g: 120, b: 40 } },
  })
    .png()
    .toBuffer();

  const out = await optimizeImageToWebp(bigPng);
  assert.equal(out.contentType, "image/webp");
  assert.equal(out.width, 1200);
  assert.equal(out.height, 900);
  assert.equal(MAX_STORED_WEBP_BYTES, 300 * 1024);
  assert.ok(out.outputBytes <= MAX_STORED_WEBP_BYTES);

  await assert.rejects(
    () => optimizeImageToWebp(Buffer.alloc(0)),
    (err) => err?.code === "INVALID_IMAGE"
  );
  await assert.rejects(
    () => optimizeImageToWebp(Buffer.from("not an image")),
    (err) => err?.code === "INVALID_IMAGE"
  );
  await assert.rejects(
    () => optimizeImageToWebp(Buffer.alloc(MAX_RAW_UPLOAD_BYTES + 1)),
    (err) => err?.code === "IMAGE_TOO_LARGE"
  );
});
