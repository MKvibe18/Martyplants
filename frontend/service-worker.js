/*
  Service Worker (offline support)

  What it does:
  - On install: caches the "app shell" (HTML/CSS/JS/manifest)
  - On fetch: serves cached files when offline

  Notes:
  - Service workers only work on HTTPS (or localhost in dev).
  - If you change cached files, bump CACHE_VERSION to force updates.
*/

const CACHE_VERSION = "v34";
const CACHE_NAME = `plant-care-${CACHE_VERSION}`;

// Files we want available offline.
// Keep this list small and only include "core" files.
const APP_SHELL = [
  "./",
  "index.html",
  "style.css",
  "app.js",
  "manifest.json",
  "favicon.ico",
  "icon.svg",
  "icon-192.png",
  "assets/photos/schefflera.png",
  "assets/photos/schefflera-recovery.png",
  "assets/photos/calathea.png",
  "assets/photos/ficus-audrey.png",
  "assets/photos/epipremnum.png",
  "assets/avatars/schefflera-happy.png",
  "assets/avatars/schefflera-recovery.png",
  "assets/avatars/calathea-happy.png",
  "assets/avatars/ficus-audrey-happy.png",
  "assets/avatars/epipremnum-happy.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      await cache.addAll(APP_SHELL);
      // Activate the new service worker immediately (no waiting).
      self.skipWaiting();
    })(),
  );
});

self.addEventListener("message", (event) => {
  // Allows the page to tell the SW to activate immediately.
  // Used for a friendly "Update available → Refresh" UX.
  if (event?.data?.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      // Remove old caches from previous versions.
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith("plant-care-") && key !== CACHE_NAME)
          .map((key) => caches.delete(key)),
      );

      // Take control of all open pages right away.
      self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Only handle requests from our own origin.
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);

      // For navigation (loading pages), try network first, then fallback to cached index.
      // This is helpful if you later add routes or refresh while offline.
      if (request.mode === "navigate") {
        try {
          const networkResponse = await fetch(request);
          cache.put(request, networkResponse.clone());
          return networkResponse;
        } catch {
          return (await cache.match("/index.html")) ?? (await cache.match("/"));
        }
      }

      // For everything else (CSS/JS), try cache first, then network.
      const cached = await cache.match(request);
      if (cached) return cached;

      try {
        const networkResponse = await fetch(request);
        cache.put(request, networkResponse.clone());
        return networkResponse;
      } catch {
        // If it's not cached and we're offline, the request fails.
        return new Response("Offline", {
          status: 503,
          headers: { "Content-Type": "text/plain; charset=utf-8" },
        });
      }
    })(),
  );
});

