/*
 * WIRED/SYS offline support.
 * - Pages: network first, so you always get the newest copy; the last copy is kept for offline use.
 * - Build files (/_next/static) and icons: cache first, since their names change whenever they do.
 * - Nothing else (API calls, other sites) is touched.
 */

const VERSION = "v1";
const PAGES = `wired-pages-${VERSION}`;
const ASSETS = `wired-assets-${VERSION}`;
const OFFLINE_URL = "/offline";
const PRECACHE = ["/", "/category/favorites", OFFLINE_URL];
const STATIC_FILES = ["/manifest.webmanifest", "/app-icon/192", "/app-icon/512"];

/** Saves a page and the build files it needs, so it can render with no connection. */
async function savePage(url) {
  const res = await fetch(url, { credentials: "same-origin" });
  if (!res.ok) return;
  const pages = await caches.open(PAGES);
  await pages.put(url, res.clone());
  const html = await res.text();
  const files = [...new Set([...html.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+)"/g)].map((m) => m[1]))];
  const assets = await caches.open(ASSETS);
  await Promise.all(
    files.map(async (file) => {
      if (await assets.match(file)) return;
      const r = await fetch(file).catch(() => null);
      if (r && r.ok) await assets.put(file, r);
    }),
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      await Promise.all(PRECACHE.map((url) => savePage(url).catch(() => {})));
      const assets = await caches.open(ASSETS);
      await Promise.all(STATIC_FILES.map((url) => assets.add(url).catch(() => {})));
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([PAGES, ASSETS]);
      for (const name of await caches.keys()) {
        if (name.startsWith("wired-") && !keep.has(name)) await caches.delete(name);
      }
      await self.clients.claim();
    })(),
  );
});

function isStaticFile(url) {
  return (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname.startsWith("/app-icon/") ||
    url.pathname === "/apple-icon" ||
    url.pathname === "/manifest.webmanifest"
  );
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          const fresh = await fetch(request);
          if (fresh.ok) {
            const pages = await caches.open(PAGES);
            pages.put(url.pathname, fresh.clone());
            // Also keep the build files this page needs, in the background.
            event.waitUntil(savePage(url.pathname).catch(() => {}));
          }
          return fresh;
        } catch {
          const pages = await caches.open(PAGES);
          return (await pages.match(url.pathname)) || (await pages.match(OFFLINE_URL)) || Response.error();
        }
      })(),
    );
    return;
  }

  if (isStaticFile(url)) {
    event.respondWith(
      (async () => {
        const assets = await caches.open(ASSETS);
        const hit = await assets.match(request);
        if (hit) return hit;
        const res = await fetch(request);
        if (res.ok) assets.put(request, res.clone());
        return res;
      })(),
    );
  }
});
