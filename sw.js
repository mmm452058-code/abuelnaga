// إشعارات سوبر ماركت ابوالنجا
self.addEventListener("push", e => {
  let m = {};
  try { m = e.data.json(); } catch (x) {}
  e.waitUntil(self.registration.showNotification(m.title || "سوبر ماركت ابوالنجا", {
    body: m.body || "", icon: m.icon || "icon.png", tag: m.tag, renotify: !!m.tag,
    requireInteraction: true, vibrate: [300, 100, 300, 100, 300], dir: "rtl", lang: "ar",
    data: { url: m.url || "./" }
  }));
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const url = new URL(e.notification.data.url, self.registration.scope).href;
  e.waitUntil(clients.matchAll({ type: "window" }).then(list => {
    const open = list.find(c => c.url === url);
    return open ? open.focus() : clients.openWindow(url);
  }));
});
