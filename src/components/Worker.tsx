"use client";
import { useEffect } from "react";
import { startAutoSync } from "@/lib/offline/sync";

/** App routes whose HTML shells are cached so they open offline. They hold no journal data. */
export const SHELLS = [
  "/",
  "/trades",
  "/trades/new",
  "/trades/00000000-0000-4000-8000-000000000000",
  "/analytics",
  "/review",
  "/settings",
  "/import",
];
export const SHELL_CACHE = "app-shells";

async function warmShells() {
  if (!("caches" in window) || sessionStorage.getItem("shells-warm")) return;
  const cache = await caches.open(SHELL_CACHE);
  for (const path of SHELLS) {
    const res = await fetch(path, { cache: "no-store" }).catch(() => null);
    // A redirect means the session ended: never cache the login page as a shell.
    if (!res?.ok || res.redirected) return;
    await cache.put(path, res);
  }
  sessionStorage.setItem("shells-warm", "1");
}

/** Starts sync for the signed-in app and caches the app shells. */
export function AppSync() {
  useEffect(() => {
    void startAutoSync().then(() => {
      if (navigator.onLine) void warmShells();
    });
  }, []);
  return null;
}

/** Registers the service worker on every page, so the app installs from the login page too. */
export function Worker() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    if (process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    } else {
      // A worker left from a production run would serve stale files in development.
      void navigator.serviceWorker
        .getRegistrations()
        .then((all) => all.forEach((r) => void r.unregister()));
    }
  }, []);
  return null;
}
