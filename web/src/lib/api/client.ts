import type { z } from "zod";
import { getApiBase } from "@/lib/env";
import { sanitizeMediaUrlsDeep } from "@/lib/mediaUrl";
import { type ApiError, toUserFriendlyError } from "./errors";

export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: ApiError };

export async function apiFetch<T>(
  path: string,
  schema: z.ZodType<T>,
  options?: RequestInit & { timeoutMs?: number }
): Promise<ApiResult<T>> {
  const base = getApiBase();
  if (!base) {
    return {
      ok: false,
      error: {
        code: "API_NOT_CONFIGURED",
        message: toUserFriendlyError("API_NOT_CONFIGURED"),
      },
    };
  }

  const timeoutMs = options?.timeoutMs ?? 8000;
  const url = `${base}${path.startsWith("/") ? path : `/${path}`}`;

  try {
    const hasRevalidate = Boolean(
      options && "next" in options && options.next && options.next.revalidate !== undefined
    );
    const res = await fetch(url, {
      ...options,
      ...(hasRevalidate ? {} : { cache: options?.cache ?? "no-store" }),
      signal: options?.signal ?? AbortSignal.timeout(timeoutMs),
    });

    if (!res.ok) {
      const code =
        res.status === 401 || res.status === 403
          ? "UNAUTHORIZED"
          : res.status === 404
            ? "NOT_FOUND"
            : "SERVER_ERROR";
      return {
        ok: false,
        error: {
          code,
          status: res.status,
          message: toUserFriendlyError(code),
        },
      };
    }

    const json: unknown = sanitizeMediaUrlsDeep(await res.json());
    const parsed = schema.safeParse(json);
    if (!parsed.success) {
      return {
        ok: false,
        error: {
          code: "VALIDATION_ERROR",
          message: toUserFriendlyError("VALIDATION_ERROR"),
        },
      };
    }

    return { ok: true, data: parsed.data };
  } catch (err) {
    const isTimeout =
      err instanceof Error &&
      (err.name === "TimeoutError" || err.name === "AbortError");
    const code = isTimeout ? "TIMEOUT" : "NETWORK_ERROR";
    return {
      ok: false,
      error: {
        code,
        message: toUserFriendlyError(code),
      },
    };
  }
}
