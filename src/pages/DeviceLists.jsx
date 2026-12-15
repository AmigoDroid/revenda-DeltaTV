import { useState } from 'react';
import { api, errMsg } from '../lib/api.js';
import { Badge, ListItem, LoadError, useLoad, useUi } from '../ui.jsx';

/** Listas (playlists) de uma TV: ver, adicionar/atualizar e remover. Aberta na gaveta lateral. */
export default function DeviceLists({ activationId }) {
  const d = useLoad(() => api(`/partner/devices/${activationId}/lists`), [activationId]);
  const { confirm, act, toast } = useUi();
  const [mode, setMode] = useState('');
  const [f, setF] = useState({});
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const rows = d.data?.activations || [];
  const kind = mode || (d.data?.allowPlaylistMode === false ? 'partner' : 'playlist');
  const field = (name, label, props = {}) => (
    <label><span>{label}</span><span className="control"><input value={f[name] || ''} onChange={(e) => setF({ ...f, [name]: e.target.value })} autoComplete="off" required {...props} /></span></label>
  );
  const add = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true);
    const configuration = kind === 'playlist'
      ? { mode: 'playlist', confirm: true, name: f.name?.trim(), url: f.url?.trim() }
      : { mode: 'partner', confirm: true, code: f.code?.trim(), username: f.username?.trim(), password: f.password };
    try {
      const r = await api(`/partner/devices/${activationId}/add-list`, { method: 'POST', body: { configuration } });
      if (r.cancelled) setErr(r.message || 'Nada foi alterado.'); else { setF({}); toast('Lista salva na TV.'); d.reload(); }
    } catch (ex) { setErr(errMsg(ex)); } finally { setBusy(false); }
  };
  const remove = async (l) => {
    if (!await confirm(`Remover ${l.listName || 'esta lista'} desta TV?`, { title: 'Remover lista', danger: true, confirmLabel: 'Remover' })) return;
    const r = await act(() => api(`/partner/devices/${activationId}/remove-list`, { method: 'POST', body: { activationId: l.activationId } }));
    if (r) { toast(r.removed === false ? r.message : 'Lista removida.', r.removed === false ? 'error' : 'success'); d.reload(); }
  };
  return (
    <>
      <LoadError error={d.error} onRetry={d.reload} />
      {d.data && <div className="list">{rows.length ? rows.map((l) => (
        <ListItem key={l.activationId} left={<><b>{l.listName || (l.kind === 'partner' ? 'Lista por código' : 'Sem lista')}</b><br /><small className="muted">{l.message || ''}</small></>}
          right={<><Badge status={l.status} />{(l.configured || l.listName) && <button type="button" className="btn small ghost danger" onClick={() => remove(l)}>Remover</button>}</>} />
      )) : <p className="muted">Nenhuma lista nesta TV.</p>}</div>}
      {d.data && (
        <form onSubmit={add}>
          <h3>Adicionar ou trocar lista</h3>
          {d.data.allowPlaylistMode && <label><span>Tipo</span><span className="control"><select value={kind} onChange={(e) => { setMode(e.target.value); setErr(''); }}>
            <option value="playlist">Lista por link (M3U)</option><option value="partner">Código + usuário e senha</option></select></span></label>}
          {kind === 'playlist' ? <>{field('name', 'Nome da lista', { maxLength: 160 })}{field('url', 'Link da lista', { type: 'url', maxLength: 2048 })}</>
            : <>{field('code', 'Código', { minLength: 4, maxLength: 12 })}{field('username', 'Usuário', { maxLength: 128 })}{field('password', 'Senha', { type: 'password', maxLength: 128 })}</>}
          {err && <p className="error" role="alert">{err}</p>}
          <button className="btn primary" type="submit" disabled={busy}>Salvar lista</button>
        </form>
      )}
    </>
  );
}
