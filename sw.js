// Guarda la app en el móvil para que funcione sin conexión.
// Cambiar el itinerario (index.html) no requiere tocar nada aquí: la página siempre se pide
// primero a internet. Si cambian el icono o el manifest, sube el número de CACHE_NAME.
// Todas las webs de tonyvila.github.io comparten almacenamiento: tocar solo cachés con este prefijo.
const CACHE_PREFIX = 'calasparra-';
const CACHE_NAME = CACHE_PREFIX + 'v2';
const APP_FILES = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
];
// Con poca cobertura, pasado este tiempo se enseña la copia guardada.
const NETWORK_TIMEOUT_MS = 3000;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_FILES))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(names
        .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
        .map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(event));
  } else {
    event.respondWith(caches.match(request).then((cached) => cached || fetch(request)));
  }
});

// La página: la versión de internet si llega a tiempo, si no la copia guardada.
// Se guarda una sola copia por página, sin lo que va tras «?» (p. ej. ?fbclid=… al abrir el enlace
// desde Facebook o Instagram), para que sin conexión no salga una copia antigua de otra dirección.
// La versión de internet se guarda aunque llegue tarde: waitUntil mantiene vivo el service worker hasta entonces.
function networkFirst(event) {
  const { request } = event;
  const fromNetwork = fetch(request);
  fromNetwork.catch(() => {}); // si gana la copia guardada y luego falla la red, que no salga un error

  // Se clona antes de devolver la respuesta, mientras su contenido aún no se ha leído.
  event.waitUntil(fromNetwork
    .then((response) => {
      if (!response.ok) return undefined;
      const copy = response.clone();
      return caches.open(CACHE_NAME).then((cache) => cache.put(pageKey(request), copy));
    })
    .catch(() => {}));

  return Promise.race([fromNetwork, timeout(NETWORK_TIMEOUT_MS)]).catch(async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = (await cache.match(pageKey(request))) || (await cache.match('./'));
    return cached || fromNetwork;
  });
}

function pageKey(request) {
  const url = new URL(request.url);
  url.search = '';
  url.hash = '';
  return url.href;
}

function timeout(ms) {
  return new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms));
}
