import { useState } from 'react';
import { Icon } from '../icons.jsx';
import { api, errMsg, logout } from '../lib/api.js';
import { fmtDate } from '../lib/format.js';
import { PageHead, useUi } from '../ui.jsx';

const SITUATION = { active: 'Ativa', pending: 'Pendente', expired: 'Vencida', suspended: 'Suspensa', blocked: 'Bloqueada', cancelled: 'Cancelada' };

export default function Conta({ me }) {
  const { toast } = useUi();
  const [f, setF] = useState({ current: '', next: '' });
  const [err, setErr] = useState('');
  const submit = async (e) => {
    e.preventDefault(); setErr('');
    try { await api('/auth/change-password', { method: 'POST', body: { currentPassword: f.current, newPassword: f.next } }); setF({ current: '', next: '' }); toast('Senha alterada. Entre novamente com a nova senha.'); await logout(); }
    catch (ex) { setErr(errMsg(ex)); }
  };
  const kv = [['Nome', me.name], ['E-mail', me.email], ['Situação', SITUATION[me.effectiveStatus] || me.effectiveStatus], ['Vigência até', fmtDate(me.endsAt)],
    ['Mensalidade vence', me.dueDay ? `dia ${me.dueDay} (tolerância de ${me.graceDays ?? 0} dia(s))` : '—'], ['TVs ativadas por código', me.deviceLimit != null ? `${me.deviceCount} de ${me.deviceLimit}` : me.deviceCount]];
  return (
    <section className="page">
      <PageHead title="Configurações" />
      <div className="card"><div className="card-head"><h2 className="card-title"><Icon name="user" />Minha conta</h2></div>
        <dl className="kv">{kv.map(([k, v]) => <div key={k} style={{ display: 'contents' }}><dt>{k}</dt><dd>{v ?? '—'}</dd></div>)}</dl></div>
      <form className="card" onSubmit={submit} autoComplete="off">
        <div className="card-head"><h2 className="card-title"><Icon name="lock" />Trocar senha</h2></div>
        <label><span>Senha atual</span><span className="control"><Icon name="lock" /><input type="password" autoComplete="current-password" required value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} /></span></label>
        <label><span>Nova senha (mínimo 12 caracteres)</span><span className="control"><Icon name="lock" /><input type="password" autoComplete="new-password" minLength={12} maxLength={128} required value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} /></span></label>
        {err && <p className="error" role="alert">{err}</p>}
        <button className="btn primary" type="submit">Salvar nova senha</button>
      </form>
    </section>
  );
}
