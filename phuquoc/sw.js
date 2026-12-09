/* Phú Quốc Pocket Guide — 오프라인 캐시
 * Scope: ./  →  https://yoonia.github.io/YooNia/phuquoc/ (이 폴더 안에서만 동작)
 * 이 폴더 밖의 요청은 절대 가로채지 않습니다.
 */
var VERSION = 'pq-2026-12-09a';
var CACHE = 'phuquoc-' + VERSION;
var SCOPE_PATH = new URL('./', self.location).pathname; // '/YooNia/phuquoc/'

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE)
      .then(function (c) { return c.addAll(['./', './index.html']); })
      .catch(function () { /* precache is best-effort */ })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) {
        return k.indexOf('phuquoc-') === 0 && k !== CACHE; // only our own old caches
      }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;

  var url;
  try { url = new URL(req.url); } catch (err) { return; }

  if (url.origin !== self.location.origin) return;          // FX API / CDN 등은 건드리지 않음
  if (url.pathname.indexOf(SCOPE_PATH) !== 0) return;       // /YooNia/phuquoc/ 밖은 건드리지 않음

  /* 페이지 이동은 네트워크 우선, 끊기면 캐시로 */
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put('./index.html', copy); }).catch(function () {});
        }
        return res;
      }).catch(function () {
        return caches.match(req).then(function (hit) {
          return hit || caches.match('./index.html');
        });
      })
    );
    return;
  }

  /* 그 밖의 같은 폴더 자원은 캐시 우선 + 백그라운드 갱신 */
  e.respondWith(
    caches.match(req).then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (res) {
        if (res && res.ok && res.type === 'basic') {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copy); }).catch(function () {});
        }
        return res;
      });
    })
  );
});
