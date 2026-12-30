import { useEffect, useState } from 'react';
import { rp } from './api.js';
import { useFeature } from './features.jsx';

/* Foto de perfil do WhatsApp dos clientes. O servidor devolve na hora os links guardados; os que faltam ele busca, e a tela pergunta de novo. */
const known = new Map(); // só enquanto o painel está aberto
const FAST_MS = 5000, SLOW_MS = 15000, MAX_TRIES = 100;

/** Já deixa aberta a ligação com o servidor de fotos do WhatsApp: a primeira foto aparece antes. */
function preconnect() {
  if (document.getElementById('wa-photos-link')) return;
  document.head.append(Object.assign(document.createElement('link'), { id: 'wa-photos-link', rel: 'preconnect', href: 'https://pps.whatsapp.net' }));
}

/** Fotos dos clientes da página: `photoOf(clientId)` devolve o link ou null. */
export function usePhotos(rows) {
  const on = useFeature('fotos-whatsapp');
  const [, redraw] = useState(0);
  const ids = on ? rows.filter((c) => c.clientId && c.phone).map((c) => c.clientId).join() : '';
  useEffect(() => { if (on) preconnect(); }, [on]);
  useEffect(() => {
    if (!ids) return undefined;
    let timer; let live = true; let tries = 0;
    const list = ids.split(',').slice(0, 50);
    const ask = async () => {
      if (document.hidden) { timer = setTimeout(ask, SLOW_MS); return; }
      const r = await rp('/whatsapp/photos', { method: 'POST', body: { clientIds: list } }).catch(() => null);
      if (!live || !r) return;
      if (!r.enabled) known.clear(); else for (const [id, url] of Object.entries(r.photos)) known.set(id, url);
      redraw((n) => n + 1);
      if (r.pending > 0 && ++tries < MAX_TRIES) timer = setTimeout(ask, tries < 20 ? FAST_MS : SLOW_MS);
    };
    ask();
    return () => { live = false; clearTimeout(timer); };
  }, [ids]);
  return (id) => (on && known.get(id)) || null;
}
