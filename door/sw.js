// The door page kept on the phone (daylihq.co.uk/door/): once opened with
// signal, it opens again without (the guest list is kept by door-scan.js).
// Fresh copies are used whenever there's signal; the server is never cached.
const CACHE = 'dayli-door-1';
const FILES = [
  '/door/',
  '/app/style.css',
  '/app/door-scan.js',
  '/app/vendor/jsQR.js',
  '/config.js',
  '/img/icon.svg',
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      return c.addAll(FILES);
    }),
  );
  self.skipWaiting();
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys
          .filter(function (k) {
            return k !== CACHE;
          })
          .map(function (k) {
            return caches.delete(k);
          }),
      );
    }),
  );
  self.clients.claim();
});

self.addEventListener('fetch', function (e) {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const path = url.pathname === '/door/index.html' ? '/door/' : url.pathname;
  if (FILES.indexOf(path) < 0) return;
  // Signal first (a fresh copy, kept); the kept copy when there's none.
  e.respondWith(
    fetch(e.request).then(
      function (res) {
        const copy = res.clone();
        caches.open(CACHE).then(function (c) {
          c.put(path, copy);
        });
        return res;
      },
      function () {
        return caches.match(path);
      },
    ),
  );
});
