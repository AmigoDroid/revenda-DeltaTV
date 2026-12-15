import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from './icons.jsx';
import { api, logout } from './lib/api.js';
import { fmtDateTime } from './lib/format.js';
import { useUi } from './ui.jsx';
import ActivateForm from './pages/ActivateForm.jsx';

export const NAV = [
  ['painel', 'layout-dashboard', 'Painel'], ['dispositivos', 'monitor-smartphone', 'Dispositivos'], ['clientes', 'users', 'Clientes'],
  ['revendedores', 'briefcase', 'Minhas revendas'], ['dns', 'server', 'DNS'], ['creditos', 'layers', 'Créditos'],
  ['links', 'link', 'Links úteis'], ['tutoriais', 'list-video', 'Tutoriais'], ['relatorios', 'activity', 'Relatórios'], ['faturamento', 'wallet', 'Faturamento'],
];

const useOutside = (ref, onOut) => useEffect(() => {
  const h = (e) => { if (ref.current && !ref.current.contains(e.target)) onOut(); };
  document.addEventListener('click', h); return () => document.removeEventListener('click', h);
}, [ref, onOut]);

function Bell({ forwardOpen }) {
  const [rows, setRows] = useState(null);
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useOutside(ref, () => setOpen(false));
  const load = useCallback(() => api('/partner/notifications').then((r) => setRows(r.data || [])).catch(() => setRows([])), []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { forwardOpen.current = () => setOpen(true); }, [forwardOpen]);
  const unread = (rows || []).filter((n) => !n.readAt).length;
  return (
    <div className="bell-menu" ref={ref}>
      <button className="btn ghost icon-only" type="button" aria-haspopup="true" aria-expanded={open} aria-label="Avisos" data-tip="Avisos" onClick={() => setOpen(!open)}>
        <Icon name="bell" />{unread > 0 && <span className="nav-count bell-count">{unread}</span>}
      </button>
      {open && (
        <div className="bell-pop" role="region" aria-label="Avisos">
          <div className="bell-head"><b>Avisos</b>{unread > 0 && <button type="button" className="btn small ghost" onClick={async () => { await api('/partner/notifications/read-all', { method: 'POST' }).catch(() => {}); load(); }}>Marcar como lidos</button>}</div>
          {rows?.length ? rows.slice(0, 12).map((n) => (
            <div key={n.id} className={`bell-item ${n.readAt ? '' : 'is-new'}`} onClick={async () => { if (!n.readAt) { await api(`/partner/notifications/${n.id}/read`, { method: 'POST' }).catch(() => {}); load(); } }}>
              <b>{n.title || n.label || 'Aviso'}</b><p>{n.message}</p><small>{fmtDateTime(n.createdAt)}</small>
            </div>)) : <p className="muted pad">Nenhum aviso por enquanto.</p>}
        </div>
      )}
    </div>
  );
}

function QuickSearch() {
  const [q, setQ] = useState('');
  const [items, setItems] = useState(null);
  const ref = useRef(null);
  useOutside(ref, () => setItems(null));
  useEffect(() => {
    if (q.trim().length < 2) { setItems(null); return undefined; }
    const t = setTimeout(async () => {
      const [c, d] = await Promise.all([api('/partner/clients', { query: { q: q.trim(), pageSize: 5 } }).catch(() => ({ data: [] })), api('/partner/devices', { query: { q: q.trim(), pageSize: 5 } }).catch(() => ({ data: [] }))]);
      const cm = new Set((c.data || []).map((r) => r.mac));
      setItems([...(c.data || []).map((r) => ({ t: r.name || 'Sem cadastro', s: r.mac, go: 'clientes' })), ...(d.data || []).filter((x) => !cm.has(x.mac)).map((r) => ({ t: r.mac, s: 'Dispositivo', go: 'dispositivos' }))]);
    }, 250);
    return () => clearTimeout(t);
  }, [q]);
  return (
    <div className="quick-search" role="search" ref={ref}>
      <label className="control search"><Icon name="search" /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar MAC ou cliente" aria-label="Busca rápida: MAC ou nome do cliente" autoComplete="off" spellCheck={false} /></label>
      {items && (
        <div className="qs-pop" role="listbox" aria-label="Resultados da busca">
          {items.length ? items.map((i) => <button key={i.go + i.s} type="button" className="qs-item" onClick={() => { setItems(null); setQ(''); location.hash = `#/${i.go}`; }}><b>{i.t}</b><small>{i.s}</small></button>) : <p className="muted pad">Nada encontrado.</p>}
        </div>
      )}
    </div>
  );
}

export default function Shell({ me, page, children, onLoggedOut }) {
  const { openDrawer } = useUi();
  const [dark, setDark] = useState(window.ppTheme.get() === 'dark');
  const [menu, setMenu] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const [stock, setStock] = useState(null);
  const userRef = useRef(null), bellOpen = useRef(() => {});
  useOutside(userRef, () => setUserOpen(false));

  const loadStock = useCallback(() => api('/partner/stock', { query: { page: 1, pageSize: 1 } }).then((s) => setStock((s.balances || []).reduce((n, b) => n + Number(b.quantity), 0))).catch(() => setStock(null)), []);
  useEffect(() => { loadStock(); window.addEventListener('data-changed', loadStock); return () => window.removeEventListener('data-changed', loadStock); }, [loadStock]);
  useEffect(() => { document.body.dataset.page = page; setMenu(false); window.scrollTo({ top: 0 }); }, [page]);
  useEffect(() => { document.body.classList.toggle('nav-open', menu); }, [menu]);
  useEffect(() => { const h = (e) => { if (e.key === 'Escape') { setMenu(false); setUserOpen(false); } }; document.addEventListener('keydown', h); return () => document.removeEventListener('keydown', h); }, []);

  const toggleTheme = () => { window.ppTheme.set(dark ? 'light' : 'dark'); setDark(!dark); };
  const activate = () => { setMenu(false); openDrawer({ kicker: 'Ativar dispositivo', title: 'Ativar TV com licença', meta: 'Informe o MAC que aparece na TV e escolha a duração.', body: ({ close }) => <ActivateForm close={close} /> }); };
  const name = me.name || me.email || '';
  const link = (k, icon, label) => <a key={k} href={`#/${k}`} data-nav={k} className={page === k ? 'active' : undefined} aria-current={page === k ? 'page' : undefined}><Icon name={icon} />{label}</a>;

  return (
    <div className="shell">
      <div className="main">
        <header className="topbar">
          <div className="top-brand">
            <a className="top-logo" href="#/painel" aria-label="Painel"><img src="/brand.svg" alt="" /><b>DeltaTV</b></a>
            <Bell forwardOpen={bellOpen} />
          </div>
          <nav className="top-nav" id="sidebar" aria-label="Menu principal">
            {NAV.map(([k, i, l]) => link(k, i, l))}
            <a href="#/conta" data-nav="conta" className={`nav-settings ${page === 'conta' ? 'active' : ''}`}><Icon name="settings" />Configurações</a>
            <button type="button" className="nav-phone" onClick={() => { setMenu(false); bellOpen.current(); }}><Icon name="bell" />Avisos</button>
            <button type="button" className="nav-phone" onClick={toggleTheme}><Icon name={dark ? 'sun' : 'moon'} /><span>{dark ? 'Tema claro' : 'Tema escuro'}</span></button>
          </nav>
          <div className="top-actions">
            <button className="btn primary" type="button" onClick={activate}><Icon name="plus" /><span className="btn-label">Ativar dispositivo</span></button>
            <a className={`btn ghost side-settings ${page === 'conta' ? 'active' : ''}`} href="#/conta" data-nav="conta"><Icon name="settings" />Configurações</a>
            {stock != null && <a className="plan-pill top-credits" href="#/creditos"><Icon name="layers" className="icon--sm" /><span><span className="top-credits-label">Licenças: </span>{stock}</span></a>}
            <button className="btn ghost icon-only" type="button" aria-label="Trocar tema" onClick={toggleTheme}><Icon name={dark ? 'sun' : 'moon'} /></button>
            <div className="user-menu" ref={userRef}>
              <button className="user-chip" type="button" aria-haspopup="true" aria-expanded={userOpen} onClick={() => setUserOpen(!userOpen)}>
                <i>{name.trim().charAt(0).toUpperCase() || '?'}</i><span className="chip-name">{name}</span><Icon name="chevron-down" className="icon--sm" /></button>
              {userOpen && (
                <div className="user-pop">
                  <div className="user-pop-head"><b>{name}</b><small>{me.kind === 'reseller' || me.kind === 'both' ? 'Revenda' : 'Parceiro'}</small></div>
                  <a className="user-pop-link" href="#/conta" onClick={() => setUserOpen(false)}><Icon name="settings" className="icon--sm" />Configurações</a>
                  <button className="user-pop-link" type="button" onClick={async () => { try { await logout(); } catch {} onLoggedOut(); }}><Icon name="log-out" className="icon--sm" />Sair</button>
                </div>)}
            </div>
            <button className="btn ghost icon-only nav-toggle" type="button" aria-label="Abrir menu" aria-controls="sidebar" aria-expanded={menu} onClick={() => setMenu(!menu)}><Icon name="menu" className="icon--lg" /></button>
          </div>
          <QuickSearch />
        </header>
        <div className="nav-backdrop" hidden={!menu} onClick={() => setMenu(false)} />
        <main className="content">{children}</main>
      </div>
    </div>
  );
}
