/*
 * eCourier courier-portal service worker (scope: /v/).
 *
 * Deliberately small: hashed build assets and icons are served cache-first; pages are always
 * fetched from the network and never stored (they depend on the session cookie); /api/ requests are
 * never touched. When a page navigation fails offline, a short Arabic offline screen is shown.
 */
const VERSION = 'ecourier-portal-v1';
const ASSET_CACHE = `${VERSION}-assets`;

self.addEventListener('install', () => {
  self.skipWaiting();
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
<meta name="viewport" content="width=device-width,initial-scale=1"><title>لا يوجد اتصال</title>
<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#F8FAFC;color:#0B132B;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;text-align:center;padding:24px}
main{max-width:360px}h1{font-size:22px;margin:16px 0 8px}p{color:#5B6B80;line-height:1.7;margin:0 0 20px}
button{min-height:44px;padding:0 20px;border:0;border-radius:8px;background:#FF5A1F;color:#fff;font:inherit;font-weight:600}
.dot{width:56px;height:56px;border-radius:14px;background:#0B132B;margin:0 auto;display:flex;align-items:center;justify-content:center}
.dot i{display:block;width:18px;height:18px;border-radius:50%;background:#FF5A1F}</style></head>
<body><main><div class="dot"><i></i></div><h1>لا يوجد اتصال بالإنترنت</h1>
<p>تحتاج إلى اتصال لعرض حساباتك. تأكد من البيانات أو الواي فاي ثم أعد المحاولة.</p>
<button onclick="location.reload()">إعادة المحاولة</button></main></body></html>`;

function isCacheableAsset(url) {
  return url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/icons/');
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
