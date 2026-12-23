// CoHab's service worker: only shows notifications and opens the right page when one is
// tapped. It doesn't cache anything, so the app is always the latest version.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: "CoHab", body: event.data ? event.data.text() : "" };
  }
  // { close: true, tag }: take that notification away (a countdown finished early or moved on).
  if (data.close) {
    event.waitUntil(
      self.registration.getNotifications({ tag: data.tag }).then((list) => list.forEach((n) => n.close())),
    );
    return;
  }
  event.waitUntil(
    self.registration.showNotification(data.title || "CoHab", {
      body: data.body || "",
      icon: "/icon-v2.png",
      badge: "/badge.png",
      tag: data.tag || undefined,
      // Quiet updates (a load started) don't buzz; the "done" one does.
      renotify: Boolean(data.tag) && !data.silent,
      silent: Boolean(data.silent),
      requireInteraction: Boolean(data.sticky),
      data: { url: data.url || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "/", self.location.origin).href;
  event.waitUntil(
    (async () => {
      const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const c of all) {
        if (new URL(c.url).origin === self.location.origin) {
          await c.focus();
          return c.navigate(url);
        }
      }
      return self.clients.openWindow(url);
    })(),
  );
});
