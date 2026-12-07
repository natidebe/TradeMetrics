const cacheName = "trademetrics-static-v1";
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(cacheName)
      .then(async (cache) => {
        await cache.addAll([
          "/offline",
          "/manifest.webmanifest",
          "/icons/192.png",
          "/icons/512.png",
          "/icons/maskable-512.png",
          "/icons/apple-touch-icon.png",
        ]);
        const fallback = await cache.match("/offline", { ignoreVary: true });
        const html = await fallback.text();
        const assets = Array.from(html.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+)"/g), match => match[1]);
        await cache.addAll([...new Set(assets)]);
      })
      .then(() => self.skipWaiting()),
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (k) => k.startsWith("trademetrics-static-") && k !== cacheName,
            )
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});
self.addEventListener("fetch", (event) => {
  const req = event.request,
    url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req).catch(
        async () => (await caches.match("/offline", { ignoreVary: true })) || Response.error(),
      ),
    );
  } else if (
    url.pathname === "/manifest.webmanifest" ||
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/")
  ) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(cacheName);
        const hit = await cache.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok && !res.redirected) await cache.put(req, res.clone());
        return res;
      })(),
    );
  }
});
