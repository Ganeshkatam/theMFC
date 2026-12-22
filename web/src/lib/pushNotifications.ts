"use client";

export const PUSH_TOKEN_KEY = "mfc_customer_fcm_token";
export const PUSH_PENDING_CLEANUP_KEY = "mfc_customer_fcm_pending_cleanup";

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  messagingSenderId: string;
  appId: string;
  vapidKey: string;
}

export interface PushActionResult {
  ok: boolean;
  status?: number;
  error?: string;
  pendingCleanup?: boolean;
}

function getDefaultStorage(): StorageLike | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function getFirebaseWebConfig(): FirebaseWebConfig {
  return {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim() || "",
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim() || "",
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() || "",
    messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID?.trim() || "",
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID?.trim() || "",
    vapidKey: process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY?.trim() || "",
  };
}

export function isWebPushConfigured(): boolean {
  const cfg = getFirebaseWebConfig();
  return Boolean(
    cfg.apiKey &&
      cfg.projectId &&
      cfg.messagingSenderId &&
      cfg.appId &&
      cfg.vapidKey
  );
}

export function isWebPushSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "Notification" in window &&
    "serviceWorker" in navigator &&
    "PushManager" in window
  );
}

export function getSavedCustomerPushToken(storage: StorageLike | null = getDefaultStorage()): string {
  try {
    return storage?.getItem(PUSH_TOKEN_KEY) || "";
  } catch {
    return "";
  }
}

function saveCustomerPushToken(
  token: string | null,
  storage: StorageLike | null = getDefaultStorage()
) {
  try {
    if (token) storage?.setItem(PUSH_TOKEN_KEY, token);
    else storage?.removeItem(PUSH_TOKEN_KEY);
  } catch {}
}

export function getPendingCustomerCleanups(
  storage: StorageLike | null = getDefaultStorage()
): string[] {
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

function setPendingCustomerCleanups(
  tokens: string[],
  storage: StorageLike | null = getDefaultStorage()
) {
  try {
    const unique = [...new Set(tokens.filter(Boolean))];
    if (unique.length === 0) storage?.removeItem(PUSH_PENDING_CLEANUP_KEY);
    else storage?.setItem(PUSH_PENDING_CLEANUP_KEY, JSON.stringify(unique));
  } catch {}
}

export type AuthedFetch = (path: string, init?: RequestInit) => Promise<Response>;

/**
 * Registers the browser with FCM Web Push and persists the token ONLY after server confirmation.
 * All browser permission requests stay inside the try/catch boundary (NEW-003).
 */
export async function registerCustomerWebPush(
  authedFetch: AuthedFetch
): Promise<PushActionResult> {
  if (!isWebPushSupported()) {
    return { ok: false, error: "This browser does not support push notifications." };
  }
  if (!isWebPushConfigured()) {
    return { ok: false, error: "Push notifications are not configured in this environment yet." };
  }

  try {
    let permission = Notification.permission;
    if (permission === "default") {
      permission = await Notification.requestPermission();
    }
    if (permission !== "granted") {
      return { ok: false, error: "Notification permission was blocked by your browser." };
    }

    await flushPendingCustomerPushCleanups(authedFetch);

    const cfg = getFirebaseWebConfig();
    const [{ getApps, initializeApp }, { getMessaging, getToken, isSupported }] =
      await Promise.all([import("firebase/app"), import("firebase/messaging")]);

    const supported = await isSupported();
    if (!supported) {
      return { ok: false, error: "Firebase Messaging is not supported in this browser." };
    }

    const app =
      getApps().length > 0
        ? getApps()[0]
        : initializeApp({
            apiKey: cfg.apiKey,
            authDomain: cfg.authDomain || `${cfg.projectId}.firebaseapp.com`,
            projectId: cfg.projectId,
            messagingSenderId: cfg.messagingSenderId,
            appId: cfg.appId,
          });

    const swReg = await navigator.serviceWorker.register("/firebase-messaging-sw.js");
    await navigator.serviceWorker.ready;

    const messaging = getMessaging(app);
    const token = await getToken(messaging, {
      vapidKey: cfg.vapidKey,
      serviceWorkerRegistration: swReg,
    });
    if (!token) {
      return { ok: false, error: "Could not obtain a browser push token." };
    }

    const res = await authedFetch("/customer/me/push-token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, platform: "web" }),
    });
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      return {
        ok: false,
        status: res.status,
        error: data.error || `Failed to save browser push subscription (${res.status}).`,
      };
    }

    saveCustomerPushToken(token);
    // If this token was previously queued for cleanup, remove it now that the server re-activated it.
    setPendingCustomerCleanups(getPendingCustomerCleanups().filter((t) => t !== token));
    return { ok: true, status: res.status };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Could not enable push notifications.",
    };
  }
}

/**
 * Deactivates the token server-side BEFORE clearing local storage (NEW-001).
 * On network error or non-2xx status (401, 403, 500), preserves the token in pending cleanup
 * so it is retried after the next authenticated session.
 */
export async function unregisterCustomerWebPush(
  authedFetch: AuthedFetch,
  storage: StorageLike | null = getDefaultStorage()
): Promise<PushActionResult> {
  const token = getSavedCustomerPushToken(storage);
  if (!token) return { ok: true };

  try {
    const res = await authedFetch("/customer/me/push-token", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    });
    if (!res.ok) {
      setPendingCustomerCleanups([...getPendingCustomerCleanups(storage), token], storage);
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      return {
        ok: false,
        status: res.status,
        pendingCleanup: true,
        error: data.error || `Could not disable push notifications (${res.status}).`,
      };
    }

    saveCustomerPushToken(null, storage);
    setPendingCustomerCleanups(
      getPendingCustomerCleanups(storage).filter((t) => t !== token),
      storage
    );
    return { ok: true, status: res.status };
  } catch (err) {
    setPendingCustomerCleanups([...getPendingCustomerCleanups(storage), token], storage);
    return {
      ok: false,
      pendingCleanup: true,
      error: err instanceof Error ? err.message : "Network error disabling push notifications.",
    };
  }
}

export async function flushPendingCustomerPushCleanups(
  authedFetch: AuthedFetch,
  storage: StorageLike | null = getDefaultStorage()
): Promise<{ cleared: number; remaining: number }> {
  const pending = getPendingCustomerCleanups(storage);
  if (pending.length === 0) return { cleared: 0, remaining: 0 };

  const activeToken = getSavedCustomerPushToken(storage);
  const stillPending: string[] = [];
  let cleared = 0;

  for (const token of pending) {
    try {
      const res = await authedFetch("/customer/me/push-token", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      if (res.ok) {
        cleared += 1;
        if (activeToken === token) saveCustomerPushToken(null, storage);
      } else {
        stillPending.push(token);
      }
    } catch {
      stillPending.push(token);
    }
  }

  setPendingCustomerCleanups(stillPending, storage);
  return { cleared, remaining: stillPending.length };
}

export async function listenForegroundWebPush(
  onUpdate: (payload: { title?: string; body?: string; orderId?: string }) => void
): Promise<() => void> {
  if (!isWebPushSupported() || !isWebPushConfigured()) {
    return () => {};
  }
  try {
    if (Notification.permission !== "granted") {
      return () => {};
    }
    const cfg = getFirebaseWebConfig();
    const [{ getApps, initializeApp }, { getMessaging, isSupported, onMessage }] =
      await Promise.all([import("firebase/app"), import("firebase/messaging")]);
    if (!(await isSupported())) return () => {};
    const app =
      getApps().length > 0
        ? getApps()[0]
        : initializeApp({
            apiKey: cfg.apiKey,
            authDomain: cfg.authDomain || `${cfg.projectId}.firebaseapp.com`,
            projectId: cfg.projectId,
            messagingSenderId: cfg.messagingSenderId,
            appId: cfg.appId,
          });
    const messaging = getMessaging(app);
    return onMessage(messaging, (payload) => {
      onUpdate({
        title: payload.notification?.title,
        body: payload.notification?.body,
        orderId: payload.data?.orderId,
      });
    });
  } catch {
    return () => {};
  }
}
