"use client";

import { useEffect } from "react";

/** Registers the offline service worker (production only, so it never caches dev builds). */
export default function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // Not supported here (private window, blocked): the site works the same, just not offline.
    });
  }, []);
  return null;
}
