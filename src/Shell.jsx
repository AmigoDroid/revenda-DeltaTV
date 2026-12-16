import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from './icons.jsx';
import { PLATFORMS } from './config.js';
import { api, apiOr, isPanel, logout } from './lib/api.js';
import { copyText, fmtAgo, fmtDateTime } from './lib/format.js';
import { useUi } from './ui.jsx';
import ActivateForm from './pages/ActivateForm.jsx';

export const NAV = [
  ['painel', 'layout-dashboard', 'Painel'], ['dispositivos', 'monitor-smartphone', 'Dispositivos'], ['clientes', 'users', 'Clientes'],
  ['revendedores', 'briefcase', 'Minhas revendas'], ['dns', 'server', 'Servidores (DNS)'], ['codigos', 'ticket', 'Códigos'], ['pagamentos', 'wallet', 'Pagamentos da rede'],
  ['comprar', 'shopping-cart', 'Créditos'], ['relatorios', 'trending-up', 'Relatórios'], ['aparencia', 'palette', 'Aparência do app'], ['links', 'link', 'Links úteis'], ['tutoriais', 'list-video', 'Tutoriais'], ['faturamento', 'wallet', 'Faturamento'],
];

// Telas que não fazem parte do Painel de Revenda (recursos do painel do parceiro / rede de licenças).
const NOT_IN_PANEL = ['pagamentos', 'relatorios', 'problemas', 'aparencia', 'faturamento'];
/** Telas liberadas para a conta. Painel desativado: só o necessário para renovar. */
export function allowedPage(me, key) {
  if (!me.panel) return key !== 'pagamentos' || me.distributionRole === 'master';
  if (NOT_IN_PANEL.includes(key)) return false;
  const master = me.distributionRole === 'master';
  if (key === 'comprar') return master;
  if (key === 'revendedores' && !master) return false;
  return me.panelState !== 'disabled' || key === 'painel' || key === 'conta';
}

const useOutside = (ref, onOut) => useEffect(() => {
  const h = (e) => { if (ref.current && !ref.current.contains(e.target)) onOut(); };
  document.addEventListener('click', h); return () => document.removeEventListener('click', h);
}, [ref, onOut]);

/** Sino de avisos (fica ao lado da logo, como no Play+). */
function Bell() {
  const [rows, setRows] = useState(null);
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useOutside(ref, () => setOpen(false));
  const load = useCallback(() => api('/partner/notifications').then((r) => setRows(r.data || [])).catch(() => setRows([])), []);
  useEffect(() => { load(); }, [load]);
  const unread = (rows || []).filter((n) => !n.readAt).length;
  return (
    <div className="bell-wrap" ref={ref}>
      <button className="btn ghost icon-only bell-btn" type="button" aria-haspopup="true" aria-expanded={open} aria-label="Avisos" onClick={() => { setOpen(!open); if (!open) load(); }}>
        <Icon name="bell" />{unread > 0 && <span className="bell-count">{unread}</span>}
      </button>
      {open && (
        <div className="pop" role="region" aria-label="Avisos">
          <div className="pop-head"><b>Avisos</b>{unread > 0 && <button type="button" className="btn small ghost" onClick={async () => { await api('/partner/notifications/read-all', { method: 'POST' }).catch(() => {}); load(); }}>Marcar como lidos</button>}</div>
          {rows?.length ? rows.slice(0, 12).map((n) => (
            <div key={n.id} className={`bell-item ${n.readAt ? '' : 'is-new'}`} onClick={async () => { if (!n.readAt) { await api(`/partner/notifications/${n.id}/read`, { method: 'POST' }).catch(() => {}); load(); } }}>
              <b>{n.title || n.label || 'Aviso'}</b><p>{n.message}</p><small>{fmtAgo(n.createdAt)}</small>
            </div>)) : <p className="muted pad">Nenhum aviso por enquanto.</p>}
        </div>
      )}
    </div>
  );
}

/** Busca rápida: clientes, dispositivos (MAC) e revendas. */
function QuickSearch() {
  const [q, setQ] = useState('');
  const [items, setItems] = useState(null);
  const ref = useRef(null);
  useOutside(ref, () => setItems(null));
  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setItems(null); return undefined; }
    const t = setTimeout(async () => {
      const [c, d, n] = await Promise.all([
        api('/partner/clients', { query: { q: term, pageSize: 5 } }).catch(() => ({ data: [] })),
        api('/partner/devices', { query: { q: term, pageSize: 5 } }).catch(() => ({ data: [] })),
        (isPanel()
          ? api('/partner/resellers', { query: { pageSize: 100 } }).then((r) => ({ children: r.data }))
          : api('/partner/network', { query: { q: term, pageSize: 50 } })).catch(() => ({ children: [] })),
      ]);
      const cm = new Set((c.data || []).map((r) => r.mac));
      const low = term.toLowerCase();
      setItems([
        ...(c.data || []).map((r) => ({ k: `c${r.mac}`, t: r.name || 'Sem cadastro', s: r.mac, tag: 'Cliente', go: 'clientes' })),
        ...(d.data || []).filter((x) => !cm.has(x.mac)).map((r) => ({ k: `d${r.mac}`, t: r.mac, s: 'Dispositivo', tag: 'MAC', go: 'dispositivos' })),
        ...(n.children || []).filter((r) => `${r.name} ${r.email}`.toLowerCase().includes(low)).slice(0, 4).map((r) => ({ k: `r${r.id}`, t: r.name, s: r.email || '', tag: 'Revenda', go: 'revendedores' })),
      ]);
    }, 250);
    return () => clearTimeout(t);
  }, [q]);
  return (
    <div className="quick-search top-search" role="search" ref={ref}>
      <label className="control search"><Icon name="search" /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar MAC, cliente ou revenda" aria-label="Busca rápida" autoComplete="off" spellCheck={false} /></label>
      {items && (
        <div className="qs-pop" role="listbox">
          {items.length ? items.map((i) => <button key={i.k} type="button" className="qs-item" onClick={() => { setItems(null); setQ(''); location.hash = `#/${i.go}`; }}><span><b>{i.t}</b><span className="qs-tag">{i.tag}</span></span><small>{i.s}</small></button>) : <p className="muted pad">Nada encontrado.</p>}
        </div>
      )}
    </div>
  );
}

/** Ícone de wifi: mostra se o servidor responde e em quanto tempo. */
function StatusButton() {
  const [st, setSt] = useState({ up: null, ms: null, at: null });
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useOutside(ref, () => setOpen(false));
  const check = useCallback(async () => {
    const t0 = performance.now();
    try { await api('/partner/devices/presence'); setSt({ up: true, ms: Math.round(performance.now() - t0), at: new Date() }); }
    catch (ex) { setSt({ up: !!ex?.status && ex.status < 500, ms: null, at: new Date() }); }
  }, []);
  useEffect(() => { check(); const t = setInterval(check, 60000); return () => clearInterval(t); }, [check]);
  return (
    <div className="pop-wrap top-hide-xs" ref={ref}>
      <button type="button" className={`btn ghost icon-only status-dot ${st.up == null ? '' : st.up ? 'is-up' : 'is-down'}`} aria-label="Status do servidor" onClick={() => { setOpen(!open); if (!open) check(); }}>
        <Icon name={st.up === false ? 'wifi-off' : 'wifi'} />
      </button>
      {open && (
        <div className="pop">
          <div className="pop-head"><div><b>{st.up == null ? 'Verificando…' : st.up ? 'Servidor online' : 'Servidor sem resposta'}</b><small>{st.ms != null ? `Resposta em ${st.ms} ms` : 'Tente de novo em instantes.'}{st.at ? ` · ${st.at.toLocaleTimeString('pt-BR')}` : ''}</small></div></div>
          <button type="button" className="pop-link" onClick={check}><Icon name="refresh-cw" className="icon--sm" /><b>Verificar agora</b></button>
        </div>
      )}
    </div>
  );
}

/** Ícone de download: links do app por plataforma. */
function DownloadMenu({ platforms }) {
  const { toast } = useUi();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useOutside(ref, () => setOpen(false));
  const copy = async (p) => { if (!p.url) return toast('Link ainda não configurado.', 'error'); const ok = await copyText(p.url); toast(ok ? 'Link copiado.' : 'Não foi possível copiar.', ok ? 'success' : 'error'); };
  return (
    <div className="pop-wrap top-hide-xs" ref={ref}>
      <button type="button" className="btn ghost icon-only" aria-label="Baixar o app" aria-expanded={open} onClick={() => setOpen(!open)}><Icon name="download" /></button>
      {open && (
        <div className="pop pop--wide">
          <div className="pop-head"><div><b>Baixar o app</b><small>Abra o link ou copie para enviar ao cliente.</small></div></div>
          {platforms.filter((p) => p.available).map((p) => (
            <div key={p.id} className="net-row">
              <span><b>{p.name}</b><small>{p.store}</small></span>
              <span style={{ display: 'flex', gap: 4 }}>
                <button type="button" className="btn small ghost icon-only" aria-label={`Copiar link ${p.name}`} onClick={() => copy(p)}><Icon name="copy" className="icon--sm" /></button>
                {p.url && <a className="btn small ghost icon-only" href={p.url} target="_blank" rel="noopener noreferrer" aria-label={`Abrir ${p.name}`}><Icon name="external-link" className="icon--sm" /></a>}
              </span>
            </div>))}
        </div>
      )}
    </div>
  );
}

export default function Shell({ me, page, children, onLoggedOut, platforms = PLATFORMS, setPlatforms }) {
  const { openDrawer } = useUi();
  const [dark, setDark] = useState(window.ppTheme.get() === 'dark');
  const [menu, setMenu] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const [credits, setCredits] = useState(null);
  const userRef = useRef(null);
  useOutside(userRef, () => setUserOpen(false));

  const loadCredits = useCallback(() => api('/partner/credits').then((s) => setCredits(Number(s.balance ?? 0))).catch(() => setCredits(null)), []);
  useEffect(() => { loadCredits(); window.addEventListener('data-changed', loadCredits); return () => window.removeEventListener('data-changed', loadCredits); }, [loadCredits]);
  // Plataformas vindas do backend (quando existir /partner/platforms) sobrescrevem as do config.js
  useEffect(() => {
    apiOr('/partner/platforms', {}, { data: [] }).then((r) => {
      if (!r.data?.length || !setPlatforms) return;
      const by = Object.fromEntries(r.data.map((x) => [x.id, x]));
      setPlatforms(PLATFORMS.map((p) => ({ ...p, ...(by[p.id] || {}) })));
    }).catch(() => {});
  }, [setPlatforms]);
  useEffect(() => { document.body.dataset.page = page; setMenu(false); window.scrollTo({ top: 0 }); }, [page]);
  useEffect(() => { document.body.classList.toggle('nav-open', menu); return () => document.body.classList.remove('nav-open'); }, [menu]);
  useEffect(() => { const h = (e) => { if (e.key === 'Escape') { setMenu(false); setUserOpen(false); } }; document.addEventListener('keydown', h); return () => document.removeEventListener('keydown', h); }, []);

  const toggleTheme = () => { window.ppTheme.set(dark ? 'light' : 'dark'); setDark(!dark); };
  const activate = () => { setMenu(false); openDrawer({ kicker: 'Ativar dispositivo', title: 'Subir lista na TV', meta: isPanel() ? 'Informe o MAC que aparece na TV, o código de parceiro, o usuário e a senha.' : 'Informe o MAC que aparece na TV e envie uma lista M3U ou use o código de parceiro.', body: ({ close }) => <ActivateForm close={close} /> }); };
  const name = me.name || me.email || '';
  const trialLeft = me.trialEndsAt ? Math.ceil((new Date(me.trialEndsAt).getTime() - Date.now()) / 86400000) : null;

  return (
    <div className="shell">
      <aside className="side" id="sidebar" aria-label="Menu principal">
        <div className="side-brand">
          <a className="side-logo" href="#/painel" aria-label="Painel"><img src="/brand.svg" alt="" />DeltaTV</a>
          <Bell />
        </div>
        <nav className="side-nav">
          {NAV.filter(([k]) => allowedPage(me, k)).map(([k, icon, label]) => <a key={k} href={`#/${k}`} className={page === k ? 'active' : undefined} aria-current={page === k ? 'page' : undefined}><Icon name={icon} />{label}</a>)}
        </nav>
        <div className="side-foot">
          {me.panelState !== 'disabled' && <button className="btn primary" type="button" onClick={activate}><Icon name="plus" />Ativar dispositivo</button>}
          <a className={`btn ghost side-settings ${page === 'conta' ? 'active' : ''}`} href="#/conta"><Icon name="settings" />Configurações</a>
        </div>
      </aside>
      <div className="nav-backdrop" hidden={!menu} onClick={() => setMenu(false)} />

      <div className="main">
        <header className="topbar">
          <div className="top-left">
            <button className="btn ghost icon-only nav-toggle" type="button" aria-label="Abrir menu" aria-controls="sidebar" aria-expanded={menu} onClick={() => setMenu(!menu)}><Icon name="menu" className="icon--lg" /></button>
            {credits != null && <a className="pill pill--credits" href="#/comprar" aria-label={`Créditos: ${credits}`}><Icon name="layers" className="icon--sm" /><span><span className="pill-label">Créditos: </span>{credits}</span></a>}
          </div>
          <QuickSearch />
          <div className="top-actions">
            {trialLeft != null && trialLeft >= 0 && <a className={`pill pill--trial ${trialLeft > 3 ? 'is-ok' : ''}`} href="#/conta"><Icon name="calendar" className="icon--sm" />Teste: vence em {trialLeft} {trialLeft === 1 ? 'dia' : 'dias'}</a>}
            <StatusButton />
            <DownloadMenu platforms={platforms} />
            <button className="btn ghost icon-only" type="button" aria-label="Trocar tema" onClick={toggleTheme}><Icon name={dark ? 'sun' : 'moon'} /></button>
            <div className="pop-wrap" ref={userRef}>
              <button className="user-chip" type="button" aria-haspopup="true" aria-expanded={userOpen} onClick={() => setUserOpen(!userOpen)}>
                <i>{name.trim().charAt(0).toUpperCase() || '?'}</i><span className="chip-name">{name}</span><Icon name="chevron-down" className="icon--sm" />
              </button>
              {userOpen && (
                <div className="pop">
                  <div className="pop-head"><div><b>{name}</b><small>{me.email}</small></div></div>
                  <a className="pop-link" href="#/conta" onClick={() => setUserOpen(false)}><Icon name="settings" className="icon--sm" /><b>Configurações</b></a>
                  {!me.panel && <a className="pop-link" href="#/faturamento" onClick={() => setUserOpen(false)}><Icon name="wallet" className="icon--sm" /><b>Faturamento</b></a>}
                  <div className="pop-sep" />
                  <button className="pop-link" type="button" onClick={async () => { try { await logout(); } catch {} onLoggedOut(); }}><Icon name="log-out" className="icon--sm" /><b>Sair</b></button>
                </div>)}
            </div>
          </div>
        </header>
        <main className="content">
          {me.panelState === 'grace' && <div className="callout" role="alert"><Icon name="info" /><span>Seu plano venceu. O painel e os seus clientes param em <b>{fmtDateTime(me.accessEndsAt)}</b> se não houver renovação.</span></div>}
          {children}
        </main>
      </div>
    </div>
  );
}
