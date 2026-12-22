/* MFC Customer Website — Self-hosted FCM Web Push Service Worker
 * Zero hardcoded secrets or external CDN importScripts.
 * Receives standard Web Push payloads dispatched by FCM HTTP v1.
 */

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = {};
  }

  const notif = payload.notification || {};
  const data = payload.data || {};
  const title = notif.title || data.title || "Manikanta Food Court";
  const body = notif.body || data.body || "You have a new order update.";
  const targetUrl =
    (payload.fcmOptions && payload.fcmOptions.link) ||
    data.url ||
    "/account";

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: "/images/mfc-logo.webp",
      badge: "/images/mfc-logo.webp",
      tag: data.orderId ? `mfc-order-${data.orderId}` : "mfc-order-update",
      renotify: true,
      data: { url: targetUrl },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const rawUrl = (event.notification.data && event.notification.data.url) || "/account";

  let safeUrl = "/account";
  try {
    const resolved = new URL(rawUrl, self.location.origin);
    if (resolved.origin === self.location.origin) {
      safeUrl = resolved.href;
    }
  } catch {
    safeUrl = "/account";
  }

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ("focus" in client && client.url.startsWith(self.location.origin)) {
          if ("navigate" in client) {
            return client.navigate(safeUrl).then(() => client.focus());
          }
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(safeUrl);
      }
      return undefined;
    })
  );
});
