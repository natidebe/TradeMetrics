"use client";
import { useEffect } from "react";
export function Worker() {
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        /* Journal remains available online. */
      });
    }
  }, []);
  return null;
}
