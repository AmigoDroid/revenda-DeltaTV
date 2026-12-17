/* App instalável. Sempre busca na internet primeiro (atualizou o painel, o celular pega); o cache só cobre queda
   de rede. Respostas da API e de outros endereços nunca são guardadas. */
const CACHE = 'revenda-pro-v1';
// Guarda a página e os arquivos que ela usa já na instalação.
self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(async (c) => {
    const res = await fetch('/', { cache: 'no-cache' });
    const files = (await res.clone().text()).match(/\/assets\/[^"']+/g) || [];
    await c.put('/', res);
    await c.addAll(files);
  }));
});
self.addEventListener('activate', (e) => e.waitUntil(caches.keys()
  .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
  .then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  const page = e.request.mode === 'navigate';
  const asset = url.pathname.startsWith('/assets/') || /\.(png|svg|webmanifest)$/.test(url.pathname);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin || (!page && !asset)) return;
  const key = page ? '/' : e.request;
  e.respondWith(fetch(e.request).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(key, copy)); }
    return res;
  }).catch(async () => (await caches.match(key, { ignoreVary: true })) || Response.error()));
});
