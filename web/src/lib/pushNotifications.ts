"use client";

const PUSH_TOKEN_KEY = "mfc_customer_fcm_token";

export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  messagingSenderId: string;
  appId: string;
  vapidKey: string;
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

export function getSavedCustomerPushToken(): string {
  try {
    return window.localStorage.getItem(PUSH_TOKEN_KEY) || "";
  } catch {
    return "";
  }
}

function saveCustomerPushToken(token: string | null) {
  try {
    if (token) window.localStorage.setItem(PUSH_TOKEN_KEY, token);
    else window.localStorage.removeItem(PUSH_TOKEN_KEY);
  } catch {}
}

type AuthedFetch = (path: string, init?: RequestInit) => Promise<Response>;

/**
 * Registers the browser with FCM Web Push and persists the token for the signed-in customer.
 * Lazily imports `firebase/app` + `firebase/messaging` so non-push visitors pay zero bundle cost.
 */
export async function registerCustomerWebPush(
  authedFetch: AuthedFetch
): Promise<{ ok: boolean; error?: string }> {
  if (!isWebPushSupported()) {
    return { ok: false, error: "This browser does not support push notifications." };
  }
  if (!isWebPushConfigured()) {
    return { ok: false, error: "Push notifications are not configured in this environment yet." };
  }

  let permission = Notification.permission;
  if (permission === "default") {
    permission = await Notification.requestPermission();
  }
  if (permission !== "granted") {
    return { ok: false, error: "Notification permission was blocked by your browser." };
  }

  try {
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
      return { ok: false, error: data.error || "Failed to save browser push subscription." };
    }

    saveCustomerPushToken(token);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Could not enable push notifications.",
    };
  }
}

export async function unregisterCustomerWebPush(
  authedFetch: AuthedFetch
): Promise<{ ok: boolean }> {
  const token = getSavedCustomerPushToken();
  if (!token) return { ok: true };
  try {
    await authedFetch("/customer/me/push-token", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    });
  } catch {}
  saveCustomerPushToken(null);
  return { ok: true };
}

export async function listenForegroundWebPush(
  onUpdate: (payload: { title?: string; body?: string; orderId?: string }) => void
): Promise<() => void> {
  if (!isWebPushSupported() || !isWebPushConfigured() || Notification.permission !== "granted") {
    return () => {};
  }
  try {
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
