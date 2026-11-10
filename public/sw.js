/*
 * eCourier courier-portal service worker (scope: /v/).
 *
 * Only public immutable assets are cache-first. Navigations stay network-only because they depend
 * on the session cookie, and every /api/ request is ignored before cache handling.
 */
const VERSION = 'ecourier-portal-v2';
const ASSET_CACHE = `${VERSION}-assets`;
const PUBLIC_BRAND_ICON = '/brand/icon/ecourier-icon.svg';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(ASSET_CACHE)
      .then((cache) => cache.add(PUBLIC_BRAND_ICON))
      .catch(() => undefined)
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith('ecourier-portal-') && key !== ASSET_CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

const OFFLINE_HTML = `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>لا يوجد اتصال | eCourier</title>
<style>:root{color-scheme:light dark}body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#EEF1F7;color:#0B1B33;font-family:system-ui,-apple-system,"Segoe UI",sans-serif;text-align:center;padding:24px;box-sizing:border-box}
main{max-width:360px}img{display:block;width:64px;height:64px;margin:0 auto}h1{font-size:22px;margin:16px 0 8px}p{color:#5B6780;line-height:1.7;margin:0 0 20px}
button{min-height:44px;padding:0 20px;border:2px solid #B24A00;border-radius:8px;background:#FF7A1A;color:#1A0A00;font:inherit;font-weight:700}
@media(prefers-color-scheme:dark){body{background:#0A1426;color:#EAF0FA}p{color:#9AA9C4}button{background:#6C97F0;border-color:#6C97F0;color:#06101F}}</style></head>
<body><main><img src="${PUBLIC_BRAND_ICON}" alt="eCourier"><h1>لا يوجد اتصال بالإنترنت</h1>
<p>تحتاج إلى اتصال لعرض حساباتك. تأكد من البيانات أو الواي فاي ثم أعد المحاولة.</p>
<button onclick="location.reload()">إعادة المحاولة</button></main></body></html>`;

function isCacheableAsset(url) {
  return url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/icons/') || url.pathname.startsWith('/brand/');
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  if (isCacheableAsset(url)) {
    event.respondWith(
      caches.open(ASSET_CACHE).then((cache) =>
        cache.match(request).then(
          (hit) =>
            hit ||
            fetch(request).then((response) => {
              if (response.ok) cache.put(request, response.clone());
              return response;
            })
        )
      )
    );
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() => new Response(OFFLINE_HTML, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } }))
    );
  }
});
