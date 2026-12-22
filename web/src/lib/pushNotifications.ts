"use client";

import {
  PUSH_PENDING_CLEANUP_KEY,
  PUSH_TOKEN_KEY,
  flushPendingCustomerPushCleanupsWithApi,
  getPendingCustomerCleanups as getPendingCustomerCleanupsCore,
  getSavedCustomerPushToken as getSavedCustomerPushTokenCore,
  requestWebPushPermissionSafe,
  syncCustomerPushTokenWithApi,
  unregisterCustomerPushTokenWithApi,
} from "./pushTokenCore";
import type { AuthedFetch, PushActionResult, StorageLike } from "./pushTokenCore";

export { PUSH_PENDING_CLEANUP_KEY, PUSH_TOKEN_KEY };
export type { AuthedFetch, PushActionResult, StorageLike };

export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  messagingSenderId: string;
  appId: string;
  vapidKey: string;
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
  return getSavedCustomerPushTokenCore(storage);
}

export function getPendingCustomerCleanups(storage: StorageLike | null = getDefaultStorage()): string[] {
  return getPendingCustomerCleanupsCore(storage);
}

export async function unregisterCustomerWebPush(
  authedFetch: AuthedFetch,
  storage: StorageLike | null = getDefaultStorage()
): Promise<PushActionResult> {
  return unregisterCustomerPushTokenWithApi(authedFetch, storage);
}

export async function flushPendingCustomerPushCleanups(
  authedFetch: AuthedFetch,
  storage: StorageLike | null = getDefaultStorage()
) {
  return flushPendingCustomerPushCleanupsWithApi(authedFetch, storage);
}

/**
 * Registers the browser with FCM Web Push and persists the token ONLY after server confirmation.
 * All browser permission requests stay inside the try/catch boundary (NEW-003).
 */
export async function registerCustomerWebPush(
  authedFetch: AuthedFetch
): Promise<PushActionResult> {
  if (!isWebPushSupported()) {
    return {
      ok: false,
      serverOk: false,
      localPersisted: false,
      error: "This browser does not support push notifications.",
    };
  }
  if (!isWebPushConfigured()) {
    return {
      ok: false,
      serverOk: false,
      localPersisted: false,
      error: "Push notifications are not configured in this environment yet.",
    };
  }

  try {
    const permResult = await requestWebPushPermissionSafe(
      typeof Notification !== "undefined" ? Notification : undefined
    );
    if (!permResult.granted) {
      return {
        ok: false,
        serverOk: false,
        localPersisted: false,
        error: permResult.error || "Notification permission was blocked by your browser.",
      };
    }

    const storage = getDefaultStorage();
    await flushPendingCustomerPushCleanupsWithApi(authedFetch, storage);

    const cfg = getFirebaseWebConfig();
    const [{ getApps, initializeApp }, { getMessaging, getToken, isSupported }] =
      await Promise.all([import("firebase/app"), import("firebase/messaging")]);

    const supported = await isSupported();
    if (!supported) {
      return {
        ok: false,
        serverOk: false,
        localPersisted: false,
        error: "Firebase Messaging is not supported in this browser.",
      };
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
      return {
        ok: false,
        serverOk: false,
        localPersisted: false,
        error: "Could not obtain a browser push token.",
      };
    }

    return syncCustomerPushTokenWithApi(token, authedFetch, storage);
  } catch (err) {
    return {
      ok: false,
      serverOk: false,
      localPersisted: false,
      error: err instanceof Error ? err.message : "Could not enable push notifications.",
    };
  }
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
