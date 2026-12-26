/* App instalável. Sempre busca na internet primeiro (atualizou o painel, o celular pega); o cache só cobre queda
   de rede. Respostas da API e de outros endereços nunca são guardadas. */
const CACHE = 'revenda-pro-v2';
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
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  const old = (await caches.keys()).filter((k) => k !== CACHE);
  await Promise.all(old.map((k) => caches.delete(k)));
  await self.clients.claim();
  // Veio de uma versão anterior: as abas abertas ainda mostram o painel velho. Recarrega uma vez.
  if (old.length) for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(c.url).catch(() => {});
})()));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  const page = e.request.mode === 'navigate';
  const asset = url.pathname.startsWith('/assets/') || /\.(png|svg|webmanifest)$/.test(url.pathname);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin || (!page && !asset)) return;
  const key = page ? '/' : e.request;
  // A página nunca vem do cache do navegador: sem isso ele podia repetir a versão antiga por dias.
  e.respondWith((page ? fetch(e.request.url, { cache: 'no-cache', credentials: 'same-origin' }) : fetch(e.request)).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(key, copy)); }
    return res;
  }).catch(async () => (await caches.match(key, { ignoreVary: true })) || Response.error()));
});
