/* ATLAS PWA v1 — no runtime caching or offline account access. */
'use strict';
const scope = new URL(self.registration.scope);
const offlineURL = new URL('pwa/offline.html', scope).href;
const cachePrefix = 'atlas-pwa-offline:' + scope.href + ':';
const cacheName = cachePrefix + 'v1';

self.addEventListener('install', event => {
  // Cache only the self-contained, public offline document. No session data.
  // Bump the cache version whenever this document changes.
  event.waitUntil((async () => {
    const response = await fetch(offlineURL, {
      cache: 'no-store',
      // A private preview requires its origin cookie. Pin the public file
      // so an auth screen or personalized response can never be cached.
      credentials: 'same-origin',
      integrity: 'sha256-hORh/vk6G1FvVhrwXOON16TzQGPjuXSD7ex4G5UVAcA=',
      redirect: 'error'
    });
    if (!response.ok) throw new Error('ATLAS offline page unavailable');
    const cache = await caches.open(cacheName);
    await cache.put(offlineURL, response);
  })());
  // Do not skipWaiting: an update must not interrupt a post or other draft.
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key =>
      key.startsWith(cachePrefix) && key !== cacheName
    ).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  // Only ATLAS entry-point navigations, never API/auth/Storage/media,
  // assets, mutations, cross-origin requests or arbitrary query responses.
  if (request.method !== 'GET' || request.mode !== 'navigate' ||
      url.origin !== scope.origin ||
      (url.pathname !== scope.pathname &&
       url.pathname !== new URL('index.html', scope).pathname)) return;

  event.respondWith((async () => {
    try {
      // Always request the current site. Never put HTML in Cache Storage.
      return await fetch(request, {cache: 'no-store'});
    } catch {
      // Cache Storage may be unavailable (quota or restricted context).
      const fallback = await caches.open(cacheName)
        .then(cache => cache.match(offlineURL)).catch(() => undefined);
      return fallback || new Response(
        'ATLAS: нет подключения к интернету. Проверьте сеть и обновите страницу.',
        {status: 503, headers: {'Content-Type': 'text/plain; charset=utf-8'}}
      );
    }
  })());
});
