import { getApiBase } from "@/lib/env";
import { canPlaceDineInOrder, type DineInTableResolution } from "@/lib/dineIn";
import { buildQrCheckoutHref } from "@/lib/safeRedirect";

export type QrDineInState =
  | { status: "none" }
  | {
      status: "valid";
      table: DineInTableResolution;
      sessionId: string;
      checkoutHref: string;
    }
  | {
      status: "invalid";
      code: string;
      error: string;
    };

export async function resolveQrDineInContext(
  rawBranchCode?: string | null,
  rawTableCode?: string | null
): Promise<QrDineInState> {
  const branchCode = (rawBranchCode || "").trim();
  const tableCode = (rawTableCode || "").trim();

  if (!tableCode && !branchCode) {
    return { status: "none" };
  }
  if (tableCode && !branchCode) {
    return {
      status: "invalid",
      code: "MISSING_BRANCH",
      error:
        "This QR link is missing its branch reference. Please re-scan the QR code at your table.",
    };
  }
  if (!tableCode) {
    return { status: "none" };
  }

  const apiBase = getApiBase();
  if (!apiBase) {
    return {
      status: "invalid",
      code: "API_NOT_CONFIGURED",
      error: "We could not verify your table right now. Please ask staff for assistance.",
    };
  }

  try {
    const res = await fetch(
      `${apiBase}/branches/${encodeURIComponent(branchCode)}/tables/${encodeURIComponent(tableCode)}/session`,
      {
        cache: "no-store",
        signal: AbortSignal.timeout(5_000),
      }
    );
    const data = (await res.json().catch(() => ({}))) as
      | DineInTableResolution
      | { code?: string; error?: string };

    if (!res.ok) {
      return {
        status: "invalid",
        code: ("code" in data && data.code) || "TABLE_NOT_FOUND",
        error:
          ("error" in data && data.error) ||
          "This dining table could not be verified. Please ask staff for assistance.",
      };
    }

    const table = data as DineInTableResolution;
    const eligibility = canPlaceDineInOrder(table);
    if (!eligibility.ok) {
      return {
        status: "invalid",
        code: eligibility.code,
        error: eligibility.error,
      };
    }

    return {
      status: "valid",
      table,
      sessionId: eligibility.sessionId,
      checkoutHref: buildQrCheckoutHref(eligibility.branchId, table.tableCode),
    };
  } catch {
    return {
      status: "invalid",
      code: "LOOKUP_FAILED",
      error: "Unable to verify your dining table right now. Please retry or ask staff.",
    };
  }
}
