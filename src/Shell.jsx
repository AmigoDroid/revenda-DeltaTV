import { BetaChip } from './features.jsx';
import { Avatar } from './avatar.jsx';
import { realtimeConnected } from './realtime.js';
import { logoSrc, useBrand } from './brand.jsx';
import Bell from './bell.jsx';
import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from './icons.jsx';
import PanelIcon, { iconOf } from './pages/PanelIcon.jsx';
import { logout, rp } from './api.js';
import { ago, date, levelName } from './format.js';
import { copyText, useUi } from './ui.jsx';
import { useActivate } from './pages/activate.jsx';
import { InstallButton } from './install.jsx';
import { VERSION, versionTitle } from './version.js';
import { useDetails } from './pages/details.jsx';

const useOutside = (ref, onOut) => useEffect(() => {
  const h = (e) => { if (ref.current && !ref.current.contains(e.target)) onOut(); };
  document.addEventListener('click', h); return () => document.removeEventListener('click', h);
}, [ref, onOut]);

function usePop() {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const close = useCallback(() => setOpen(false), []);
  useOutside(ref, close);
  return { open, setOpen, ref };
}

/** Busca rápida: clientes, aparelhos (MAC) e revendas. */
function QuickSearch({ master }) {
  const [q, setQ] = useState('');
  const [items, setItems] = useState(null);
  const details = useDetails();
  const ref = useRef(null);
  const close = useCallback(() => setItems(null), []);
  useOutside(ref, close);
  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setItems(null); return undefined; }
    const timer = setTimeout(async () => {
      const none = () => ({ data: [] });
      const [clients, devices, resellers] = await Promise.all([
        rp('/clients', { query: { q: term, pageSize: 5 } }).catch(none),
        rp('/devices', { query: { q: term.slice(0, 40), pageSize: 5 } }).catch(none),
        master ? rp('/resellers', { query: { pageSize: 100 } }).catch(none) : none(),
      ]);
      const macs = new Set((clients.data || []).map((c) => c.mac));
      const low = term.toLowerCase();
      setItems([
        ...(clients.data || []).map((c) => ({ k: `c${c.mac}`, t: c.name || 'Sem cadastro', s: c.mac, tag: 'Cliente', open: () => details.record({ mac: c.mac, title: c.name || 'Sem cadastro', kicker: 'Cliente' }) })),
        ...(devices.data || []).filter((d) => !macs.has(d.mac)).map((d) => ({ k: `d${d.id}`, t: d.mac, s: 'Aparelho', tag: 'MAC', open: () => details.record({ mac: d.mac, deviceId: d.id, title: d.mac, kicker: 'Aparelho' }) })),
        ...(resellers.data || []).filter((r) => `${r.name} ${r.email}`.toLowerCase().includes(low)).slice(0, 4).map((r) => ({ k: `r${r.id}`, t: r.name, s: r.email, tag: 'Revenda', open: () => details.reseller(r) })),
      ]);
    }, 300);
    return () => clearTimeout(timer);
  }, [q, master]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="quick-search top-search" role="search" ref={ref}>
      <label className="control search"><Icon name="search" /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={window.matchMedia('(max-width: 720px)').matches ? 'Buscar' : master ? 'Buscar MAC, cliente ou revenda' : 'Buscar MAC ou cliente'} aria-label="Busca rápida" autoComplete="off" spellCheck={false} /></label>
      {items && (
        <div className="qs-pop">
          {items.length ? items.map((i) => <button key={i.k} type="button" className="qs-item" onClick={(e) => { e.stopPropagation(); setItems(null); setQ(''); e.currentTarget.blur(); i.open(); }}><span><b>{i.t}</b><span className="qs-tag">{i.tag}</span></span><small>{i.s}</small></button>) : <p className="muted pad">Nada encontrado.</p>}
        </div>
      )}
    </div>
  );
}

/** Mostra se o servidor responde e em quanto tempo. */
function StatusButton() {
  const { open, setOpen, ref } = usePop();
  const [st, setSt] = useState({ up: null, ms: null });
  const check = useCallback(async () => {
    const t0 = performance.now();
    try { await rp('/devices/presence'); setSt({ up: true, ms: Math.round(performance.now() - t0) }); }
    catch (ex) { setSt({ up: ex.status > 0 && ex.status < 500, ms: null }); }
  }, []);
  useEffect(() => { check(); const t = setInterval(() => { if (!document.hidden) check(); }, 60000); return () => clearInterval(t); }, [check]);
  // canal em tempo real (WebSocket): TVs online e mudanças chegam na hora
  const [live, setLive] = useState(realtimeConnected);
  useEffect(() => { const on = (e) => setLive(!!e.detail?.connected); window.addEventListener('rt-status', on); return () => window.removeEventListener('rt-status', on); }, []);
  return (
    <div className="pop-wrap top-hide-xs" ref={ref}>
      <button type="button" className={`btn ghost icon-only status-dot ${st.up == null ? '' : st.up ? 'is-up' : 'is-down'} ${live ? 'is-live' : ''}`} aria-label="Status do servidor" title={live ? 'Tempo real conectado' : 'Tempo real desconectado'} onClick={() => { setOpen(!open); if (!open) check(); }}>
        <Icon name={st.up === false ? 'wifi-off' : 'wifi'} />
      </button>
      {open && (
        <div className="pop">
          <div className="pop-head"><div><b>{st.up == null ? 'Verificando…' : st.up ? 'Servidor online' : 'Servidor sem resposta'}</b><small>{st.ms != null ? `Resposta em ${st.ms} ms` : 'Tente de novo em instantes.'}</small></div></div>
          <div className={`rt-line ${live ? 'on' : ''}`}><i />{live ? 'Tempo real conectado: TVs online e mudanças aparecem na hora' : 'Tempo real reconectando… (a tela atualiza a cada minuto)'}</div>
          <button type="button" className="pop-link" onClick={check}><Icon name="refresh-cw" className="icon--sm" /><b>Verificar agora</b></button>
        </div>
      )}
    </div>
  );
}

/** Aplicativos publicados no admin, para copiar ou abrir o link. */
function DownloadMenu() {
  const { toast } = useUi();
  const { open, setOpen, ref } = usePop();
  const [rows, setRows] = useState(null);
  useEffect(() => { if (open) rp('/app-downloads', { query: { pageSize: 50 } }).then((r) => setRows(r.data || [])).catch(() => setRows([])); }, [open]);
  const copy = async (url) => { const ok = await copyText(url); toast(ok ? 'Link copiado.' : 'Não foi possível copiar.', ok ? 'ok' : 'bad'); };
  return (
    <div className="pop-wrap top-hide-xs" ref={ref}>
      <button type="button" className="btn ghost icon-only" aria-label="Baixar o app" aria-expanded={open} onClick={() => setOpen(!open)}><Icon name="download" /></button>
      {open && (
        <div className="pop pop--wide">
          <div className="pop-head"><div><b>Baixar o app</b><small>Abra o link ou copie para enviar ao cliente.</small></div></div>
          {rows?.length === 0 && <p className="muted pad">Nenhum aplicativo publicado ainda.</p>}
          {(rows || []).filter((a) => /^https?:\/\//i.test(a.downloadUrl || '')).map((a) => (
            <div key={a.id} className="net-row">
              <span><b>{a.name}</b><small>{a.downloaderCode ? `Downloader ${a.downloaderCode}` : a.version || ''}</small></span>
              <span style={{ display: 'flex', gap: 4 }}>
                <button type="button" className="btn small ghost icon-only" aria-label={`Copiar link ${a.name}`} onClick={() => copy(a.downloadUrl)}><Icon name="copy" className="icon--sm" /></button>
                <a className="btn small ghost icon-only" href={a.downloadUrl} target="_blank" rel="noopener noreferrer" aria-label={`Abrir ${a.name}`}><Icon name="external-link" className="icon--sm" /></a>
              </span>
            </div>))}
        </div>
      )}
    </div>
  );
}

/** "Painéis": o nome abre a tela dos painéis; a seta mostra ou esconde a lista deles (lembra a escolha neste aparelho). Cada um abre os clientes dele. */
function PanelsMenu({ page, panels, route, sub }) {
  const [open, setOpen] = useState(() => { try { return localStorage.getItem('menu-paineis') !== '0'; } catch { return true; } });
  const toggle = () => { setOpen(!open); try { localStorage.setItem('menu-paineis', open ? '0' : '1'); } catch { /* sem armazenamento: vale só agora */ } };
  const inside = ['clientes-painel', 'sigma-navegador'].includes(route); const list = panels.length > 0;
  return <>
    <div className="side-split">
      <a href={`#/${page.id}`} className={route === page.id || (inside && !open) ? 'active' : undefined} aria-current={route === page.id ? 'page' : undefined}><Icon name={page.icon} />{page.label}</a>
      {list && <button type="button" className="side-toggle" aria-expanded={open} aria-controls="menu-paineis" aria-label={open ? 'Esconder a lista de painéis' : 'Mostrar a lista de painéis'} onClick={toggle}><Icon name="chevron-down" className="side-chev" /></button>}
    </div>
    {list && open && <div className="side-panels" id="menu-paineis" role="group" aria-label="Clientes de cada painel">
      {panels.map((x, i) => { const to = x.page || 'clientes-painel'; const on = route === to && (sub ? sub === x.id : to === 'clientes-painel' && i === 0); return <a key={x.id} href={`#/${to}/${x.id}`} title={x.label} className={on ? 'active' : undefined} aria-current={on ? 'page' : undefined}><PanelIcon {...(x.type === 'painel_api' ? iconOf(x) : { type: x.type, host: x.host })} size={22} /><b>{x.name}</b></a>; })}
      <a href="#/paineis/novo-painel" className="side-add"><Icon name="plus" />Adicionar painel</a>
    </div>}
  </>;
}

export default function Shell({ me, nav, route, sub, panels = null, children, badges = {} }) {
  const activate = useActivate();
  const [dark, setDark] = useState(() => window.ppTheme.get() === 'dark');
  const [menu, setMenu] = useState(false);
  const user = usePop();
  const disabled = me.state === 'disabled';
  const master = Boolean(me.canBuyCredits);

  useEffect(() => { setMenu(false); user.setOpen(false); window.scrollTo({ top: 0 }); }, [route, sub]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { document.body.classList.toggle('nav-open', menu); return () => document.body.classList.remove('nav-open'); }, [menu]);
  useEffect(() => { const h = (e) => { if (e.key === 'Escape') { setMenu(false); user.setOpen(false); } }; document.addEventListener('keydown', h); return () => document.removeEventListener('keydown', h); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleTheme = () => { window.ppTheme.set(dark ? 'light' : 'dark'); setDark(!dark); };
  const name = me.name || me.email || '';
  // Data do vencimento sempre à vista; a cor muda quando está perto ou já passou.
  // No próprio dia (data do calendário do aparelho) fica vermelho e piscando.
  const dueToday = Boolean(me.endsAt) && new Date(me.endsAt).toDateString() === new Date().toDateString();
  const dueTone = dueToday ? 'is-late is-today' : me.daysLeft <= 3 ? 'is-late' : me.daysLeft <= 7 ? 'is-near' : 'is-ok';
  const dueLabel = dueToday ? 'Vence hoje' : me.daysLeft < 0 || me.state === 'grace' || disabled ? 'Venceu' : 'Vence';
  const brand = useBrand(me.brand);

  return (
    <div className="shell">
      <aside className="side" id="sidebar" aria-label="Menu principal">
        <div className="side-brand">
          <a className="side-logo" href="#/painel" aria-label={`Painel, versão ${VERSION.number}`} title={versionTitle}><img src={logoSrc(brand) || '/brand.svg?v=2'} alt="" className={logoSrc(brand) ? 'is-custom' : undefined} /><span>{brand?.name || 'DeltaTV'}<small>Revenda Pro · v{VERSION.number}</small></span></a>
          {me.beta && <BetaChip testing={me.testing} />}
        </div>
        <nav className="side-nav">
          {nav.filter((p) => !p.hidden).map((p) => (
            <Fragment key={p.id}>
              {p.id === 'paineis' ? <PanelsMenu page={p} panels={panels || []} route={route} sub={sub} />
                : <a href={`#/${p.id}`} className={route === p.id ? 'active' : undefined} aria-current={route === p.id ? 'page' : undefined}><Icon name={p.icon} />{p.label}{badges[p.id] > 0 && <span className="nav-badge" aria-label={`${badges[p.id]} mensagem(ns) nova(s)`}>{badges[p.id] > 99 ? '99+' : badges[p.id]}</span>}</a>}
            </Fragment>
          ))}
        </nav>
        <div className="side-foot">
          <InstallButton className="btn" />
          {!disabled && <button className="btn primary" type="button" onClick={() => { setMenu(false); activate(); }}><Icon name="plus" />Ativar dispositivo</button>}
          <a className={`btn ghost side-settings ${route === 'conta' ? 'active' : ''}`} href="#/conta"><Icon name="settings" />Configurações</a>
        </div>
      </aside>
      <div className="nav-backdrop" hidden={!menu} onClick={() => setMenu(false)} />

      <div className="main">
        <header className="topbar">
          <div className="top-left">
            <button className="btn ghost icon-only nav-toggle" type="button" aria-label="Abrir menu" aria-controls="sidebar" aria-expanded={menu} onClick={(e) => { e.stopPropagation(); setMenu(!menu); }}><Icon name="menu" className="icon--lg" /></button>
            {master && <a className="pill pill--credits" href="#/creditos" aria-label={`Créditos: ${me.credits}`}><Icon name="layers" className="icon--sm" /><span><span className="pill-label">Créditos: </span>{me.credits}</span></a>}
            {me.endsAt && !me.houseAccount && (
              <a className={`pill pill--due ${dueTone}`} href="#/creditos" title={`${me.plan === 'trial' ? 'Teste' : 'Painel'}: ${dueLabel.toLowerCase()} em ${date(me.endsAt)}`}>
                <Icon name="calendar" className="icon--sm" /><span><span className="pill-label">{dueLabel} </span>{date(me.endsAt)}</span>
              </a>
            )}
          </div>
          {!disabled && <QuickSearch master={master} />}
          <div className="top-actions">
            {!disabled && <StatusButton />}
            {!disabled && <DownloadMenu />}
            {!disabled && <Bell />}
            <button className="btn ghost icon-only" type="button" aria-label="Trocar tema" onClick={toggleTheme}><Icon name={dark ? 'sun' : 'moon'} /></button>
            <div className="pop-wrap" ref={user.ref}>
              <button className="user-chip" type="button" aria-label="Minha conta" aria-haspopup="true" aria-expanded={user.open} onClick={() => user.setOpen(!user.open)}>
                <Avatar name={name} /><span className="chip-name">{name}</span><Icon name="chevron-down" className="icon--sm" />
              </button>
              {user.open && (
                <div className="pop">
                  <div className="pop-head"><Avatar name={name} size={40} className="pop-avatar" /><div><b>{name}</b><small>{levelName(me.level)} · {me.email}</small></div></div>
                  <a className="pop-link" href="#/conta" onClick={() => user.setOpen(false)}><Icon name="settings" className="icon--sm" /><b>Configurações</b></a>
                  <div className="pop-sep" />
                  <button className="pop-link" type="button" onClick={logout}><Icon name="log-out" className="icon--sm" /><b>Sair</b></button>
                </div>)}
            </div>
          </div>
        </header>
        <main className="content">{children}</main>
        {!disabled && (
          <nav className="bottom-nav" aria-label="Atalhos">
            <a href="#/painel" className={route === 'painel' ? 'active' : undefined}><Icon name="layout-dashboard" /><span>Painel</span></a>
            <a href="#/clientes" className={route === 'clientes' ? 'active' : undefined}><Icon name="users" /><span>Clientes</span></a>
            <button type="button" className="bottom-main" onClick={() => { setMenu(false); activate(); }}><i><Icon name="plus" className="icon--lg" /></i><span>Ativar</span></button>
            {master
              ? <a href="#/revendas" className={route === 'revendas' ? 'active' : undefined}><Icon name="briefcase" /><span>Revendas</span></a>
              : <a href="#/suporte" className={route === 'suporte' ? 'active' : undefined}><Icon name="message-circle" /><span>Suporte</span></a>}
            <button type="button" aria-controls="sidebar" aria-expanded={menu} onClick={(e) => { e.stopPropagation(); setMenu(!menu); }}><Icon name="menu" />{badges.suporte > 0 && <i className="nav-dot" aria-hidden="true" />}<span>Menu</span></button>
          </nav>
        )}
      </div>
    </div>
  );
}
