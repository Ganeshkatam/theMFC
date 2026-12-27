import { NextRequest, NextResponse } from "next/server";

const ALLOWED_BUCKETS = new Set(["menu", "categories", "gallery", "branches"]);
const OBJECT_NAME_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,120}\.(?:webp|png|jpe?g)$/i;
const CACHE_CONTROL = "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400";
const MAX_MEDIA_BYTES = 10 * 1024 * 1024;

function createBoundedStream(source: ReadableStream<Uint8Array>, maxBytes: number): ReadableStream<Uint8Array> {
  let bytesRead = 0;
  const reader = source.getReader();
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      const { done, value } = await reader.read();
      if (done) {
        controller.close();
        return;
      }
      bytesRead += value.byteLength;
      if (bytesRead > maxBytes) {
        await reader.cancel("Media response exceeded size limit").catch(() => {});
        controller.error(new Error("Media response exceeded size limit."));
        return;
      }
      controller.enqueue(value);
    },
    async cancel(reason) {
      await reader.cancel(reason).catch(() => {});
    },
  });
}

function getServerApiBase(): string {
  const raw =
    process.env.MFC_API_URL?.trim() ||
    process.env.NEXT_PUBLIC_MFC_API_URL?.trim() ||
    "https://api.mfc.grkone.in";
  return raw.replace(/\/+$/, "");
}

function isValidTarget(bucket: string, file: string): boolean {
  return (
    ALLOWED_BUCKETS.has(bucket) &&
    file.length > 0 &&
    !file.includes("/") &&
    !file.includes("..") &&
    OBJECT_NAME_RE.test(file)
  );
}

function fallbackMime(file: string): string {
  const ext = file.split(".").pop()?.toLowerCase();
  if (ext === "png") return "image/png";
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  return "image/webp";
}

async function handleMediaRequest(
  req: NextRequest,
  context: { params: Promise<{ bucket: string; file: string }> },
  isHead: boolean
): Promise<NextResponse> {
  const { bucket, file } = await context.params;
  if (!isValidTarget(bucket, file)) {
    return NextResponse.json({ error: "Invalid media path." }, { status: 400 });
  }

  const upstreamUrl = `${getServerApiBase()}/media/${bucket}/${encodeURIComponent(file)}`;
  const headers: Record<string, string> = {};
  const ifNoneMatch = req.headers.get("if-none-match");
  if (ifNoneMatch) headers["If-None-Match"] = ifNoneMatch;

  const timeoutSignal = AbortSignal.timeout(10000);
  const upstreamSignal =
    typeof AbortSignal.any === "function"
      ? AbortSignal.any([req.signal, timeoutSignal])
      : req.signal.aborted
        ? req.signal
        : timeoutSignal;

  let upstreamRes: Response;
  try {
    upstreamRes = await fetch(upstreamUrl, {
      method: isHead ? "HEAD" : "GET",
      headers,
      signal: upstreamSignal,
    });
  } catch {
    if (req.signal.aborted) {
      return new NextResponse(null, { status: 499 });
    }
    return NextResponse.json({ error: "Media unavailable." }, { status: 502 });
  }

  if (upstreamRes.status === 304) {
    const etag = upstreamRes.headers.get("etag");
    return new NextResponse(null, {
      status: 304,
      headers: {
        "Cache-Control": CACHE_CONTROL,
        "X-Content-Type-Options": "nosniff",
        ...(etag ? { ETag: etag } : {}),
      },
    });
  }

  if (upstreamRes.status === 404 || upstreamRes.status === 400) {
    return NextResponse.json({ error: "Media not found." }, { status: 404 });
  }
  if (!upstreamRes.ok) {
    return NextResponse.json({ error: "Media unavailable." }, { status: 502 });
  }

  const rawType = String(upstreamRes.headers.get("content-type") || "")
    .split(";")[0]
    .trim()
    .toLowerCase();
  const contentType =
    rawType === "image/webp" || rawType === "image/png" || rawType === "image/jpeg"
      ? rawType
      : fallbackMime(file);
  const etag = upstreamRes.headers.get("etag");
  const outHeaders: Record<string, string> = {
    "Content-Type": contentType,
    "Cache-Control": CACHE_CONTROL,
    "X-Content-Type-Options": "nosniff",
    ...(etag ? { ETag: etag } : {}),
  };

  const contentLengthHeader = upstreamRes.headers.get("content-length");
  if (contentLengthHeader && /^\d+$/.test(contentLengthHeader)) {
    const declaredBytes = Number(contentLengthHeader);
    if (declaredBytes > MAX_MEDIA_BYTES) {
      await upstreamRes.body?.cancel().catch(() => {});
      return NextResponse.json({ error: "Media object exceeds size limit." }, { status: 413 });
    }
    outHeaders["Content-Length"] = contentLengthHeader;
  }

  if (isHead) {
    return new NextResponse(null, { status: 200, headers: outHeaders });
  }

  if (!upstreamRes.body) {
    return NextResponse.json({ error: "Media unavailable." }, { status: 502 });
  }

  return new NextResponse(createBoundedStream(upstreamRes.body, MAX_MEDIA_BYTES), {
    status: 200,
    headers: outHeaders,
  });
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ bucket: string; file: string }> }
) {
  return handleMediaRequest(req, context, false);
}

export async function HEAD(
  req: NextRequest,
  context: { params: Promise<{ bucket: string; file: string }> }
) {
  return handleMediaRequest(req, context, true);
}
