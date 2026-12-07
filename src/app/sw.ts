/// <reference lib="webworker" />
// Serwist service worker (Phase 3). Built to public/sw.js by @serwist/next.
// - Build assets (/_next/static) and /offline: precached.
// - App pages: network first; their HTML shells hold no journal data (every
//   screen reads the device database), so the last good shell is kept for
//   offline use. A redirect (signed out) is never cached.
// - /api/*: never cached.
import { CacheFirst, Serwist, type PrecacheEntry, type SerwistGlobalConfig } from "serwist";

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}
declare const self: ServiceWorkerGlobalScope;

const SHELL_CACHE = "app-shells";
const SHELLS = ["/", "/trades", "/trades/new", "/analytics", "/settings", "/import"];
const EDIT_SHELL = "/trades/00000000-0000-4000-8000-000000000000";
const UUID_PATH = /^\/trades\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function shellKey(path: string) {
  if (UUID_PATH.test(path)) return EDIT_SHELL;
  return SHELLS.includes(path) ? path : null;
}

const serwist: Serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  runtimeCaching: [
    {
      matcher: ({ request, url }) => request.mode === "navigate" && url.origin === self.location.origin,
      handler: async ({ request, url }): Promise<Response> => {
        const key = shellKey(url.pathname);
        try {
          const response = await fetch(request);
          if (key && response.ok && !response.redirected)
            await (await caches.open(SHELL_CACHE)).put(key, response.clone());
          return response;
        } catch {
          const cached = key ? await (await caches.open(SHELL_CACHE)).match(key) : undefined;
          return cached ?? (await serwist.matchPrecache("/offline")) ?? Response.error();
        }
      },
    },
    {
      matcher: ({ url }) => url.origin === self.location.origin && url.pathname.startsWith("/icons/"),
      handler: new CacheFirst({ cacheName: "icons" }),
    },
  ],
});

serwist.addEventListeners();
