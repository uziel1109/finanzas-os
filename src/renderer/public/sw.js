// Service worker de FINANZAS OS (versión web): permite abrir la app sin conexión y se actualiza solo.
// - Cada publicación trae su propio identificador y la lista de sus archivos: al instalarse los guarda todos,
//   así la versión nueva funciona completa aunque después abras la app sin conexión.
// - Página: primero la red (con tiempo límite). Si tarda, se abre la copia guardada, pero la descarga sigue y queda
//   lista para la próxima vez (antes se descartaba y la app podía quedarse en una versión vieja).
// - Archivos con huella en /assets/ (nunca cambian): primero la caché.
// Solo guarda archivos de la propia app; tus datos nunca pasan por aquí.
const VERSION = '__BUILD__';
const CACHE = `finanzasos-app-${VERSION}`;
const ARCHIVOS = [/* __ARCHIVOS__ */];
const NAV_TIMEOUT_MS = 5000;

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then(async (c) => {
      await c.addAll(['./', './index.html', './manifest.webmanifest', './icons/apple-touch-icon.png', './icons/icon-192.png']);
      // Los archivos de la versión: si alguno falla, se descarga cuando se use.
      await Promise.all(ARCHIVOS.map((a) => c.add(a).catch(() => {})));
    }),
  );
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('finanzasos-app-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('message', (e) => {
  if (e.data === 'version') e.source?.postMessage({ tipo: 'version', version: VERSION });
});

const timeout = (ms) => new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms));

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    const red = caches.open(CACHE).then(async (cache) => {
      const res = await fetch(req, { cache: 'no-cache' });
      if (res.ok) await cache.put('./index.html', res.clone());
      return res;
    });
    // Aunque gane la copia guardada, la descarga de la página termina y queda para la próxima vez.
    e.waitUntil(red.catch(() => {}));
    e.respondWith(
      Promise.race([red, timeout(NAV_TIMEOUT_MS)]).catch(async () => {
        const cache = await caches.open(CACHE);
        return (await cache.match('./index.html')) || (await cache.match('./')) || Response.error();
      }),
    );
    return;
  }

  if (url.pathname.includes('/assets/')) {
    e.respondWith(
      caches.open(CACHE).then(async (cache) => {
        const cached = await cache.match(req);
        if (cached) return cached;
        const res = await fetch(req);
        if (res.ok) cache.put(req, res.clone());
        return res;
      }),
    );
    return;
  }

  e.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const cached = await cache.match(req);
      const network = fetch(req)
        .then((res) => {
          if (res.ok) cache.put(req, res.clone());
          return res;
        })
        .catch(() => cached);
      return cached || network;
    }),
  );
});
