import { Capacitor } from "@capacitor/core";
import { PushNotifications } from "@capacitor/push-notifications";
import { riderFetch } from "./api";
import {
  flushPendingRiderPushCleanupsWithApi,
  getPendingRegister,
  getSavedPushToken as getSavedPushTokenCore,
  syncRiderPushTokenWithApi,
  unregisterRiderPushTokenWithApi,
} from "./pushTokenCore";
import type { PushActionResult, StorageLike } from "./pushTokenCore";

export type { PushActionResult, StorageLike };

function getDefaultStorage(): StorageLike | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function getSavedPushToken(): string {
  return getSavedPushTokenCore(getDefaultStorage());
}

export async function unregisterRiderPushToken(): Promise<PushActionResult> {
  return unregisterRiderPushTokenWithApi(riderFetch, getDefaultStorage());
}

export async function flushPendingRiderPushCleanups() {
  return flushPendingRiderPushCleanupsWithApi(riderFetch, getDefaultStorage());
}

export type RiderPushPermissionState = "granted" | "denied" | "prompt" | "web";

export async function getRiderPushPermissionStatus(): Promise<RiderPushPermissionState> {
  if (!Capacitor.isNativePlatform()) {
    return "web";
  }
  try {
    const perm = await PushNotifications.checkPermissions();
    if (perm.receive === "granted") return "granted";
    if (perm.receive === "denied") return "denied";
    return "prompt";
  } catch {
    return "prompt";
  }
}

/**
 * Registers the Android/iOS device with FCM and sends the token to `POST /rider/me/push-token`.
 * Flushes any failed logout cleanups and retries any failed registration first.
 */
export async function initRiderPushNotifications({
  onDeliveryUpdate,
}: {
  onDeliveryUpdate: () => void;
}): Promise<() => void> {
  if (!Capacitor.isNativePlatform()) {
    return () => {};
  }

  const storage = getDefaultStorage();
  const cleanupHandles: Array<{ remove: () => Promise<void> }> = [];
  try {
    await flushPendingRiderPushCleanupsWithApi(riderFetch, storage);
    const pendingReg = getPendingRegister(storage);
    if (pendingReg) {
      await syncRiderPushTokenWithApi(pendingReg.token, pendingReg.platform, riderFetch, storage);
    }

    const platform = Capacitor.getPlatform();
    if (platform === "android") {
      await PushNotifications.createChannel({
        id: "mfc_rider_assignments",
        name: "Delivery Assignments",
        description: "High-priority alerts for new and updated MFC deliveries.",
        importance: 5,
        visibility: 1,
        vibration: true,
        sound: "default",
      }).catch(() => {});
    }

    const perm = await PushNotifications.checkPermissions();
    let receive = perm.receive;
    if (receive === "prompt") {
      receive = (await PushNotifications.requestPermissions()).receive;
    }
    if (receive !== "granted") {
      return () => {};
    }

    cleanupHandles.push(
      await PushNotifications.addListener("registration", async ({ value }) => {
        if (!value) return;
        await syncRiderPushTokenWithApi(value, platform, riderFetch, storage);
      })
    );

    cleanupHandles.push(
      await PushNotifications.addListener("pushNotificationReceived", () => {
        onDeliveryUpdate();
      })
    );

    cleanupHandles.push(
      await PushNotifications.addListener("pushNotificationActionPerformed", () => {
        onDeliveryUpdate();
      })
    );

    await PushNotifications.register();
  } catch {
    // Non-fatal if Firebase setup is unavailable on the device
  }

  return () => {
    for (const h of cleanupHandles) {
      void h.remove().catch(() => {});
    }
  };
}
