/**
 * Sino de avisos: comunicados da DeltaTV e avisos automáticos do painel (pagamentos, créditos, renovação,
 * chamados, convites e vencimento). Confere o servidor a cada 45 s com o painel aberto; aviso novo aparece
 * na hora (mensagem na tela, som e notificação do navegador, se estiverem ligados em Suporte > Avisos).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { rp } from './api.js';
import { beep, getPrefs, permission } from './chatAlerts.js';
import { ago } from './format.js';
import { Icon } from './icons.jsx';
import { useUi } from './ui.jsx';

const POLL_MS = 45000;
const ICON = { payment: 'wallet', credits: 'layers', renewal: 'calendar', 'due-sync': 'calendar', ticket: 'message-circle', network: 'users', plan: 'hourglass', comunicado: 'megaphone' };
const TONE = { success: 'ok', warning: 'bad', important: 'warn', info: 'info' };

function useOutside(ref, onOut) {
  useEffect(() => {
    const on = (e) => { if (ref.current && !ref.current.contains(e.target)) onOut(); };
    document.addEventListener('mousedown', on);
    return () => document.removeEventListener('mousedown', on);
  }, [ref, onOut]);
}

export default function Bell() {
  const { toast, form } = useUi();
  const [open, setOpen] = useState(false);
  const [data, setData] = useState(null);
  const ref = useRef(null);
  const seen = useRef(null); // ids já vistos: só avisa o que chegou depois que o painel abriu
  const close = useCallback(() => setOpen(false), []);
  useOutside(ref, close);

  const load = useCallback(async () => {
    try {
      const r = await rp('/notifications', { query: { limit: 20 } });
      const rows = r?.data || [];
      if (seen.current) {
        const fresh = rows.filter((n) => !n.readAt && !seen.current.has(n.id));
        if (fresh.length) {
          const first = fresh[0];
          toast(fresh.length === 1 ? `${first.title}` : `${fresh.length} avisos novos`, first.severity === 'warning' ? 'bad' : 'ok');
          const prefs = getPrefs();
          if (prefs.sound) beep();
          if (prefs.on && permission() === 'granted' && document.hidden) {
            try {
              const n = new Notification(first.title || 'Aviso do painel', { body: first.message || '', tag: `aviso-${first.id}`, icon: '/brand.svg?v=2' });
              n.onclick = () => { window.focus(); n.close(); if (first.link) window.location.hash = first.link; };
            } catch { /* sem notificação neste aparelho */ }
          }
        }
      }
      seen.current = new Set(rows.map((n) => n.id));
      setData(r);
    } catch { setData((d) => d || { data: [] }); }
  }, [toast]);

  useEffect(() => {
    let timer;
    const tick = async () => { await load(); timer = setTimeout(tick, POLL_MS); }; // também com a aba em segundo plano (notificação do navegador)
    tick();
    const now = () => { clearTimeout(timer); tick(); };
    window.addEventListener('focus', now);
    window.addEventListener('data-changed', now); // pagamento, renovação ou repasse feito no próprio painel
    return () => { clearTimeout(timer); window.removeEventListener('focus', now); window.removeEventListener('data-changed', now); };
  }, [load]);

  const rows = data?.data || [];
  const unread = data?.unread ?? rows.filter((n) => !n.readAt).length;
  const markAll = async () => { await rp('/notifications/read-all', { method: 'POST', body: {} }).catch(() => {}); load(); };
  // Limpa até o aviso mais novo da lista: se chegar outro nesse instante, ele continua aparecendo.
  const clear = async () => {
    const upTo = rows[0]?.createdAt;
    setOpen(false);
    if (await form({
      title: 'Limpar avisos?', submit: 'Sim, limpar', cancel: 'Não', danger: true,
      text: `Tira do sino todos os avisos e comunicados.${unread ? ` ${unread === 1 ? '1 ainda não foi lido' : `${unread} ainda não foram lidos`}.` : ''} Os próximos continuam chegando.`,
      onSubmit: () => rp('/notifications/clear', { method: 'POST', body: { upTo } }),
    })) { toast('Avisos limpos.'); window.dispatchEvent(new Event('data-changed')); }
  };
  const pick = async (n) => {
    if (!n.readAt) { setData((d) => ({ ...d, unread: Math.max(0, (d?.unread || 1) - 1), data: d.data.map((x) => (x.id === n.id ? { ...x, readAt: new Date().toISOString() } : x)) })); rp(`/notifications/${n.id}/read`, { method: 'PATCH' }).catch(() => {}); }
    if (n.link) { setOpen(false); window.location.hash = n.link; }
  };

  return (
    <div className="bell-wrap" ref={ref}>
      <button className="btn ghost icon-only bell-btn" type="button" aria-haspopup="true" aria-expanded={open} aria-label={unread ? `Avisos: ${unread} novo(s)` : 'Avisos'} onClick={() => { setOpen(!open); if (!open) load(); }}>
        <Icon name="bell" />{unread > 0 && <span className="bell-count">{unread > 99 ? '99+' : unread}</span>}
      </button>
      {open && (
        <div className="pop bell-pop" role="region" aria-label="Avisos">
          <div className="pop-head"><b>Avisos</b>{unread > 0 && <button type="button" className="btn small ghost" onClick={markAll}>Marcar todos como lidos</button>}{rows.length > 0 && <button type="button" className="btn small ghost danger bell-clear" onClick={clear}><Icon name="trash-2" className="icon--sm" />Limpar</button>}</div>
          <div className="bell-list">
            {rows.length ? rows.map((n) => (
              <button type="button" key={n.id} className={`bell-item ${n.readAt ? '' : 'is-new'} ${n.link ? 'has-link' : ''}`} onClick={() => pick(n)}>
                <span className={`bell-ic tone-${TONE[n.severity] || 'info'}`}><Icon name={ICON[n.kind] || 'bell'} className="icon--sm" /></span>
                <span className="bell-text"><b>{n.title || 'Aviso'}</b><p>{n.message}</p><small>{ago(n.createdAt)}</small></span>
              </button>))
              : <p className="muted pad">Nenhum aviso por enquanto. Pagamentos, créditos, renovações e chamados aparecem aqui.</p>}
          </div>
        </div>
      )}
    </div>
  );
}
