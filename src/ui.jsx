import { Fragment, createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Icon } from './icons.jsx';
import MacScan from './pages/MacScan.jsx';

const Ui = createContext(null);
export const useUi = () => useContext(Ui);

export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}

/**
 * toast(mensagem, 'bad'?), form({ title, text, fields, submit, danger, onSubmit }) e openDrawer({ kicker, title, meta, body }).
 * form() mostra uma janela; o erro do servidor aparece nela e ela só fecha quando onSubmit dá certo.
 */
export function UiProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const [dialog, setDialog] = useState(null);
  const [drawer, setDrawer] = useState(null);
  const counter = useRef(0);
  const lastFocus = useRef(null);
  const toastBox = useRef(null);
  const toast = useCallback((text, tone = 'ok') => {
    const id = ++counter.current;
    setToasts((list) => [...list, { id, text, tone }]);
    setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), tone === 'bad' ? 7000 : 4000);
  }, []);
  useEffect(() => { if (toasts.length) { try { toastBox.current?.showPopover?.(); } catch { /* navegador sem popover */ } } }, [toasts]);
  const form = useCallback((options) => new Promise((resolve) => setDialog({ ...options, resolve, key: ++counter.current })), []);
  /** Ação direta, sem janela. */
  const run = useCallback(async (fn, message) => {
    try { const result = await fn(); if (message) toast(message); return result ?? true; }
    catch (e) { toast(e.message, 'bad'); return null; }
  }, [toast]);
  const openDrawer = useCallback((d) => { lastFocus.current = document.activeElement; setDrawer(d); }, []);
  const closeDrawer = useCallback(() => { setDrawer(null); lastFocus.current?.focus?.(); }, []);
  const close = (result) => { dialog.resolve(result); setDialog(null); };
  return (
    <Ui.Provider value={{ toast, form, run, openDrawer, closeDrawer }}>
      {children}
      {dialog && <Dialog {...dialog} key={dialog.key} close={close} />}
      <div className="drawer-backdrop" hidden={!drawer} onClick={closeDrawer} />
      <aside className="drawer" role="dialog" aria-modal="true" aria-label={drawer?.title || 'Detalhes'} hidden={!drawer}>
        {drawer && (
          <>
            <header className="drawer-head">
              <div><span className="drawer-kicker">{drawer.kicker}</span><h2 className="drawer-name">{drawer.title}</h2>{drawer.meta && <p className="drawer-meta">{drawer.meta}</p>}</div>
              <button className="btn ghost icon-only" type="button" onClick={closeDrawer} aria-label="Fechar"><Icon name="x" /></button>
            </header>
            <div className="drawer-body">{drawer.body({ close: closeDrawer })}</div>
          </>
        )}
      </aside>
      <div className="toasts" ref={toastBox} aria-live="polite" {...{ popover: 'manual' }}>
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.tone === 'bad' ? 'toast--error' : ''}`}>
            <Icon name={t.tone === 'bad' ? 'circle-alert' : 'circle-check'} /><span className="toast-text">{t.text}</span>
            <button className="toast-close" type="button" aria-label="Fechar aviso" onClick={() => setToasts((x) => x.filter((y) => y.id !== t.id))}><Icon name="x" className="icon--sm" /></button>
          </div>
        ))}
      </div>
    </Ui.Provider>
  );
}

function Dialog({ title, text, fields = [], submit = 'Salvar', cancel = 'Cancelar', danger, onSubmit, close }) {
  const ref = useRef(null);
  const [values, setValues] = useState(() => Object.fromEntries(fields.map((f) => [f.name, f.value ?? ''])));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { ref.current.showModal(); }, []);
  const send = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setError('');
    try { await onSubmit?.(values); close(true); }
    catch (ex) { setError(ex.message); setBusy(false); }
  };
  return (
    <dialog ref={ref} className="modal" onCancel={(e) => { if (e.target !== e.currentTarget) return; /* desistir de escolher a foto do QR não fecha a janela */ e.preventDefault(); if (!busy) close(null); }}>
      <form className="modal-card" onSubmit={send}>
        <div className="modal-head"><h2>{title}</h2></div>
        <div className="modal-body">
          {text && <p style={{ marginBottom: 12 }}>{text}</p>}
          {/* `value` é só o valor inicial: fica fora de `input`, senão a escolha da lista não aparece na tela. */}
          {fields.map(({ name, label, hint, options, value: _initial, ...input }) => (
            <Fragment key={name}>
            <Field label={label} hint={hint}>
              {options
                ? <select value={values[name]} onChange={(e) => setValues({ ...values, [name]: e.target.value })} {...input}>
                    {options.map(([value, option]) => <option key={value} value={value}>{option}</option>)}
                  </select>
                : input.type === 'textarea'
                  ? <textarea {...input} type={undefined} value={values[name]} onChange={(e) => setValues({ ...values, [name]: e.target.value })} />
                  : <input {...input} value={values[name]} onChange={(e) => setValues({ ...values, [name]: e.target.value })} />}
            </Field>
            {/* Todo formulário que pede o MAC da TV também lê o QR Code dela. */}
            {name === 'mac' && !input.readOnly && <MacScan onMac={(mac) => setValues((v) => ({ ...v, mac }))} />}
            </Fragment>
          ))}
          {error && <p className="error" role="alert" style={{ marginTop: 12 }}>{error}</p>}
        </div>
        <div className="modal-foot">
          <button type="button" className="btn ghost" onClick={() => close(null)} disabled={busy}>{cancel}</button>
          <button className={`btn ${danger ? 'danger' : 'primary'}`} disabled={busy}>{busy ? 'Aguarde…' : submit}</button>
        </div>
      </form>
    </dialog>
  );
}

export const Field = ({ label, hint, icon, action, children }) => (
  <label className="field">
    <span>{label}</span>
    <span className={`control ${action ? 'control--action' : ''}`}>{icon && <Icon name={icon} />}{children}{action}</span>
    {hint && <small>{hint}</small>}
  </label>
);

/** Carrega dados e recarrega quando `deps` muda. Respostas atrasadas são ignoradas. */
/** `live: false`: não recarrega a cada aviso de tempo real (telas que consultam um servidor de fora, como o painel IPTV). */
export function useLoad(fn, deps = [], { live = true } = {}) {
  const [state, setState] = useState({ data: null, error: '', loading: true });
  const sequence = useRef(0);
  const latest = useRef(fn);
  latest.current = fn;
  const reload = useCallback(async () => {
    const current = ++sequence.current;
    try {
      const data = await latest.current();
      if (current === sequence.current) setState({ data, error: '', loading: false });
    } catch (e) {
      if (current === sequence.current) setState((s) => ({ ...s, error: e.message, loading: false }));
    }
  }, []);
  useEffect(() => { reload(); return () => { sequence.current += 1; }; }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!live) return undefined; window.addEventListener('data-changed', reload); return () => window.removeEventListener('data-changed', reload); }, [reload, live]);
  return { ...state, reload };
}
export const notifyChanged = () => window.dispatchEvent(new Event('data-changed'));

const TONE = { ok: 'active', warn: 'pending', bad: 'blocked', info: 'info', alert: 'expired', muted: '' };
export const Badge = ({ tone = 'muted', children }) => <span className={`badge ${TONE[tone] ?? ''}`}>{children}</span>;
export const OnlineBadge = ({ online }) => (online ? <span className="badge online"><i />Online</span> : <span className="badge">Offline</span>);

/** Abas de uma tela composta (ex.: "DNS e códigos" + "Saúde da DNS"): aparecem logo abaixo do título da tela. */
export const PageNav = createContext(null);
export const Page = ({ title, sub, actions, children }) => {
  const nav = useContext(PageNav);
  return (
    <section className="page">
      <header className="page-head"><div><h1>{title}</h1>{sub && <p className="page-sub">{sub}</p>}</div>{actions && <div className="btn-row">{actions}</div>}</header>
      {nav}
      {children}
    </section>
  );
};

export const Card = ({ icon, title, extra, children }) => (
  <div className="card">
    <div className="card-head"><h2 className="card-title">{icon && <Icon name={icon} />}{title}</h2>{extra}</div>
    {children}
  </div>
);

export function Stat({ label, value, hint, tone = 'neutral', href }) {
  const inner = <><span className="stat-label">{label}</span><b>{value ?? '—'}</b><span className="stat-hint">{hint || ''}</span></>;
  return href ? <a className={`stat tone-${tone}`} href={href}>{inner}</a> : <div className={`stat tone-${tone}`}>{inner}</div>;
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
export const Empty = ({ icon = 'search-x', title, text }) => (
  <div className="empty"><span className="empty-icon"><Icon name={icon} className="icon--xl" /></span><b>{title}</b>{text && <p>{text}</p>}</div>
);
export const Callout = ({ tone, icon = 'info', children }) => (
  <div className={`callout ${tone === 'danger' ? 'callout--danger' : ''}`} role={tone === 'danger' ? 'alert' : undefined}><Icon name={icon} /><span>{children}</span></div>
);
export const LoadError = ({ load }) => (load.error ? (
  <div className="callout callout--danger" role="alert"><Icon name="circle-alert" /><span>{load.error}</span>
    <button className="btn small" type="button" onClick={load.reload}><Icon name="refresh-cw" className="icon--sm" />Tentar de novo</button></div>
) : null);

/** Menuzinho "⋯" por linha (`inline` mostra os botões soltos, para dentro de gavetas). */
export function RowActions({ items, inline, label = 'Ações', icon, compact }) {
  const list = items.filter(Boolean);
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const pop = useRef(null);
  const [pos, setPos] = useState({ top: 0, right: 0 });
  const toggle = () => {
    if (!open && box.current) {
      const r = box.current.getBoundingClientRect();
      const below = window.innerHeight - r.bottom - 12, above = r.top - 12;
      const up = below < Math.min(list.length * 42 + 12, 320) && above > below;
      const room = Math.max(120, up ? above : below);
      setPos({ left: Math.max(8, Math.min(r.right - 210, window.innerWidth - 218)), maxHeight: room, ...(up ? { bottom: window.innerHeight - r.top + 4 } : { top: r.bottom + 4 }) });
    }
    setOpen(!open);
  };
  useEffect(() => {
    if (!open) return undefined;
    const scroll = (e) => { if (!pop.current?.contains(e.target)) setOpen(false); };
    window.addEventListener('scroll', scroll, true);
    const close = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', close); document.addEventListener('keydown', esc);
    return () => { window.removeEventListener('scroll', scroll, true); document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', esc); };
  }, [open]);
  if (inline) return <span className="row-actions">{list.map((i) => <button key={i.label} type="button" className={`btn small ghost ${i.danger ? 'danger' : ''}`} onClick={i.onClick}>{i.label}</button>)}</span>;
  if (!list.length) return null;
  if (list.length === 1 && !compact) { const i = list[0]; return <button type="button" className={`btn small ${i.danger ? 'danger' : ''}`} onClick={i.onClick}>{i.label}</button>; }
  return (
    <span className="rowmenu" ref={box}>
      {compact ? <button type="button" className="btn small icon-only" aria-label={label} title={label} aria-haspopup="menu" aria-expanded={open} onClick={toggle}><Icon name="ellipsis" className="icon--sm" /></button>
        : <button type="button" className="btn small" aria-haspopup="menu" aria-expanded={open} onClick={toggle}>{icon && <><Icon name={icon} className="icon--sm" />{' '}</>}{label} <Icon name="chevron-down" className="icon--sm" /></button>}
      {open && (
        <div className="rowmenu-pop" role="menu" ref={pop} style={pos}>
          {list.map((i) => <button key={i.label} type="button" role="menuitem" className={i.danger ? 'danger' : ''} onClick={() => { setOpen(false); i.onClick(); }}>{i.label}</button>)}
        </div>
      )}
    </span>
  );
}

/** Tabela com estados de carregando, erro e vazio. `columns`: [[título, render]]. */
export function Table({ load, rows = [], columns, emptyIcon, emptyTitle = 'Nada encontrado', emptyText, head = {} }) {
  return (
    <>
      <LoadError load={load} />
      <div className="table-wrap">
        <table className="table">
          <thead><tr>{columns.map(([name]) => <th key={name} className={name === 'Ações' ? 'actions' : undefined}>{name === 'Ações' ? '' : (head[name] ?? name)}</th>)}</tr></thead>
          <tbody>
            {load.loading && !rows.length
              ? Array.from({ length: 4 }, (_, r) => <tr key={r}>{columns.map(([name]) => <td key={name}><span className="skeleton" /></td>)}</tr>)
              : rows.map((row) => <tr key={row.id || row.mac}>{columns.map(([name, render]) => <td key={name} data-label={name} className={name === 'Ações' ? 'actions' : undefined}>{render(row)}</td>)}</tr>)}
          </tbody>
        </table>
        {!load.loading && !load.error && !rows.length && <Empty icon={emptyIcon} title={emptyTitle} text={emptyText} />}
      </div>
    </>
  );
}

export function Pager({ meta, onPage }) {
  const pages = meta?.totalPages || 1, cur = meta?.page || 1;
  if (pages <= 1) return null;
  return (
    <nav className="pager" aria-label="Páginas">
      <button type="button" className="btn small" aria-label="Anterior" disabled={cur <= 1} onClick={() => onPage(cur - 1)}><Icon name="chevron-left" className="icon--sm" /></button>
      <button type="button" className="btn small" aria-label="Próxima" disabled={cur >= pages} onClick={() => onPage(cur + 1)}><Icon name="chevron-right" className="icon--sm" /></button>
      <span className="pager-info">Página {cur} de {pages}</span>
    </nav>
  );
}

export function CopyButton({ text, label = 'Copiar', aria, done = 'Copiado.', className = 'small' }) {
  const { toast } = useUi();
  const copy = async () => { const ok = await copyText(text); toast(ok ? done : 'Não foi possível copiar. Selecione e copie.', ok ? 'ok' : 'bad'); };
  return (
    <button type="button" className={`btn ${className} ${label ? '' : 'icon-only'}`} aria-label={aria || label || 'Copiar'} onClick={copy}>
      <Icon name="copy" className="icon--sm" />{label}
    </button>
  );
}

/** Campo de segredo (senha, token, chave) com o botão de mostrar. */
export function Secret({ label, hint, icon = 'lock', ...input }) {
  const [shown, setShown] = useState(false);
  return (
    <Field label={label} hint={hint} icon={icon} action={<button type="button" className="btn small ghost icon-only" onClick={() => setShown(!shown)} aria-label={shown ? 'Esconder' : 'Mostrar'} aria-pressed={shown}><Icon name={shown ? 'eye-off' : 'eye'} className="icon--sm" /></button>}>
      <input type={shown ? 'text' : 'password'} autoComplete="new-password" spellCheck={false} autoCapitalize="none" {...input} />
    </Field>
  );
}
