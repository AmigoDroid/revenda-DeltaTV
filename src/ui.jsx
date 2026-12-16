import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

const Ui = createContext(null);
export const useUi = () => useContext(Ui);

/**
 * toast(mensagem, 'bad'?) e form({ title, text, fields, submit, danger, onSubmit }).
 * form() mostra um diálogo; o erro do servidor aparece nele e ele só fecha quando onSubmit dá certo.
 */
export function UiProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const [dialog, setDialog] = useState(null);
  const counter = useRef(0);
  const toast = useCallback((text, tone = 'ok') => {
    const id = ++counter.current;
    setToasts((list) => [...list, { id, text, tone }]);
    setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), 6000);
  }, []);
  const form = useCallback((options) => new Promise((resolve) => setDialog({ ...options, resolve, key: ++counter.current })), []);
  /** Ação direta, sem diálogo. */
  const run = useCallback(async (fn, message) => {
    try { const result = await fn(); if (message) toast(message); return result ?? true; }
    catch (e) { toast(e.message, 'bad'); return null; }
  }, [toast]);
  const close = (result) => { dialog.resolve(result); setDialog(null); };
  return (
    <Ui.Provider value={{ toast, form, run }}>
      {children}
      {dialog && <Dialog {...dialog} key={dialog.key} close={close} />}
      <div className="toasts" aria-live="polite">{toasts.map((t) => <div key={t.id} className={`toast ${t.tone}`}>{t.text}</div>)}</div>
    </Ui.Provider>
  );
}

function Dialog({ title, text, fields = [], submit = 'Salvar', danger, onSubmit, close }) {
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
    <dialog ref={ref} onCancel={(e) => { e.preventDefault(); if (!busy) close(null); }}>
      <form onSubmit={send}>
        <h2>{title}</h2>
        {text && <p className="muted">{text}</p>}
        {fields.map(({ name, label, hint, options, ...input }) => (
          <Field key={name} label={label} hint={hint}>
            {options
              ? <select value={values[name]} onChange={(e) => setValues({ ...values, [name]: e.target.value })} {...input}>
                  {options.map(([value, option]) => <option key={value} value={value}>{option}</option>)}
                </select>
              : <input {...input} value={values[name]} onChange={(e) => setValues({ ...values, [name]: e.target.value })} />}
          </Field>
        ))}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="actions end">
          <button type="button" className="btn" onClick={() => close(null)} disabled={busy}>Cancelar</button>
          <button className={`btn ${danger ? 'danger' : 'primary'}`} disabled={busy}>{busy ? 'Aguarde…' : submit}</button>
        </div>
      </form>
    </dialog>
  );
}

export const Field = ({ label, hint, children }) => (
  <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>
);

/** Carrega dados e recarrega quando `deps` muda. Respostas atrasadas são ignoradas. */
export function useLoad(fn, deps = []) {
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
  return { ...state, reload };
}

export const Badge = ({ tone = 'muted', children }) => <span className={`badge ${tone}`}>{children}</span>;

export const Page = ({ title, actions, children }) => (
  <section className="page">
    <header className="page-head"><h1>{title}</h1><div className="actions">{actions}</div></header>
    {children}
  </section>
);

/** Tabela com estados de carregando, erro e vazio. No celular cada linha vira um cartão. */
export function Table({ load, rows = [], columns, empty = 'Nada encontrado.' }) {
  return (
    <>
      {load.error && <p className="error" role="alert">{load.error} <button type="button" className="btn small" onClick={load.reload}>Tentar de novo</button></p>}
      {rows.length > 0 && (
        <div className="card table-card">
          <table>
            <thead><tr>{columns.map(([name]) => <th key={name}>{name}</th>)}</tr></thead>
            <tbody>{rows.map((row) => <tr key={row.id || row.mac}>{columns.map(([name, render]) => <td key={name} data-label={name}>{render(row)}</td>)}</tr>)}</tbody>
          </table>
        </div>
      )}
      {!rows.length && !load.error && <p className="card muted">{load.loading ? 'Carregando…' : empty}</p>}
    </>
  );
}

export function Pager({ meta, onPage }) {
  if (!meta || meta.totalPages <= 1) return null;
  return (
    <div className="actions end">
      <span className="muted">Página {meta.page} de {meta.totalPages}</span>
      <button type="button" className="btn small" disabled={meta.page <= 1} onClick={() => onPage(meta.page - 1)}>Anterior</button>
      <button type="button" className="btn small" disabled={meta.page >= meta.totalPages} onClick={() => onPage(meta.page + 1)}>Próxima</button>
    </div>
  );
}

export function CopyButton({ text, label = 'Copiar' }) {
  const { toast } = useUi();
  const copy = () => navigator.clipboard.writeText(text).then(() => toast('Copiado.'), () => toast('Não foi possível copiar. Selecione e copie.', 'bad'));
  return <button type="button" className="btn small" onClick={copy}>{label}</button>;
}
