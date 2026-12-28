const CACHE_NAME = 'j2me-h5-runtime-v6';
const CORE_ASSETS = [
  './',
  './index.html',
  './play.html',
  './main.html',
  './style.css',
  './tabs.css',
  './tabs.js',
  './audio.js',
  './games.js',
  './jar-parser.js',
  './app.js',
  './manifest.webmanifest',
  './style/main.css',
  './style/lcdui.css',
  './config/i18n.js',
  './config/default.js',
  './config/settings.js',
  './config/localjars.js',
  './config/urlparams.js',
  './screen.js',
  './keymap.js',
  './files.js',
  './panel.js',
  './btroom.js',
  './libs/encoding.js',
  './libs/webaudio-tinysynth.min.js',
  './libs/BenzAMRRecorder.min.js',
  './bld/native.js',
  './bld/j2me.js',
  './bld/main-all.js',
  './bld/lcdui.js',
  './bld/net.js',
  './bld/bt.js',
  './bld/media.js',
  './bld/micro3d.js',
  './bld/m3g.js',
  './bld/m3g.wasm',
  './java/classes.jar',
];

const IMMUTABLE_PATTERN = /\/(java\/classes\.jar|bld\/m3g\.wasm|libs\/)/;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  if (IMMUTABLE_PATTERN.test(url.pathname)) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        if (cached) return cached;
        return fetch(event.request).then((resp) => {
          if (resp && resp.status === 200) {
            const clone = resp.clone();
            caches.open(CACHE_NAME).then((c) => c.put(event.request, clone));
          }
          return resp;
        });
      })
    );
    return;
  }

  event.respondWith(
    fetch(event.request).then((resp) => {
      if (resp && resp.status === 200) {
        const clone = resp.clone();
        caches.open(CACHE_NAME).then((c) => c.put(event.request, clone));
      }
      return resp;
    }).catch(() => caches.match(event.request, { ignoreSearch: true }))
  );
});
