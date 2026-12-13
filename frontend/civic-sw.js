// Cache public presentation assets only. Account pages and requests always go to the network.
const cacheName = 'sih25031-ui-2';
const asset = /^\/(?:ui\/(?:(?:logo-mark|logo-horizontal(?:-white)?|favicon)\.svg|(?:apple-touch-icon|icon-(?:maskable-)?(?:192|512)|favicon-32)\.png|fonts\/noto-sans-(?:latin|devanagari)-wght-normal\.woff2)|landing\/(?:roles|indore)\.svg)$/;
self.addEventListener('fetch', event => {
    const url = new URL(event.request.url);
    if (event.request.method !== 'GET' || url.origin !== location.origin || url.search || !asset.test(url.pathname)) return;
    event.respondWith((async () => {
        const cache = await caches.open(cacheName);
        const hit = await cache.match(event.request);
        if (hit) return hit;
        const response = await fetch(event.request);
        if (response.ok) await cache.put(event.request, response.clone());
        return response;
    })());
});
