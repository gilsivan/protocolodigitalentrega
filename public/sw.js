/* PDE service worker: casca estatica apenas.
   Nunca guarda dados de entregas, login, protocolo do cliente nem API.
   Navegacao e sempre rede primeiro. Sem rede, mostra a pagina offline. */
const CACHE = "pde-casca-v1";
const CASCA = ["/offline.html", "/manifest.webmanifest", "/favicon.svg", "/icon-192.png", "/icon-512.png", "/apple-touch-icon.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(CASCA)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === "navigate") {
    event.respondWith(fetch(req).catch(() => caches.match("/offline.html")));
    return;
  }

  const estatico = /\.(?:png|jpg|jpeg|svg|ico|webmanifest|woff2?)$/.test(url.pathname);
  if (!estatico) return;
  event.respondWith(
    caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) {
        const copia = res.clone();
        caches.open(CACHE).then((cache) => cache.put(req, copia));
      }
      return res;
    })),
  );
});
