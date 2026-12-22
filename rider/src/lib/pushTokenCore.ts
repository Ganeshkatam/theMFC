export const PUSH_TOKEN_KEY = "mfc_rider_fcm_token";
export const PUSH_PENDING_REGISTER_KEY = "mfc_rider_fcm_pending_register";
export const PUSH_PENDING_CLEANUP_KEY = "mfc_rider_fcm_pending_cleanup";

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface StorageReadResult {
  ok: boolean;
  value: string | null;
  error?: string;
}

export interface StorageWriteResult {
  ok: boolean;
  error?: string;
}

export interface PendingRegisterEntry {
  token: string;
  platform: string;
}

export interface PushActionResult {
  ok: boolean;
  serverOk: boolean;
  localPersisted: boolean;
  error?: string;
  storageError?: string;
  pendingCleanup?: boolean;
  pendingRegister?: boolean;
}

export type RiderFetchFn = <T>(path: string, init?: RequestInit) => Promise<T>;

// Per-storage serialized queue lock + per-token mutation epoch to prevent races.
const storageLocks = new WeakMap<object, Promise<unknown>>();
const fallbackLockKey = {};
const tokenEpochs = new Map<string, number>();

function bumpTokenEpoch(token: string): number {
  const next = (tokenEpochs.get(token) || 0) + 1;
  tokenEpochs.set(token, next);
  return next;
}

function getTokenEpoch(token: string): number {
  return tokenEpochs.get(token) || 0;
}

function withStorageLock<T>(storage: StorageLike | null, fn: () => Promise<T>): Promise<T> {
  const key = (storage ?? fallbackLockKey) as object;
  const prev = storageLocks.get(key) ?? Promise.resolve();
  const run = prev.catch(() => undefined).then(fn);
  storageLocks.set(key, run.finally(() => {
    if (storageLocks.get(key) === run) storageLocks.delete(key);
  }));
  return run;
}

function safeGet(storage: StorageLike | null, key: string): StorageReadResult {
  if (!storage) return { ok: false, value: null, error: "Storage unavailable." };
  try {
    return { ok: true, value: storage.getItem(key) };
  } catch (err) {
    return {
      ok: false,
      value: null,
      error: err instanceof Error ? err.message : "Storage read failed.",
    };
  }
}

function safeSet(storage: StorageLike | null, key: string, value: string): StorageWriteResult {
  if (!storage) return { ok: false, error: "Storage unavailable." };
  try {
    storage.setItem(key, value);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Storage write failed.",
    };
  }
}

function safeRemove(storage: StorageLike | null, key: string): StorageWriteResult {
  if (!storage) return { ok: false, error: "Storage unavailable." };
  try {
    storage.removeItem(key);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Storage remove failed.",
    };
  }
}

function isConfirmedOkPayload(payload: unknown): payload is { ok: true } {
  return (
    typeof payload === "object" &&
    payload !== null &&
    !Array.isArray(payload) &&
    (payload as { ok?: unknown }).ok === true
  );
}

function readPendingList(
  storage: StorageLike | null
): { ok: boolean; tokens: string[]; error?: string } {
  const r = safeGet(storage, PUSH_PENDING_CLEANUP_KEY);
  if (!r.ok) return { ok: false, tokens: [], error: r.error };
  if (!r.value) return { ok: true, tokens: [] };
  try {
    const parsed = JSON.parse(r.value);
    if (!Array.isArray(parsed)) {
      return { ok: false, tokens: [], error: "Corrupted pending cleanup queue." };
    }
    return {
      ok: true,
      tokens: parsed.filter((t): t is string => typeof t === "string" && t.length > 0),
    };
  } catch (err) {
    return {
      ok: false,
      tokens: [],
      error: err instanceof Error ? err.message : "Corrupted pending cleanup JSON.",
    };
  }
}

function writePendingList(storage: StorageLike | null, tokens: string[]): StorageWriteResult {
  const unique = [...new Set(tokens.filter(Boolean))];
  if (unique.length === 0) return safeRemove(storage, PUSH_PENDING_CLEANUP_KEY);
  return safeSet(storage, PUSH_PENDING_CLEANUP_KEY, JSON.stringify(unique));
}

export function getSavedPushToken(storage: StorageLike | null): string {
  const r = safeGet(storage, PUSH_TOKEN_KEY);
  return r.ok ? r.value || "" : "";
}

export function getPendingRegister(storage: StorageLike | null): PendingRegisterEntry | null {
  const r = safeGet(storage, PUSH_PENDING_REGISTER_KEY);
  if (!r.ok || !r.value) return null;
  try {
    const parsed = JSON.parse(r.value) as Partial<PendingRegisterEntry>;
    if (typeof parsed.token === "string" && parsed.token.length > 0) {
      return { token: parsed.token, platform: String(parsed.platform || "android") };
    }
    return null;
  } catch {
    return null;
  }
}

export function getPendingCleanups(storage: StorageLike | null): string[] {
  const r = readPendingList(storage);
  return r.ok ? r.tokens : [];
}

/**
 * Registers token with the API FIRST, requires strict `{ ok: true }`,
 * distinguishes server success from local persistence failure,
 * and refuses to resurrect a token if a concurrent logout bumped its epoch.
 */
export async function syncRiderPushTokenWithApi(
  token: string,
  platform: string,
  fetchFn: RiderFetchFn,
  storage: StorageLike | null
): Promise<PushActionResult> {
  const cleanToken = String(token || "").trim();
  if (!cleanToken) {
    return { ok: false, serverOk: false, localPersisted: false, error: "Empty push token." };
  }

  const startEpoch = getTokenEpoch(cleanToken);
  let resp: unknown;
  try {
    resp = await fetchFn<{ ok?: unknown }>("/rider/me/push-token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: cleanToken, platform }),
    });
  } catch (err) {
    return withStorageLock(storage, async () => {
      if (getTokenEpoch(cleanToken) !== startEpoch) {
        return {
          ok: false,
          serverOk: false,
          localPersisted: false,
          pendingCleanup: true,
          error: "Push registration failed and was superseded by logout.",
        };
      }
      const w = safeSet(
        storage,
        PUSH_PENDING_REGISTER_KEY,
        JSON.stringify({ token: cleanToken, platform })
      );
      return {
        ok: false,
        serverOk: false,
        localPersisted: w.ok,
        pendingRegister: w.ok,
        ...(w.error ? { storageError: w.error } : {}),
        error: err instanceof Error ? err.message : "Failed to register push token.",
      };
    });
  }

  if (!isConfirmedOkPayload(resp)) {
    return withStorageLock(storage, async () => {
      if (getTokenEpoch(cleanToken) !== startEpoch) {
        return {
          ok: false,
          serverOk: false,
          localPersisted: false,
          pendingCleanup: true,
          error: "Malformed API response and superseded by logout.",
        };
      }
      const w = safeSet(
        storage,
        PUSH_PENDING_REGISTER_KEY,
        JSON.stringify({ token: cleanToken, platform })
      );
      return {
        ok: false,
        serverOk: false,
        localPersisted: w.ok,
        pendingRegister: w.ok,
        ...(w.error ? { storageError: w.error } : {}),
        error: "Malformed API response contract (expected { ok: true }).",
      };
    });
  }

  // Server succeeded; check whether logout/cleanup raced with POST.
  if (getTokenEpoch(cleanToken) !== startEpoch) {
    return {
      ok: false,
      serverOk: true,
      localPersisted: false,
      pendingCleanup: true,
      error: "Push registration was superseded by a concurrent logout.",
    };
  }

  return withStorageLock(storage, async () => {
    if (getTokenEpoch(cleanToken) !== startEpoch) {
      return {
        ok: false,
        serverOk: true,
        localPersisted: false,
        pendingCleanup: true,
        error: "Push registration was superseded by a concurrent logout.",
      };
    }

    const setRes = safeSet(storage, PUSH_TOKEN_KEY, cleanToken);
    if (!setRes.ok) {
      return {
        ok: false,
        serverOk: true,
        localPersisted: false,
        storageError: setRes.error,
        error: `Registered on server, but failed to persist locally: ${setRes.error}`,
      };
    }

    const rmPendingReg = safeRemove(storage, PUSH_PENDING_REGISTER_KEY);
    const pendingRead = readPendingList(storage);
    let qErr: string | undefined;
    if (pendingRead.ok && pendingRead.tokens.includes(cleanToken)) {
      const w = writePendingList(
        storage,
        pendingRead.tokens.filter((t) => t !== cleanToken)
      );
      if (!w.ok) qErr = w.error;
    } else if (!pendingRead.ok) {
      qErr = pendingRead.error;
    }

    const storageError = rmPendingReg.error || qErr;
    return {
      ok: !storageError,
      serverOk: true,
      localPersisted: !storageError,
      ...(storageError ? { storageError, error: `Registered on server, but local sync failed: ${storageError}` } : {}),
    };
  });
}

/**
 * Concurrency-safe rider token deactivation:
 * - Preserves `PUSH_PENDING_REGISTER_KEY` until either server deactivation succeeds OR
 *   the token is safely persisted in `PUSH_PENDING_CLEANUP_KEY`.
 */
export async function unregisterRiderPushTokenWithApi(
  fetchFn: RiderFetchFn,
  storage: StorageLike | null,
  explicitToken?: string
): Promise<PushActionResult> {
  const savedRead = safeGet(storage, PUSH_TOKEN_KEY);
  const pendingRegRead = safeGet(storage, PUSH_PENDING_REGISTER_KEY);
  let pendingRegToken = "";
  if (pendingRegRead.ok && pendingRegRead.value) {
    try {
      const parsed = JSON.parse(pendingRegRead.value) as Partial<PendingRegisterEntry>;
      if (typeof parsed.token === "string") pendingRegToken = parsed.token;
    } catch {
      // Ignore malformed pending register entry, surface if no other token
    }
  }

  const readError = savedRead.error || pendingRegRead.error;
  const token = String(
    explicitToken || (savedRead.ok ? savedRead.value : "") || pendingRegToken || ""
  ).trim();

  if (!token) {
    if (readError) {
      return {
        ok: false,
        serverOk: false,
        localPersisted: false,
        storageError: readError,
        error: `Failed to read stored push token: ${readError}`,
      };
    }
    return { ok: true, serverOk: true, localPersisted: true };
  }

  bumpTokenEpoch(token);

  let serverOk = false;
  let serverError: string | undefined;
  try {
    const resp = await fetchFn<{ ok?: unknown }>("/rider/me/push-token", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    });
    if (isConfirmedOkPayload(resp)) {
      serverOk = true;
    } else {
      serverError = "Malformed API response contract (expected { ok: true }).";
    }
  } catch (err) {
    serverError = err instanceof Error ? err.message : "Network error deactivating push token.";
  }

  return withStorageLock(storage, async () => {
    if (!serverOk) {
      const existing = readPendingList(storage);
      const merged = existing.ok ? [...existing.tokens, token] : [token];
      const qWrite = writePendingList(storage, merged);

      // Clear pending register ONLY once cleanup queue persistence is confirmed!
      if (qWrite.ok && pendingRegToken === token) {
        safeRemove(storage, PUSH_PENDING_REGISTER_KEY);
      }

      return {
        ok: false,
        serverOk: false,
        localPersisted: qWrite.ok,
        pendingCleanup: true,
        ...((!qWrite.ok && pendingRegToken === token) ? { pendingRegister: true } : {}),
        ...(existing.error || qWrite.error ? { storageError: existing.error || qWrite.error } : {}),
        error: serverError || "Server failed to deactivate push token.",
      };
    }

    let removeErr: string | undefined;
    if (savedRead.ok && savedRead.value === token) {
      const rm = safeRemove(storage, PUSH_TOKEN_KEY);
      if (!rm.ok) removeErr = rm.error;
    } else if (!savedRead.ok) {
      removeErr = savedRead.error;
    }
    if (pendingRegToken === token) {
      const rmReg = safeRemove(storage, PUSH_PENDING_REGISTER_KEY);
      if (!rmReg.ok && !removeErr) removeErr = rmReg.error;
    }

    const pendingRead = readPendingList(storage);
    let qErr: string | undefined;
    if (pendingRead.ok) {
      const w = writePendingList(
        storage,
        pendingRead.tokens.filter((t) => t !== token)
      );
      if (!w.ok) qErr = w.error;
    } else {
      qErr = pendingRead.error;
    }

    const storageError = removeErr || qErr;
    return {
      ok: !storageError,
      serverOk: true,
      localPersisted: !storageError,
      ...(storageError ? { storageError, error: `Deactivated on server, but local cleanup failed: ${storageError}` } : {}),
    };
  });
}

/**
 * Flushes pending cleanups without dropping entries added or re-enqueued during flush.
 */
export async function flushPendingRiderPushCleanupsWithApi(
  fetchFn: RiderFetchFn,
  storage: StorageLike | null
): Promise<{ cleared: number; remaining: number; storageError?: string }> {
  const initialRead = await withStorageLock(storage, async () => readPendingList(storage));
  if (!initialRead.ok) {
    return { cleared: 0, remaining: 0, storageError: initialRead.error };
  }
  if (initialRead.tokens.length === 0) {
    return { cleared: 0, remaining: 0 };
  }

  let cleared = 0;
  let lastStorageError: string | undefined;

  for (const token of initialRead.tokens) {
    const attemptEpoch = getTokenEpoch(token);
    let confirmed = false;
    try {
      const resp = await fetchFn<{ ok?: unknown }>("/rider/me/push-token", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      confirmed = isConfirmedOkPayload(resp);
    } catch {
      confirmed = false;
    }

    if (!confirmed) continue;

    await withStorageLock(storage, async () => {
      if (getTokenEpoch(token) !== attemptEpoch) return;
      const cur = readPendingList(storage);
      if (!cur.ok) {
        lastStorageError = cur.error;
        return;
      }
      const w = writePendingList(
        storage,
        cur.tokens.filter((t) => t !== token)
      );
      if (!w.ok) {
        lastStorageError = w.error;
        return;
      }
      const active = safeGet(storage, PUSH_TOKEN_KEY);
      if (active.ok && active.value === token) {
        const rm = safeRemove(storage, PUSH_TOKEN_KEY);
        if (!rm.ok) lastStorageError = rm.error;
      }
      cleared += 1;
    });
  }

  const finalRead = await withStorageLock(storage, async () => readPendingList(storage));
  return {
    cleared,
    remaining: finalRead.ok ? finalRead.tokens.length : initialRead.tokens.length,
    ...(lastStorageError || finalRead.error ? { storageError: lastStorageError || finalRead.error } : {}),
  };
}
