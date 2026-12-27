/* OneHub Safe Service Worker — Instant Vendor Chunk Caching & Network-First App/IDE Updates */
'use strict';

const CACHE_NAME = 'onehub-ide-static-v3';

function isBypassPath(url) {
  const p = url.pathname;
  if (p.includes('/api/') || p.includes('/mmo') || p.includes('/uploads/')) return true;
  if (p.endsWith('.sb3')) return true;
  return false;
}

// Heavy truly-immutable vendor/media chunks (NOT the main patched editor.*.js bundle!)
function isImmutableCacheFirstAsset(url) {
  const p = url.pathname;
  if (isBypassPath(url)) return false;
  if (p.includes('/editor/js/onehub1/')) {
    // Always Network-First for the main editor bundle so fixes take effect immediately
    if (/\/editor\.[a-f0-9]+\.js$/i.test(p)) return false;
    return true;
  }
  if (p.endsWith('/player/scaffolding-min.js')) return true;
  if (p.includes('/editor/static/assets/') || p.includes('/editor/static/blocks-media/')) return true;
  if (p.includes('/assets/')) return true;
  return false;
}

function isNetworkFirstAsset(url) {
  const p = url.pathname;
  if (isBypassPath(url)) return false;
  if (p.endsWith('.js') || p.endsWith('.css') || p.endsWith('.html') || p.endsWith('/')) return true;
  return false;
}

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  // Never intercept Range requests (avoids 206 Partial Content cache.put failures)
  if (req.headers && req.headers.has('range')) return;

  let url;
  try {
    url = new URL(req.url);
  } catch (_) {
    return;
  }
  if (url.origin !== self.location.origin) return;
  if (isBypassPath(url)) return;

  // Cache-First for immutable vendor chunks & static media
  if (isImmutableCacheFirstAsset(url)) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(req);
        if (cached) return cached;
        const resp = await fetch(req);
        if (resp && resp.ok && resp.status === 200 && resp.type === 'basic') {
          cache.put(req, resp.clone()).catch(() => {});
        }
        return resp;
      })
    );
    return;
  }

  // Network-First with safe cache fallback for HTML / editor bundle / extensions / CSS / JS
  if (isNetworkFirstAsset(url)) {
    event.respondWith(
      fetch(req)
        .then((resp) => {
          if (resp && resp.ok && resp.status === 200 && resp.type === 'basic') {
            const copy = resp.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy).catch(() => {}));
          }
          return resp;
        })
        .catch(async () => {
          const cached = await caches.match(req);
          return cached || Response.error();
        })
    );
  }
});
