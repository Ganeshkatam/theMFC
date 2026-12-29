/**
 * Server-side image normalization & WebP optimization for Admin media uploads.
 *
 * Accepts valid raster uploads (WebP, PNG, JPEG), auto-orients EXIF metadata,
 * bounds dimensions without upscaling or cropping, and converts every stored
 * object to WebP with adaptive quality step-down so large originals succeed
 * cleanly instead of being stored raw or rejected at small size caps.
 */
import sharp from "sharp";

export const MAX_RAW_UPLOAD_BYTES = 20 * 1024 * 1024;
export const MAX_STORED_WEBP_BYTES = 300 * 1024;
export const MAX_UPLOAD_REQUEST_BODY_BYTES = 30 * 1024 * 1024;

const COMPRESSION_LADDER = Object.freeze([
  { maxDim: 1200, quality: 78, effort: 6 },
  { maxDim: 1024, quality: 70, effort: 6 },
  { maxDim: 900, quality: 62, effort: 6 },
  { maxDim: 800, quality: 54, effort: 6 },
  { maxDim: 720, quality: 46, effort: 6 },
]);

export async function optimizeImageToWebp(
  inputBuffer,
  {
    maxRawBytes = MAX_RAW_UPLOAD_BYTES,
    maxOutputBytes = MAX_STORED_WEBP_BYTES,
  } = {}
) {
  if (!Buffer.isBuffer(inputBuffer) || inputBuffer.length === 0) {
    const err = new Error("Image file is empty.");
    err.code = "INVALID_IMAGE";
    throw err;
  }
  if (inputBuffer.length > maxRawBytes) {
    const mb = Math.round(maxRawBytes / (1024 * 1024));
    const err = new Error(`Image file exceeds the ${mb} MB safety limit.`);
    err.code = "IMAGE_TOO_LARGE";
    throw err;
  }

  let metadata;
  try {
    metadata = await sharp(inputBuffer, { limitInputPixels: 64_000_000 }).metadata();
  } catch {
    const err = new Error("Uploaded file is not a valid image.");
    err.code = "INVALID_IMAGE";
    throw err;
  }

  if (!metadata?.format || !["webp", "png", "jpeg", "jpg"].includes(metadata.format)) {
    const err = new Error("Only WebP, PNG, and JPEG images are supported.");
    err.code = "UNSUPPORTED_IMAGE_FORMAT";
    throw err;
  }

  let lastResult = null;
  for (const step of COMPRESSION_LADDER) {
    const { data, info } = await sharp(inputBuffer, {
      limitInputPixels: 64_000_000,
    })
      .rotate()
      .resize({
        width: step.maxDim,
        height: step.maxDim,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: step.quality, effort: step.effort })
      .toBuffer({ resolveWithObject: true });

    lastResult = {
      buffer: data,
      contentType: "image/webp",
      ext: "webp",
      width: info.width,
      height: info.height,
      inputBytes: inputBuffer.length,
      outputBytes: data.length,
      quality: step.quality,
      inputFormat: metadata.format,
    };

    if (data.length <= maxOutputBytes) {
      return lastResult;
    }
  }

  return lastResult;
}
