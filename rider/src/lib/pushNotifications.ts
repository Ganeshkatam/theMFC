import { Capacitor } from "@capacitor/core";
import { PushNotifications } from "@capacitor/push-notifications";
import { riderFetch } from "./api";

const PUSH_TOKEN_KEY = "mfc_rider_fcm_token";

export function getSavedPushToken(): string {
  try {
    return window.localStorage.getItem(PUSH_TOKEN_KEY) || "";
  } catch {
    return "";
  }
}

function savePushToken(token: string | null) {
  try {
    if (token) window.localStorage.setItem(PUSH_TOKEN_KEY, token);
    else window.localStorage.removeItem(PUSH_TOKEN_KEY);
  } catch {}
}

/**
 * Registers the Android/iOS device with FCM and sends the token to `POST /rider/me/push-token`.
 * Safe no-op in non-native browsers or if Firebase `google-services.json` is not yet configured.
 */
export async function initRiderPushNotifications({
  onDeliveryUpdate,
}: {
  onDeliveryUpdate: () => void;
}): Promise<() => void> {
  if (!Capacitor.isNativePlatform()) {
    return () => {};
  }

  const cleanupHandles: Array<{ remove: () => Promise<void> }> = [];
  try {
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
        savePushToken(value);
        try {
          await riderFetch("/rider/me/push-token", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ token: value, platform }),
          });
        } catch {
          // Will re-attempt on next app launch
        }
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
    // Non-fatal if google-services.json is not yet present
  }

  return () => {
    for (const h of cleanupHandles) {
      void h.remove().catch(() => {});
    }
  };
}

export async function unregisterRiderPushToken(): Promise<void> {
  const token = getSavedPushToken();
  if (!token) return;
  try {
    await riderFetch("/rider/me/push-token", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    });
  } catch {}
  savePushToken(null);
}
