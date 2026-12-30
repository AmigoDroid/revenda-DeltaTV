import { useEffect, useState } from 'react';
import { rp } from './api.js';
import { useFeature } from './features.jsx';

/* Foto de perfil do WhatsApp dos clientes. O servidor devolve só o link e pergunta aos poucos: a tela busca de novo enquanto faltar alguma. */
const known = new Map(); // só enquanto o painel está aberto
const AGAIN_MS = 4000, MAX_TRIES = 100;

/** Links das fotos dos clientes da página: `photoOf(clientId)`. Sem a novidade, desligado ou sem robô, devolve sempre null. */
export function usePhotos(rows) {
  const on = useFeature('fotos-whatsapp');
  const [, redraw] = useState(0);
  const ids = on ? rows.filter((c) => c.clientId && c.phone).map((c) => c.clientId).join() : '';
  useEffect(() => {
    if (!ids) return undefined;
    let timer; let live = true; let tries = 0;
    const ask = async () => {
      if (document.hidden) { timer = setTimeout(ask, AGAIN_MS); return; }
      const r = await rp('/whatsapp/photos', { method: 'POST', body: { clientIds: ids.split(',').slice(0, 50) } }).catch(() => null);
      if (!live || !r) return;
      if (!r.enabled || !r.connected) known.clear(); else for (const [id, url] of Object.entries(r.photos)) known.set(id, url);
      redraw((n) => n + 1);
      if (r.pending > 0 && ++tries < MAX_TRIES) timer = setTimeout(ask, AGAIN_MS);
    };
    ask();
    return () => { live = false; clearTimeout(timer); };
  }, [ids]);
  return (id) => (on && known.get(id)) || null;
}
