/*
 * Service worker: uygulamayı internetsiz çalıştırır.
 * Strateji: "önbellekten sun, arkada güncelle" (stale-while-revalidate).
 *  - İlk kurulumda tüm dosyalar önbelleğe alınır.
 *  - Sonraki açılışlarda dosyalar anında önbellekten gelir; internet varsa
 *    arkada yenisi indirilir ve bir sonraki açılışta kullanılır.
 * Dosya listesini değiştirirseniz CACHE sürümünü artırın (v1 → v2).
 */
const CACHE = 'hesap-makinesi-v1';
const ASSETS = [
  './',
  './index.html',
  './style.css',
  './script.js',
  './manifest.webmanifest',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  if (new URL(req.url).origin !== self.location.origin) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(req, { ignoreSearch: true });

    const fromNetwork = fetch(req)
      .then((res) => {
        if (res && res.ok && res.type === 'basic') cache.put(req, res.clone());
        return res;
      })
      .catch(() => null);

    if (cached) {
      event.waitUntil(fromNetwork); // arkada güncelle
      return cached;
    }
    const res = await fromNetwork;
    if (res) return res;
    // İnternet yok ve önbellekte de yok: sayfa isteğiyse ana sayfayı ver
    if (req.mode === 'navigate') {
      const shell = await cache.match('./index.html');
      if (shell) return shell;
    }
    return Response.error();
  })());
});
