/* OneHub Lightweight Service Worker — Instant IDE & Player Static Chunk Caching */
'use strict';

const CACHE_NAME = 'onehub-ide-static-v2';

// Heavy immutable / static assets that benefit most from instant local caching
function isCacheFirstAsset(url) {
  const p = url.pathname;
  if (p.includes('/api/') || p.includes('/mmo') || p.includes('/uploads/')) return false;
  if (p.includes('/editor/js/onehub1/')) return true;
  if (p.endsWith('/player/scaffolding-min.js')) return true;
  if (p.includes('/editor/static/assets/') || p.includes('/editor/static/blocks-media/')) return true;
  if (p.includes('/assets/')) return true;
  return false;
}

function isNetworkFirstAsset(url) {
  const p = url.pathname;
  if (p.includes('/api/') || p.includes('/mmo') || p.includes('/uploads/')) return false;
  if (p.endsWith('.js') || p.endsWith('.css') || p.endsWith('.html') || p.endsWith('/')) return true;
  return false;
}

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try {
    url = new URL(req.url);
  } catch (_) {
    return;
  }
  if (url.origin !== self.location.origin) return;

  // Never intercept API or WebSocket endpoints
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/mmo')) return;

  // Cache-First for heavy IDE/player bundles & vector assets -> millisecond launches
  if (isCacheFirstAsset(url)) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(req);
        if (cached) return cached;
        const resp = await fetch(req);
        if (resp && resp.ok && resp.status === 200) {
          cache.put(req, resp.clone()).catch(() => {});
        }
        return resp;
      })
    );
    return;
  }

  // Network-First with cache fallback for HTML / community JS / CSS
  if (isNetworkFirstAsset(url)) {
    event.respondWith(
      fetch(req)
        .then((resp) => {
          if (resp && resp.ok && resp.status === 200) {
            const copy = resp.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy).catch(() => {}));
          }
          return resp;
        })
        .catch(() => caches.match(req))
    );
  }
});
