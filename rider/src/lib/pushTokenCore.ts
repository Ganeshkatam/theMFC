export const PUSH_TOKEN_KEY = "mfc_rider_fcm_token";
export const PUSH_PENDING_REGISTER_KEY = "mfc_rider_fcm_pending_register";
export const PUSH_PENDING_CLEANUP_KEY = "mfc_rider_fcm_pending_cleanup";

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface PendingRegisterEntry {
  token: string;
  platform: string;
}

export interface PushActionResult {
  ok: boolean;
  error?: string;
  pendingCleanup?: boolean;
  pendingRegister?: boolean;
}

export type RiderFetchFn = <T>(path: string, init?: RequestInit) => Promise<T>;

export function getSavedPushToken(storage: StorageLike | null): string {
  try {
    return storage?.getItem(PUSH_TOKEN_KEY) || "";
  } catch {
    return "";
  }
}

function savePushToken(token: string | null, storage: StorageLike | null) {
  try {
    if (token) storage?.setItem(PUSH_TOKEN_KEY, token);
    else storage?.removeItem(PUSH_TOKEN_KEY);
  } catch {}
}

export function getPendingRegister(storage: StorageLike | null): PendingRegisterEntry | null {
  try {
    const raw = storage?.getItem(PUSH_PENDING_REGISTER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingRegisterEntry>;
    if (typeof parsed.token === "string" && parsed.token.length > 0) {
      return { token: parsed.token, platform: String(parsed.platform || "android") };
    }
    return null;
  } catch {
    return null;
  }
}

function savePendingRegister(entry: PendingRegisterEntry | null, storage: StorageLike | null) {
  try {
    if (entry) storage?.setItem(PUSH_PENDING_REGISTER_KEY, JSON.stringify(entry));
    else storage?.removeItem(PUSH_PENDING_REGISTER_KEY);
  } catch {}
}

export function getPendingCleanups(storage: StorageLike | null): string[] {
  try {
    const raw = storage?.getItem(PUSH_PENDING_CLEANUP_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((t): t is string => typeof t === "string" && t.length > 0)
      : [];
  } catch {
    return [];
  }
}

function setPendingCleanups(tokens: string[], storage: StorageLike | null) {
  try {
    const unique = [...new Set(tokens.filter(Boolean))];
    if (unique.length === 0) storage?.removeItem(PUSH_PENDING_CLEANUP_KEY);
    else storage?.setItem(PUSH_PENDING_CLEANUP_KEY, JSON.stringify(unique));
  } catch {}
}

/**
 * Registers token with the API FIRST, and persists locally ONLY after confirmed success (NEW-002).
 */
export async function syncRiderPushTokenWithApi(
  token: string,
  platform: string,
  fetchFn: RiderFetchFn,
  storage: StorageLike | null
): Promise<PushActionResult> {
  const cleanToken = String(token || "").trim();
  if (!cleanToken) return { ok: false, error: "Empty push token." };

  try {
    const resp = await fetchFn<{ ok?: boolean }>("/rider/me/push-token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: cleanToken, platform }),
    });
    if (resp && resp.ok === false) {
      savePendingRegister({ token: cleanToken, platform }, storage);
      return { ok: false, pendingRegister: true, error: "API declined push token." };
    }
    savePushToken(cleanToken, storage);
    savePendingRegister(null, storage);
    setPendingCleanups(
      getPendingCleanups(storage).filter((t) => t !== cleanToken),
      storage
    );
    return { ok: true };
  } catch (err) {
    savePendingRegister({ token: cleanToken, platform }, storage);
    return {
      ok: false,
      pendingRegister: true,
      error: err instanceof Error ? err.message : "Failed to register push token.",
    };
  }
}

/**
 * Deactivates the rider token server-side BEFORE clearing local storage (NEW-001).
 */
export async function unregisterRiderPushTokenWithApi(
  fetchFn: RiderFetchFn,
  storage: StorageLike | null
): Promise<PushActionResult> {
  const token = getSavedPushToken(storage) || getPendingRegister(storage)?.token || "";
  savePendingRegister(null, storage);
  if (!token) return { ok: true };

  try {
    const resp = await fetchFn<{ ok?: boolean }>("/rider/me/push-token", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    });
    if (resp && resp.ok === false) {
      setPendingCleanups([...getPendingCleanups(storage), token], storage);
      return { ok: false, pendingCleanup: true, error: "Server failed to deactivate push token." };
    }
    savePushToken(null, storage);
    setPendingCleanups(
      getPendingCleanups(storage).filter((t) => t !== token),
      storage
    );
    return { ok: true };
  } catch (err) {
    setPendingCleanups([...getPendingCleanups(storage), token], storage);
    return {
      ok: false,
      pendingCleanup: true,
      error: err instanceof Error ? err.message : "Network error deactivating push token.",
    };
  }
}

export async function flushPendingRiderPushCleanupsWithApi(
  fetchFn: RiderFetchFn,
  storage: StorageLike | null
): Promise<{ cleared: number; remaining: number }> {
  const pending = getPendingCleanups(storage);
  if (pending.length === 0) return { cleared: 0, remaining: 0 };

  const activeToken = getSavedPushToken(storage);
  const stillPending: string[] = [];
  let cleared = 0;

  for (const token of pending) {
    try {
      const resp = await fetchFn<{ ok?: boolean }>("/rider/me/push-token", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      if (resp && resp.ok === false) {
        stillPending.push(token);
      } else {
        cleared += 1;
        if (activeToken === token) savePushToken(null, storage);
      }
    } catch {
      stillPending.push(token);
    }
  }

  setPendingCleanups(stillPending, storage);
  return { cleared, remaining: stillPending.length };
}
