/**
 * Pure, customer-bound checkout idempotency lifecycle & HTTP conflict classifier.
 * Compatible with api/server.mjs POST /orders (Idempotency-Key <= 128 chars)
 * and api/db/repository.mjs computeOrderFingerprint().
 */

export const CHECKOUT_IDEMPOTENCY_STORAGE_KEY = "mfc_checkout_idempotency_v1";
export const CHECKOUT_IDEMPOTENCY_TTL_MS = 30 * 60_000;
export const CHECKOUT_IDEMPOTENCY_MAX_KEY_LEN = 128;

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

export interface CheckoutIdempotencyItem {
  productId: string;
  variantId?: number | null;
  quantity: number;
  packMultiplier?: number | null;
}

export interface CheckoutIdempotencyInput {
  customerId: string;
  branchId?: string | null;
  fulfillment: string;
  paymentMethod?: string | null;
  dineInSessionId?: string | null;
  dineInTableId?: string | null;
  couponCode?: string | null;
  customerName: string;
  customerPhone: string;
  deliveryAddress?: string | null;
  instructions?: string | null;
  items: ReadonlyArray<CheckoutIdempotencyItem>;
}

export interface StoredCheckoutIdempotency {
  customerId: string;
  signature: string;
  key: string;
  createdAt: number;
}

export type OrderSubmitOutcomeAction =
  | "clear_and_navigate"
  | "rotate_key_and_prompt"
  | "clear_key_account_mismatch"
  | "clear_key_business_conflict"
  | "clear_session_and_key"
  | "keep_key_definitive_reject"
  | "keep_key_unknown_outcome";

export interface ClassifiedOrderSubmitOutcome {
  action: OrderSubmitOutcomeAction;
  clearKey: boolean;
  clearDraft: boolean;
  clearSession: boolean;
  autoRetry: false;
  message?: string;
}

function defaultGenerateKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `mfc-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

/**
 * Computes a deterministic canonical payload signature aligned with the backend
 * computeOrderFingerprint() contract, plus variantId and paymentMethod so client
 * rotates keys defensively if either changes.
 */
export function computeCheckoutSignature(input: CheckoutIdempotencyInput): string {
  const normalizedItems = [...input.items]
    .map((item) => ({
      productId: String(item.productId || ""),
      variantId:
        item.variantId !== undefined && item.variantId !== null
          ? Number(item.variantId)
          : null,
      quantity: Number(item.quantity),
      packMultiplier:
        item.packMultiplier !== undefined && item.packMultiplier !== null
          ? Number(item.packMultiplier)
          : 1,
    }))
    .sort(
      (a, b) =>
        a.productId.localeCompare(b.productId) ||
        a.packMultiplier - b.packMultiplier ||
        (a.variantId ?? -1) - (b.variantId ?? -1)
    );

  const customerId = String(input.customerId || "").trim();
  const branchId = String(input.branchId || "").trim();
  const fulfillment = String(input.fulfillment || "").trim();
  const paymentMethod = String(input.paymentMethod || "").trim();
  const dineInSessionId = input.dineInSessionId
    ? String(input.dineInSessionId).trim()
    : "";
  const dineInTableId = input.dineInTableId
    ? String(input.dineInTableId).trim()
    : "";
  const couponCode = input.couponCode
    ? String(input.couponCode).trim().toUpperCase()
    : "";

  return JSON.stringify({
    customerId,
    ...(branchId ? { branchId } : {}),
    fulfillment,
    ...(paymentMethod ? { paymentMethod } : {}),
    ...(dineInSessionId ? { dineInSessionId } : {}),
    ...(dineInTableId ? { dineInTableId } : {}),
    ...(couponCode ? { couponCode } : {}),
    customerName: String(input.customerName || "").trim(),
    customerPhone: String(input.customerPhone || "").replace(/\s+/g, ""),
    deliveryAddress: String(input.deliveryAddress || "").trim(),
    instructions: String(input.instructions || "").trim(),
    items: normalizedItems,
  });
}

export function readStoredCheckoutIdempotency(
  storage: StorageLike | null | undefined
): StoredCheckoutIdempotency | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(CHECKOUT_IDEMPOTENCY_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredCheckoutIdempotency>;
    if (
      typeof parsed?.customerId !== "string" ||
      !parsed.customerId.trim() ||
      typeof parsed?.signature !== "string" ||
      !parsed.signature ||
      typeof parsed?.key !== "string" ||
      !parsed.key.trim() ||
      typeof parsed?.createdAt !== "number" ||
      !Number.isFinite(parsed.createdAt)
    ) {
      return null;
    }
    return {
      customerId: parsed.customerId.trim(),
      signature: parsed.signature,
      key: parsed.key.trim().slice(0, CHECKOUT_IDEMPOTENCY_MAX_KEY_LEN),
      createdAt: parsed.createdAt,
    };
  } catch {
    return null;
  }
}

export function clearStoredCheckoutIdempotency(
  storage: StorageLike | null | undefined
): void {
  if (!storage) return;
  try {
    storage.removeItem(CHECKOUT_IDEMPOTENCY_STORAGE_KEY);
  } catch {
    // Ignore storage restrictions
  }
}

export function resolveCheckoutIdempotencyKey({
  storage,
  input,
  nowMs = Date.now(),
  generateKey = defaultGenerateKey,
  ttlMs = CHECKOUT_IDEMPOTENCY_TTL_MS,
}: {
  storage: StorageLike | null | undefined;
  input: CheckoutIdempotencyInput;
  nowMs?: number;
  generateKey?: () => string;
  ttlMs?: number;
}): { record: StoredCheckoutIdempotency; reused: boolean } {
  const customerId = String(input.customerId || "").trim();
  const signature = computeCheckoutSignature(input);
  const existing = readStoredCheckoutIdempotency(storage);

  const ageMs = existing ? nowMs - existing.createdAt : Infinity;
  const canReuse =
    Boolean(existing) &&
    existing!.customerId === customerId &&
    existing!.signature === signature &&
    ageMs >= 0 &&
    ageMs <= ttlMs;

  if (canReuse && existing) {
    return { record: existing, reused: true };
  }

  const rawKey = generateKey().trim().slice(0, CHECKOUT_IDEMPOTENCY_MAX_KEY_LEN);
  const record: StoredCheckoutIdempotency = {
    customerId,
    signature,
    key: rawKey || defaultGenerateKey().slice(0, CHECKOUT_IDEMPOTENCY_MAX_KEY_LEN),
    createdAt: nowMs,
  };

  if (storage) {
    try {
      storage.setItem(CHECKOUT_IDEMPOTENCY_STORAGE_KEY, JSON.stringify(record));
    } catch {
      // Proceed with in-memory record if sessionStorage is unavailable
    }
  }

  return { record, reused: false };
}

/**
 * Classifies POST /orders outcomes strictly against the existing backend contract.
 * Never triggers automatic resubmission on any error or conflict.
 */
export function classifyOrderSubmitOutcome({
  status,
  payload,
  networkError = false,
  timedOut = false,
}: {
  status?: number;
  payload?: {
    order?: { id?: string } | null;
    code?: string;
    error?: string;
    idempotentReplay?: boolean;
  } | null;
  networkError?: boolean;
  timedOut?: boolean;
}): ClassifiedOrderSubmitOutcome {
  if (timedOut) {
    return {
      action: "keep_key_unknown_outcome",
      clearKey: false,
      clearDraft: false,
      clearSession: false,
      autoRetry: false,
      message:
        "Order confirmation timed out. Your request may still be processing — click Place Order again safely to check without creating a duplicate.",
    };
  }

  if (networkError || typeof status !== "number") {
    return {
      action: "keep_key_unknown_outcome",
      clearKey: false,
      clearDraft: false,
      clearSession: false,
      autoRetry: false,
      message:
        "We couldn't reach MFC right now. Your order may still have gone through — check your connection and retry safely without creating a duplicate.",
    };
  }

  if ((status === 200 || status === 201) && payload?.order?.id) {
    return {
      action: "clear_and_navigate",
      clearKey: true,
      clearDraft: true,
      clearSession: false,
      autoRetry: false,
    };
  }

  if (status >= 200 && status < 300) {
    return {
      action: "keep_key_unknown_outcome",
      clearKey: false,
      clearDraft: false,
      clearSession: false,
      autoRetry: false,
      message:
        "We received an incomplete confirmation from MFC. Please retry safely without creating a duplicate order.",
    };
  }

  if (status === 401) {
    return {
      action: "clear_session_and_key",
      clearKey: true,
      clearDraft: false,
      clearSession: true,
      autoRetry: false,
      message:
        payload?.error || "Your session expired. Please sign in again to place your order.",
    };
  }

  if (status === 409) {
    const code = String(payload?.code || "").trim();
    const errorText = String(payload?.error || "").trim();

    if (code === "IDEMPOTENCY_KEY_CONFLICT") {
      if (/across accounts/i.test(errorText)) {
        return {
          action: "clear_key_account_mismatch",
          clearKey: true,
          clearDraft: false,
          clearSession: false,
          autoRetry: false,
          message:
            "Your account changed during checkout. Please verify your cart and account before submitting again.",
        };
      }
      return {
        action: "rotate_key_and_prompt",
        clearKey: true,
        clearDraft: false,
        clearSession: false,
        autoRetry: false,
        message:
          "Your order details changed since the previous attempt. Please review and click Place Order to submit again.",
      };
    }

    return {
      action: "clear_key_business_conflict",
      clearKey: true,
      clearDraft: false,
      clearSession: false,
      autoRetry: false,
      message:
        errorText ||
        "Some order details are no longer valid. Please review your cart and try again.",
    };
  }

  if (status === 400 || status === 403 || status === 422) {
    return {
      action: "keep_key_definitive_reject",
      clearKey: false,
      clearDraft: false,
      clearSession: false,
      autoRetry: false,
      message:
        payload?.error || "Please review your order details and try again.",
    };
  }

  if (status === 408 || status === 429 || status >= 500) {
    return {
      action: "keep_key_unknown_outcome",
      clearKey: false,
      clearDraft: false,
      clearSession: false,
      autoRetry: false,
      message:
        payload?.error ||
        "MFC couldn't confirm your order right now. Retry safely — your checkout key is preserved to prevent duplicate orders.",
    };
  }

  return {
    action: "keep_key_definitive_reject",
    clearKey: false,
    clearDraft: false,
    clearSession: false,
    autoRetry: false,
    message: payload?.error || "Something went wrong. Please try again.",
  };
}
