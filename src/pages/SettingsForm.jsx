import { useEffect, useState } from 'react';
import { api, apiOr, errMsg } from '../lib/api.js';
import { LoadError, useUi } from '../ui.jsx';

/** Cartão que lê (GET) e salva (PUT) um conjunto de campos. fields: [chave, rótulo, tipo, máximo] */
export default function SettingsForm({ path, title, fields, preview }) {
  const { toast } = useUi();
  const [f, setF] = useState(null);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState('');
  const load = () => { setError(''); apiOr(path, {}, null).then((r) => { setMissing(!r); setF(r || {}); }).catch((ex) => setError(errMsg(ex))); };
  useEffect(load, [path]);
  const save = async (e) => {
    e.preventDefault();
    const body = Object.fromEntries(fields.map(([k]) => [k, (f[k] || '').trim()]));
    try { await api(path, { method: 'PUT', body }); toast('Alterações salvas.'); }
    catch (ex) { toast(errMsg(ex), 'error'); }
  };
  if (error) return <LoadError error={error} onRetry={load} />;
  if (!f) return null;
  return <>
    <form className="card card--pad" onSubmit={save}>
      <h2 className="card-title">{title}</h2>
      {missing && <p className="muted">O servidor ainda não aceita esta configuração.</p>}
      {fields.map(([k, label, type = 'text', max = 200]) => {
        const props = { value: f[k] || '', maxLength: max, onChange: (e) => setF({ ...f, [k]: e.target.value }) };
        return <label key={k}><span>{label}</span><span className="control">{type === 'area' ? <textarea rows={3} {...props} /> : <input type={type} {...props} />}</span></label>;
      })}
      <button className="btn primary" type="submit" disabled={missing}>Salvar</button>
    </form>
    {preview?.(f)}
  </>;
}
