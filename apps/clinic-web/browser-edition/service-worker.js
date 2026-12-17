// Keep this worker network-only. The clinic shell requires a live session and
// the worker must never store runtime config or authenticated clinic responses.
self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const requestUrl = new URL(request.url);
  if (requestUrl.origin !== self.location.origin) return;
  if (requestUrl.pathname === '/runtime-config.js'
    || requestUrl.pathname === '/v1'
    || requestUrl.pathname.startsWith('/v1/')) return;

  // A network-only response provides a fetch handler for older install flows,
  // while every asset remains fresh and no response enters Cache Storage.
  event.respondWith(fetch(request));
});
