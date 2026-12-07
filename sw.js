/* =========================================================================
 * Wi-Fi 3D 互動實驗室 — Service Worker
 * -------------------------------------------------------------------------
 * 策略：
 *   1. 頁面導覽（HTML）    → Network First：有網路就拿最新版，離線用快取
 *   2. 本站 CSS／JS／圖示   → Stale-While-Revalidate：先用快取，背景更新
 *   3. CDN 函式庫（有版號） → Cache First：版本固定，快取後不再下載
 *   4. Google Fonts         → Stale-While-Revalidate
 * 修改檔案後如果希望使用者立即更新，請把 VERSION 加 1。
 * ========================================================================= */
const VERSION = 'v2.0.0';
const APP_CACHE = `wifi3d-app-${VERSION}`;
const CDN_CACHE = 'wifi3d-cdn-v1';
const FONT_CACHE = 'wifi3d-fonts-v1';

const APP_SHELL = [
  './',
  './index.html',
  './css/style.css',
  './js/data.js',
  './js/engine.js',
  './js/scene.js',
  './js/ui.js',
  './js/pwa.js',
  './manifest.webmanifest',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png'
];

const CDN_ASSETS = [
  'https://cdn.jsdelivr.net/npm/three@0.128.0/build/three.min.js',
  'https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js'
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const app = await caches.open(APP_CACHE);
    await app.addAll(APP_SHELL);
    // CDN 失敗不影響安裝（例如學校網路封鎖），之後瀏覽時會再補快取
    const cdn = await caches.open(CDN_CACHE);
    await Promise.all(CDN_ASSETS.map(async url => {
      if (await cdn.match(url)) return;
      try {
        const res = await fetch(url, { mode: 'cors' });
        if (res.ok) await cdn.put(url, res);
      } catch (e) { /* 忽略 */ }
    }));
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keep = [APP_CACHE, CDN_CACHE, FONT_CACHE];
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith('wifi3d-') && !keep.includes(k)).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

async function networkFirst(request) {
  const cache = await caches.open(APP_CACHE);
  try {
    const res = await fetch(request);
    if (res.ok) cache.put('./index.html', res.clone());
    return res;
  } catch (e) {
    return (await cache.match(request, { ignoreSearch: true })) ||
           (await cache.match('./index.html')) ||
           new Response('<h1>目前離線</h1><p>請連上網路後重新整理。</p>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  }
}

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request, { ignoreSearch: cacheName === APP_CACHE });
  const network = fetch(request).then(res => {
    if (res && (res.ok || res.type === 'opaque')) cache.put(request, res.clone());
    return res;
  }).catch(() => null);
  return cached || (await network) || new Response('', { status: 504 });
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;
  try {
    const res = await fetch(request);
    if (res && (res.ok || res.type === 'opaque')) cache.put(request, res.clone());
    return res;
  } catch (e) {
    return new Response('', { status: 504 });
  }
}

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request));
  } else if (url.origin === self.location.origin) {
    event.respondWith(staleWhileRevalidate(request, APP_CACHE));
  } else if (url.hostname === 'cdn.jsdelivr.net' || url.hostname === 'cdnjs.cloudflare.com') {
    event.respondWith(cacheFirst(request, CDN_CACHE));
  } else if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(staleWhileRevalidate(request, FONT_CACHE));
  }
});
