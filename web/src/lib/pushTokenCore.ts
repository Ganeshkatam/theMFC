export const PUSH_TOKEN_KEY = "mfc_customer_fcm_token";
export const PUSH_PENDING_CLEANUP_KEY = "mfc_customer_fcm_pending_cleanup";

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

export interface PushActionResult {
  ok: boolean;
  serverOk: boolean;
  localPersisted: boolean;
  status?: number;
  error?: string;
  storageError?: string;
  pendingCleanup?: boolean;
}

export type AuthedFetch = (path: string, init?: RequestInit) => Promise<Response>;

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

function isConfirmedOkPayload(payload: unknown): boolean {
  return (
    typeof payload === "object" &&
    payload !== null &&
    !Array.isArray(payload) &&
    (payload as { ok?: unknown }).ok === true
  );
}

async function parseOkResponse(
  res: Response
): Promise<{ valid: boolean; status: number; error?: string }> {
  const status = res.status;
  if (!res.ok) {
    const errPayload = (await res.json().catch(() => null)) as { error?: unknown } | null;
    const msg =
      errPayload && typeof errPayload.error === "string"
        ? errPayload.error
        : `HTTP ${status}`;
    return { valid: false, status, error: msg };
  }
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    return { valid: false, status, error: "Malformed JSON response from server." };
  }
  if (!isConfirmedOkPayload(body)) {
    return { valid: false, status, error: "Malformed API response contract (expected { ok: true })." };
  }
  return { valid: true, status };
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

export async function requestWebPushPermissionSafe(
  notificationApi: { permission: string; requestPermission: () => Promise<string> } | undefined
): Promise<{ granted: boolean; error?: string }> {
  try {
    if (!notificationApi) {
      return { granted: false, error: "This browser does not support notifications." };
    }
    let permission = notificationApi.permission;
    if (permission === "default") {
      permission = await notificationApi.requestPermission();
    }
    if (permission !== "granted") {
      return { granted: false, error: "Notification permission was blocked by your browser." };
    }
    return { granted: true };
  } catch (err) {
    return {
      granted: false,
      error: err instanceof Error ? err.message : "Could not request notification permission.",
    };
  }
}

export function getSavedCustomerPushToken(storage: StorageLike | null): string {
  const r = safeGet(storage, PUSH_TOKEN_KEY);
  return r.ok ? r.value || "" : "";
}

export function getPendingCustomerCleanups(storage: StorageLike | null): string[] {
  const r = readPendingList(storage);
  return r.ok ? r.tokens : [];
}

/**
 * Registers token with the server FIRST, distinguishes server success from local persistence,
 * and refuses to resurrect a token locally if a concurrent unregister bumped its epoch.
 */
export async function syncCustomerPushTokenWithApi(
  token: string,
  authedFetch: AuthedFetch,
  storage: StorageLike | null
): Promise<PushActionResult> {
  const cleanToken = String(token || "").trim();
  if (!cleanToken) {
    return { ok: false, serverOk: false, localPersisted: false, error: "Empty push token." };
  }

  const startEpoch = getTokenEpoch(cleanToken);
  let res: Response;
  try {
    res = await authedFetch("/customer/me/push-token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: cleanToken, platform: "web" }),
    });
  } catch (err) {
    return {
      ok: false,
      serverOk: false,
      localPersisted: false,
      error: err instanceof Error ? err.message : "Network error saving push token.",
    };
  }

  const parsed = await parseOkResponse(res);
  if (!parsed.valid) {
    return {
      ok: false,
      serverOk: false,
      localPersisted: false,
      status: parsed.status,
      error: parsed.error || "Failed to save browser push subscription.",
    };
  }

  // If cleanup ran while POST was in flight, do NOT overwrite with active token!
  if (getTokenEpoch(cleanToken) !== startEpoch) {
    return {
      ok: false,
      serverOk: true,
      localPersisted: false,
      status: parsed.status,
      pendingCleanup: true,
      error: "Push registration was superseded by a concurrent logout/disable.",
    };
  }

  return withStorageLock(storage, async () => {
    if (getTokenEpoch(cleanToken) !== startEpoch) {
      return {
        ok: false,
        serverOk: true,
        localPersisted: false,
        status: parsed.status,
        pendingCleanup: true,
        error: "Push registration was superseded by a concurrent logout/disable.",
      };
    }

    const setRes = safeSet(storage, PUSH_TOKEN_KEY, cleanToken);
    if (!setRes.ok) {
      return {
        ok: false,
        serverOk: true,
        localPersisted: false,
        status: parsed.status,
        storageError: setRes.error,
        error: `Registered on server, but failed to persist locally: ${setRes.error}`,
      };
    }

    const pendingRead = readPendingList(storage);
    if (pendingRead.ok && pendingRead.tokens.includes(cleanToken)) {
      const writeRes = writePendingList(
        storage,
        pendingRead.tokens.filter((t) => t !== cleanToken)
      );
      if (!writeRes.ok) {
        return {
          ok: false,
          serverOk: true,
          localPersisted: false,
          status: parsed.status,
          storageError: writeRes.error,
          error: `Registered on server, but failed to update cleanup queue: ${writeRes.error}`,
        };
      }
    }

    return { ok: true, serverOk: true, localPersisted: true, status: parsed.status };
  });
}

/**
 * Concurrency-safe deactivation:
 * - Bumps token epoch immediately so any in-flight register cannot resurrect it.
 * - Sends DELETE to API and validates strict `{ ok: true }`.
 * - On failure, atomically enqueues into pending cleanup under the storage lock.
 * - Distinguishes server success from local storage removal failures explicitly.
 */
export async function unregisterCustomerPushTokenWithApi(
  authedFetch: AuthedFetch,
  storage: StorageLike | null,
  explicitToken?: string
): Promise<PushActionResult> {
  const tokenRead = explicitToken
    ? { ok: true, value: explicitToken }
    : safeGet(storage, PUSH_TOKEN_KEY);

  if (!tokenRead.ok) {
    return {
      ok: false,
      serverOk: false,
      localPersisted: false,
      storageError: tokenRead.error,
      error: `Failed to read saved push token: ${tokenRead.error}`,
    };
  }

  const token = String(tokenRead.value || "").trim();
  if (!token) {
    return { ok: true, serverOk: true, localPersisted: true };
  }

  bumpTokenEpoch(token);

  let serverOk = false;
  let status: number | undefined;
  let serverError: string | undefined;

  try {
    const res = await authedFetch("/customer/me/push-token", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    });
    const parsed = await parseOkResponse(res);
    serverOk = parsed.valid;
    status = parsed.status;
    serverError = parsed.error;
  } catch (err) {
    serverError = err instanceof Error ? err.message : "Network error disabling push notifications.";
  }

  return withStorageLock(storage, async () => {
    if (!serverOk) {
      const existing = readPendingList(storage);
      const merged = existing.ok ? [...existing.tokens, token] : [token];
      const qWrite = writePendingList(storage, merged);
      return {
        ok: false,
        serverOk: false,
        localPersisted: qWrite.ok,
        status,
        pendingCleanup: true,
        storageError: existing.error || qWrite.error,
        error: serverError || "Could not disable push notifications.",
      };
    }

    const active = safeGet(storage, PUSH_TOKEN_KEY);
    let removeErr: string | undefined;
    if (active.ok && active.value === token) {
      const rm = safeRemove(storage, PUSH_TOKEN_KEY);
      if (!rm.ok) removeErr = rm.error;
    } else if (!active.ok) {
      removeErr = active.error;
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
      status,
      ...(storageError ? { storageError, error: `Deactivated on server, but local cleanup failed: ${storageError}` } : {}),
    };
  });
}

/**
 * Flushes pending cleanups without dropping entries added or re-enqueued while the flush runs.
 */
export async function flushPendingCustomerPushCleanupsWithApi(
  authedFetch: AuthedFetch,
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
      const res = await authedFetch("/customer/me/push-token", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const parsed = await parseOkResponse(res);
      confirmed = parsed.valid;
    } catch {
      confirmed = false;
    }

    if (!confirmed) continue;

    // Re-read current queue inside lock; preserve if token was re-enqueued during the DELETE!
    await withStorageLock(storage, async () => {
      if (getTokenEpoch(token) !== attemptEpoch) {
        return;
      }
      const cur = readPendingList(storage);
      if (!cur.ok) {
        lastStorageError = cur.error;
        return;
      }
      const writeRes = writePendingList(
        storage,
        cur.tokens.filter((t) => t !== token)
      );
      if (!writeRes.ok) {
        lastStorageError = writeRes.error;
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
