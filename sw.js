/* Офлайн и автообновление. VERSION меняет tools/stamp.py при каждом обновлении. */
const VERSION = '4958a1c37b';
const CORE = 'core-' + VERSION;   // приложение + звук: обновляется с каждой версией
const STROKES = 'strokes-v1';     // порядок черт (d/*.json): не меняется, кладём по мере открытия
const FONTS = 'fonts-v1';         // шрифты Google
const FILES = [
  './', 'index.html', 'app.js', 'data-zh.js', 'pwa.js', 'manifest.webmanifest', 'look.css', 'look.js', 'exam.js',
  ...['ink-moon', 'ink-bottom', 'ink-stars', 'porc-top', 'porc-waves', 'lantern-top', 'lantern-bottom'].map(n => `bg/${n}.svg`),
  'vendor/hanzi-writer.min.js', 'vendor/pinyin-pro.js',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/favicon-32.png', 'icons/apple-touch-icon.png',
  ...Array.from({ length: 16 }, (_, i) => `audio/${i}.json`),
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CORE)
    .then(c => c.addAll(FILES.map(u => new Request(u, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('core-') && k !== CORE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

async function fromCache(cacheName, req, opts) {
  const c = await caches.open(cacheName);
  const hit = await c.match(req, opts);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok || res.type === 'opaque') c.put(req, res.clone());
  return res;
}

async function staleWhileRevalidate(cacheName, req) {
  const c = await caches.open(cacheName);
  const hit = await c.match(req);
  const net = fetch(req).then(res => { if (res.ok || res.type === 'opaque') c.put(req, res.clone()); return res; }).catch(() => hit);
  return hit || net;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    if (req.mode === 'navigate') {
      e.respondWith(caches.open(CORE).then(c => c.match('index.html')).then(hit => hit || fetch(req)));
    } else if (url.pathname.includes('/d/')) {
      e.respondWith(fromCache(STROKES, req));
    } else {
      e.respondWith(fromCache(CORE, req, { ignoreSearch: true }));
    }
  } else if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(staleWhileRevalidate(FONTS, req));
  }
});
