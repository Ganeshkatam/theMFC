export const BEFORE_UPDATE_EVENT = "mfc:before-update";
export const CHECKOUT_DRAFT_KEY = "mfc_checkout_draft_v1";
export const CHECKOUT_DRAFT_TTL_MS = 30 * 60_000;
export const SCROLL_RESTORE_KEY = "mfc_update_scroll_y";

export type UpdateStatus = "noop" | "optional" | "required";
export type UpdateReason =
  | "none"
  | "build_mismatch"
  | "api_release_changed"
  | "api_upgrade_required";

export interface DeploymentCheckInput {
  clientBuildId: string;
  serverBuildId?: string | null;
  apiStatus?: number | null;
  apiReleaseId?: string | null;
  initialApiReleaseId: string | null;
}

export interface DeploymentCheckResult {
  status: UpdateStatus;
  reason: UpdateReason;
  nextInitialApiReleaseId: string | null;
}

export function evaluateDeploymentUpdate(
  input: DeploymentCheckInput
): DeploymentCheckResult {
  const {
    clientBuildId,
    serverBuildId,
    apiStatus,
    apiReleaseId,
    initialApiReleaseId,
  } = input;

  if (apiStatus === 426) {
    return {
      status: "required",
      reason: "api_upgrade_required",
      nextInitialApiReleaseId: initialApiReleaseId,
    };
  }

  const isLocalClient = !clientBuildId || clientBuildId.startsWith("local");
  if (!isLocalClient && serverBuildId && serverBuildId !== clientBuildId) {
    return {
      status: "optional",
      reason: "build_mismatch",
      nextInitialApiReleaseId: initialApiReleaseId,
    };
  }

  if (apiReleaseId) {
    if (initialApiReleaseId === null) {
      return {
        status: "noop",
        reason: "none",
        nextInitialApiReleaseId: apiReleaseId,
      };
    }
    if (initialApiReleaseId !== apiReleaseId) {
      return {
        status: "optional",
        reason: "api_release_changed",
        nextInitialApiReleaseId: initialApiReleaseId,
      };
    }
  }

  return {
    status: "noop",
    reason: "none",
    nextInitialApiReleaseId: initialApiReleaseId,
  };
}

export interface CheckoutDraft {
  customerName: string;
  customerPhone: string;
  deliveryAddress: string;
  instructions: string;
  couponInput: string;
  appliedCouponCode: string;
  savedAt: number;
}

function clampString(value: unknown, maxLen: number): string {
  if (typeof value !== "string") return "";
  return value.slice(0, maxLen);
}

/**
 * Serializes ONLY non-sensitive checkout form fields (never tokens, passwords, or payment info).
 */
export function serializeCheckoutDraft(
  draft: Omit<CheckoutDraft, "savedAt">,
  nowMs: number = Date.now()
): string {
  const sanitized: CheckoutDraft = {
    customerName: clampString(draft.customerName, 120),
    customerPhone: clampString(draft.customerPhone, 20),
    deliveryAddress: clampString(draft.deliveryAddress, 500),
    instructions: clampString(draft.instructions, 500),
    couponInput: clampString(draft.couponInput, 40),
    appliedCouponCode: clampString(draft.appliedCouponCode, 40),
    savedAt: nowMs,
  };
  return JSON.stringify(sanitized);
}

export function parseCheckoutDraft(
  raw: string | null,
  nowMs: number = Date.now(),
  ttlMs: number = CHECKOUT_DRAFT_TTL_MS
): CheckoutDraft | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object") return null;
    const savedAt = Number(parsed.savedAt);
    if (!Number.isFinite(savedAt) || savedAt <= 0) return null;
    if (nowMs - savedAt > ttlMs || savedAt > nowMs + 60_000) return null;

    const draft: CheckoutDraft = {
      customerName: clampString(parsed.customerName, 120),
      customerPhone: clampString(parsed.customerPhone, 20),
      deliveryAddress: clampString(parsed.deliveryAddress, 500),
      instructions: clampString(parsed.instructions, 500),
      couponInput: clampString(parsed.couponInput, 40),
      appliedCouponCode: clampString(parsed.appliedCouponCode, 40),
      savedAt,
    };

    const hasAnyValue = Boolean(
      draft.customerName ||
        draft.customerPhone ||
        draft.deliveryAddress ||
        draft.instructions ||
        draft.couponInput ||
        draft.appliedCouponCode
    );
    return hasAnyValue ? draft : null;
  } catch {
    return null;
  }
}

export async function checkDeploymentVersions(params: {
  clientBuildId: string;
  apiBase: string;
  canCallApiVersion: boolean;
  initialApiReleaseId: string | null;
  timeoutMs: number;
  fetchImpl?: typeof fetch;
}): Promise<DeploymentCheckResult> {
  const {
    clientBuildId,
    apiBase,
    canCallApiVersion,
    initialApiReleaseId,
    timeoutMs,
    fetchImpl = fetch,
  } = params;

  const [appSettled, apiSettled] = await Promise.allSettled([
    fetchImpl("/version", {
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    }),
    canCallApiVersion
      ? fetchImpl(`${apiBase}/version`, {
          cache: "no-store",
          headers: { "X-Client-Version": clientBuildId },
          signal: AbortSignal.timeout(timeoutMs),
        })
      : Promise.resolve(null),
  ]);

  let serverBuildId: string | null = null;
  if (appSettled.status === "fulfilled" && appSettled.value.ok) {
    try {
      const appData = (await appSettled.value.json()) as { buildId?: string };
      serverBuildId = appData?.buildId ?? null;
    } catch {
      serverBuildId = null;
    }
  }

  let apiStatus: number | null = null;
  let apiReleaseId: string | null = null;
  if (apiSettled.status === "fulfilled" && apiSettled.value) {
    apiStatus = apiSettled.value.status;
    if (apiSettled.value.ok) {
      try {
        const apiData = (await apiSettled.value.json()) as { releaseId?: string };
        apiReleaseId = apiData?.releaseId ?? null;
      } catch {
        apiReleaseId = null;
      }
    }
  }

  return evaluateDeploymentUpdate({
    clientBuildId,
    serverBuildId,
    apiStatus,
    apiReleaseId,
    initialApiReleaseId,
  });
}

export function canReloadForChunkError(
  lastReloadAtRaw: string | null,
  nowMs: number,
  cooldownMs: number
): boolean {
  const last = Number(lastReloadAtRaw || "0");
  if (!Number.isFinite(last) || last <= 0) return true;
  return nowMs - last >= cooldownMs;
}
