// Peças de interface compartilhadas: avisos, janelas, gaveta, selos, tabela com paginação e hook de listas.
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Icon } from './icons.jsx';
import { api, errMsg } from './lib/api.js';
import { PLATFORM, copyText } from './lib/format.js';

// ---------- Contexto de UI ----------
const Ui = createContext(null);
export const useUi = () => useContext(Ui);

export function UiProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const [dlg, setDlg] = useState(null);
  const [drawer, setDrawer] = useState(null);
  const lastFocus = useRef(null);
  const toastBox = useRef(null);

  const toast = useCallback((msg, kind = 'success') => {
    const id = Math.random().toString(36).slice(2);
    setToasts((t) => [...t, { id, msg, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === 'error' ? 7000 : 4000);
  }, []);
  useEffect(() => { if (toasts.length) { try { toastBox.current?.showPopover?.(); } catch {} } }, [toasts]);

  /** Confirma uma ação. Devolve os campos do formulário (ou {}) se confirmou, ou null se cancelou. */
  const dialog = useCallback((opts) => new Promise((resolve) => setDlg({ opts, resolve })), []);
  const confirm = useCallback((body, opts = {}) => dialog({ title: 'Confirmar', body, ...opts }), [dialog]);
  const openDrawer = useCallback((d) => { lastFocus.current = document.activeElement; setDrawer(d); }, []);
  const closeDrawer = useCallback(() => { setDrawer(null); lastFocus.current?.focus?.(); }, []);

  /** Roda uma ação da API e mostra o resultado. Devolve o resultado, ou null se falhou. */
  const act = useCallback(async (fn, okMsg) => {
    try { const r = await fn(); if (okMsg) toast(okMsg); return r ?? true; }
    catch (ex) { toast(errMsg(ex), 'error'); return null; }
  }, [toast]);

  return (
    <Ui.Provider value={{ toast, dialog, confirm, act, openDrawer, closeDrawer }}>
      {children}
      {dlg && <DialogHost key={dlg.opts.title + Math.random()} req={dlg} onDone={(v) => { dlg.resolve(v); setDlg(null); }} />}
      <div className="drawer-backdrop" hidden={!drawer} onClick={closeDrawer} />
      <aside className="drawer" role="dialog" aria-modal="true" aria-label="Detalhes" tabIndex={-1} hidden={!drawer}>
        {drawer && (
          <>
            <header className="drawer-head">
              <div><span className="drawer-kicker">{drawer.kicker}</span><h2 className="drawer-name">{drawer.title}</h2>{drawer.meta && <p className="drawer-meta">{drawer.meta}</p>}</div>
              <button className="btn ghost icon-only" type="button" onClick={closeDrawer} aria-label="Fechar"><Icon name="x" /></button>
            </header>
            <div className="drawer-body">{typeof drawer.body === 'function' ? drawer.body({ close: closeDrawer }) : drawer.body}</div>
          </>
        )}
      </aside>
      <div className="toasts" ref={toastBox} aria-live="polite" {...{ popover: 'manual' }}>
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast--${t.kind}`}>
            <Icon name={t.kind === 'error' ? 'circle-alert' : 'circle-check'} /><span className="toast-text">{t.msg}</span>
            <button className="toast-close" type="button" aria-label="Fechar" onClick={() => setToasts((x) => x.filter((y) => y.id !== t.id))}><Icon name="x" className="icon--sm" /></button>
          </div>
        ))}
      </div>
    </Ui.Provider>
  );
}

function DialogHost({ req, onDone }) {
  const ref = useRef(null);
  const { title, body, fields = [], confirmLabel = 'Confirmar', cancelLabel = 'Cancelar', danger = false, hideCancel = false } = req.opts;
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} className="modal modal--small" onClose={() => {
      const ok = ref.current.returnValue === 'ok';
      onDone(ok ? Object.fromEntries(new FormData(ref.current.querySelector('form'))) : null);
    }}>
      <form method="dialog" className="modal-card">
        <div className="modal-head"><h2>{title}</h2></div>
        <div className="modal-body">
          {body && (typeof body === 'string' ? <p className="modal-text">{body}</p> : body)}
          {fields.map((f) => (
            f.type === 'checkbox'
              ? <label key={f.name} className="check"><input name={f.name} type="checkbox" defaultChecked={!!f.value} /><span>{f.label}</span></label>
              : <label key={f.name}><span>{f.label}</span>
                <span className="control">
                  {f.type === 'select'
                    ? <select name={f.name} defaultValue={f.value ?? ''} required={f.required}>{(f.options || []).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
                    : f.type === 'textarea'
                      ? <textarea name={f.name} rows={3} defaultValue={f.value ?? ''} required={f.required} minLength={f.minLength} maxLength={f.maxLength} placeholder={f.placeholder} />
                      : <input name={f.name} type={f.type || 'text'} defaultValue={f.value ?? ''} required={f.required} readOnly={f.readOnly} minLength={f.minLength} maxLength={f.maxLength} step={f.step} min={f.min} max={f.max} placeholder={f.placeholder} inputMode={f.inputMode} autoComplete="off" autoCapitalize={f.type === 'url' || f.type === 'email' ? 'none' : undefined} />}
                </span>
                {f.hint && <small className="field-hint">{f.hint}</small>}
              </label>
          ))}
        </div>
        <div className="modal-foot">
          {!hideCancel && <button className="btn ghost" value="cancel" formNoValidate>{cancelLabel}</button>}
          <button className={`btn ${danger ? 'danger' : 'primary'}`} value="ok">{confirmLabel}</button>
        </div>
      </form>
    </dialog>
  );
}

// ---------- Selos ----------
const STATUS = { active: ['active', 'Ativa'], blocked: ['blocked', 'Bloqueada'], revoked: ['expired', 'Removida'], pending: ['pending', 'Pendente'], expired: ['expired', 'Vencida'], overdue: ['expired', 'Vencido'], suspended: ['blocked', 'Suspensa'], paid: ['active', 'Paga'], open: ['pending', 'Em aberto'] };
export function Badge({ status, label }) {
  const [cls, txt] = STATUS[status] || ['', status || '—'];
  return <span className={`badge ${cls}`}>{label || txt}</span>;
}
export const OnlineBadge = ({ online }) => (online ? <span className="badge online"><i />Online</span> : <span className="badge">Offline</span>);
export function DueBadge({ days }) {
  if (days == null) return <span className="muted">—</span>;
  if (days < 0) return <Badge status="overdue" label={`Vencido há ${-days} dia(s)`} />;
  if (days === 0) return <Badge status="pending" label="Vence hoje" />;
  if (days <= 7) return <Badge status="pending" label={`Vence em ${days} dia(s)`} />;
  return <Badge status="active" label={`Em ${days} dias`} />;
}
export const PlatformName = ({ p }) => PLATFORM[p] || p || '—';

// ---------- Blocos de página ----------
export const PageHead = ({ title, children }) => <header className="page-head"><div><h1>{title}</h1></div>{children}</header>;

export function Stat({ label, value, hint, tone = 'neutral', href }) {
  const inner = <><span className="stat-label">{label}</span><b>{value}</b><span className="stat-hint">{hint || ''}</span></>;
  return href ? <a className={`stat tone-${tone}`} href={href}>{inner}</a> : <div className={`stat tone-${tone}`}>{inner}</div>;
}
export function CopyButton({ text, label = 'Copiar', aria, done = 'Copiado.', small = true, icon = true, className = '' }) {
  const { toast } = useUi();
  return (
    <button type="button" className={`btn ${small ? 'small' : ''} ${icon && !label ? 'icon-only' : ''} ${className}`} aria-label={aria || label || 'Copiar'}
      onClick={async () => { if (!text) return toast('Link ainda não configurado.', 'error'); const ok = await copyText(text); toast(ok ? done : 'Não foi possível copiar.', ok ? 'success' : 'error'); }}>
      {icon && <Icon name="copy" className="icon--sm" />}{label}
    </button>
  );
}
export function Tabs({ tabs, value, onChange }) {
  return (
    <div className="tabs" role="tablist">
      {tabs.map(([k, label, count]) => (
        <button key={k} type="button" role="tab" className="tab" aria-selected={value === k} onClick={() => onChange(k)}>{label}{count ? <span className="tab-count">{count}</span> : null}</button>
      ))}
    </div>
  );
}
export const ListItem = ({ left, right }) => <div className="list-item"><div>{left}</div><div>{right}</div></div>;
export const EmptyOk = ({ text }) => <div className="empty empty--compact"><span className="empty-icon"><Icon name="circle-check" className="icon--xl" /></span><p>{text}</p></div>;
export const Empty = ({ icon = 'search-x', title, text }) => <div className="empty"><span className="empty-icon"><Icon name={icon} className="icon--xl" /></span><b>{title}</b>{text && <p>{text}</p>}</div>;
export const RowActions = ({ items }) => (
  <span className="row-actions">{items.filter(Boolean).map((i) => <button key={i.label} type="button" className={`btn small ghost ${i.danger ? 'danger' : ''}`} onClick={i.onClick}>{i.label}</button>)}</span>
);
export const Skeleton = ({ rows = 6, cols }) => Array.from({ length: rows }, (_, r) => <tr key={r} className="is-skeleton">{Array.from({ length: cols }, (_, c) => <td key={c}><span className="skeleton" /></td>)}</tr>);

export function Pager({ meta, onPage }) {
  const pages = meta?.totalPages || meta?.pages || 1, cur = meta?.page || 1;
  if (pages <= 1) return <nav className="pager" aria-label="Páginas" />;
  const set = [...new Set([1, pages, cur - 1, cur, cur + 1].filter((p) => p >= 1 && p <= pages))].sort((a, b) => a - b);
  const items = []; let prev = 0;
  for (const p of set) { if (p - prev > 1) items.push(<span key={`g${p}`} className="pager-gap">…</span>); items.push(<button key={p} type="button" className={`btn small ${p === cur ? 'primary' : ''}`} aria-current={p === cur ? 'page' : undefined} onClick={() => onPage(p)}>{p}</button>); prev = p; }
  return (
    <nav className="pager" aria-label="Páginas">
      {cur > 1 && <button type="button" className="btn small" aria-label="Anterior" onClick={() => onPage(cur - 1)}><Icon name="chevron-left" className="icon--sm" /></button>}
      {items}
      {cur < pages && <button type="button" className="btn small" aria-label="Próxima" onClick={() => onPage(cur + 1)}><Icon name="chevron-right" className="icon--sm" /></button>}
      <span className="pager-info">Página {cur} de {pages}</span>
    </nav>
  );
}

// ---------- Tabela responsiva ----------
/** Copia o texto de cada <th> para o atributo data-label das células. No celular a CSS troca a tabela por cartões e usa esse rótulo. */
export function useStackLabels(ref) {
  useEffect(() => {
    const t = ref.current; if (!t) return;
    const apply = () => {
      const labels = [...t.querySelectorAll('thead th')].map((th) => th.textContent.trim());
      t.querySelectorAll('tbody tr').forEach((tr) => [...tr.children].forEach((td, i) => { if (labels[i] && td.dataset.label !== labels[i]) td.dataset.label = labels[i]; }));
    };
    apply();
    const mo = new MutationObserver(apply); mo.observe(t.querySelector('tbody') || t, { childList: true, subtree: true });
    return () => mo.disconnect();
  });
}
export function DataTable({ head, children, loading, cols = 6, empty, className = '' }) {
  const ref = useRef(null);
  useStackLabels(ref);
  return (
    <div className={`table-wrap ${className}`}>
      <table className="table table--stack" ref={ref}>
        <thead><tr>{head}</tr></thead>
        <tbody>{loading ? <Skeleton rows={5} cols={cols} /> : children}</tbody>
      </table>
      {empty}
    </div>
  );
}

// ---------- Listas paginadas ----------
const useDebounced = (v, ms = 300) => { const [d, setD] = useState(v); useEffect(() => { const t = setTimeout(() => setD(v), ms); return () => clearTimeout(t); }, [v, ms]); return d; };

export function useList(path, base = {}) {
  const [params, setParams] = useState({ page: 1, ...base });
  const [st, setSt] = useState({ loading: true, rows: [], meta: null, error: '' });
  const seq = useRef(0);
  const key = JSON.stringify(params);
  const load = useCallback(async () => {
    const my = ++seq.current;
    setSt((s) => ({ ...s, loading: true, error: '' }));
    try {
      const r = await api(path, { query: params });
      if (my === seq.current) setSt({ loading: false, rows: r.data || [], meta: r.meta || null, error: '' });
    } catch (ex) { if (my === seq.current) setSt((s) => ({ ...s, loading: false, error: errMsg(ex) })); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, key]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { window.addEventListener('data-changed', load); return () => window.removeEventListener('data-changed', load); }, [load]);
  return { ...st, params, reload: load, setFilter: (patch) => setParams((p) => ({ ...p, ...patch, page: 1 })), setPage: (page) => setParams((p) => ({ ...p, page })) };
}

/** Página de lista do clone: busca, filtros, tabela, vazio e paginação. */
export function ListPage({ title, headExtra, placeholder, list, filters, columns, renderRow, emptyTitle, emptyText, base }) {
  const [q, setQ] = useState(list.params.q || '');
  const dq = useDebounced(q);
  useEffect(() => { if ((list.params.q || '') !== dq) list.setFilter({ q: dq }); /* eslint-disable-next-line */ }, [dq]);
  const filtered = Object.entries(list.params).some(([k, v]) => k !== 'page' && v && v !== base[k]);
  return (
    <section className="page">
      <PageHead title={title}>{headExtra}</PageHead>
      <div className={`filters ${filters ? 'filters--more' : ''}`}>
        <label className="control search"><Icon name="search" /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} aria-label="Buscar" autoComplete="off" /></label>
        {filters && <div className="filter-row">{filters}</div>}
        <b className="filters-total" aria-live="polite">{list.meta?.total != null ? `${list.meta.total} no total` : ''}</b>
      </div>
      {list.error && <div className="callout callout--danger" role="alert"><Icon name="circle-alert" /><span>{list.error}</span><button className="btn small" type="button" onClick={list.reload}>Tentar de novo</button></div>}
      <DataTable head={columns} loading={list.loading && !list.rows.length} cols={7}
        empty={!list.loading && !list.error && !list.rows.length && (
          <div className="empty"><span className="empty-icon"><Icon name="search-x" className="icon--xl" /></span>
            <b>{filtered ? 'Nada corresponde aos filtros' : emptyTitle}</b><p>{filtered ? 'Tente outra busca ou limpe os filtros.' : emptyText}</p></div>
        )}>
        {list.rows.map(renderRow)}
      </DataTable>
      <Pager meta={list.meta} onPage={list.setPage} />
    </section>
  );
}

/** Carrega dados de uma página ao entrar e quando algo muda. */
export function useLoad(fn, deps = []) {
  const [st, setSt] = useState({ loading: true, data: null, error: '' });
  const load = useCallback(async () => {
    try { setSt({ loading: false, data: await fn(), error: '' }); }
    catch (ex) { setSt({ loading: false, data: null, error: errMsg(ex) }); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { window.addEventListener('data-changed', load); return () => window.removeEventListener('data-changed', load); }, [load]);
  return { ...st, reload: load };
}
export const LoadError = ({ error, onRetry }) => error ? (
  <div className="callout callout--danger load-error" role="alert"><Icon name="circle-alert" /><span>{error}</span>
    <button className="btn small" type="button" onClick={onRetry}><Icon name="refresh-cw" className="icon--sm" />Tentar de novo</button></div>
) : null;
