// De dummydatabouwer is verhuisd naar privacy-lab. Deze service worker ruimt de oude offline-kopie op,
// schrijft zich uit en laadt open tabbladen opnieuw, zodat bezoekers de doorverwijzing zien.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => {
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys()) await caches.delete(k);
      await self.registration.unregister();
      const tabs = await self.clients.matchAll({ type: "window" });
      for (const t of tabs) t.navigate(t.url);
    })(),
  );
});
