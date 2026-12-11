/*
 * توقّع — the smallest useful service worker: it makes the site installable and shows a friendly
 * page when there is no internet. It never caches the app's code (fresh deploys reach everyone at once).
 */
const CACHE = "tw-offline-v1";
const OFFLINE = "/offline.html";
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.add(new Request(OFFLINE, { cache: "reload" }))));
  self.skipWaiting();
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  if (e.request.mode !== "navigate") return; // everything else goes straight to the network
  e.respondWith(fetch(e.request).catch(() => caches.match(OFFLINE)));
});

/* «🔔 إشعارات على الموبايل»: a reply from the team or a fix from «موظف توقّع», even when the site is closed. */
self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data ? e.data.text() : "" }; }
  e.waitUntil(self.registration.showNotification(d.title || "توقّع", {
    body: d.body || "",
    icon: "/brand/logo-192.png",
    badge: "/brand/logo-96.png",
    dir: "rtl",
    lang: "ar",
    tag: d.tag || "tawaqqa",
    renotify: true,
    data: { url: d.url || "/" },
  }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || "/", self.location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((wins) => {
    const open = wins.find((w) => w.url.startsWith(self.location.origin));
    if (open) return open.focus().then((w) => w && w.navigate ? w.navigate(url) : w);
    return self.clients.openWindow(url);
  }));
});
