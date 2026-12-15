import { useEffect, useState } from 'react';
import { Icon } from '../icons.jsx';
import { api, errMsg, notifyChanged } from '../lib/api.js';
import { fmtDate, monthsLabel } from '../lib/format.js';
import { useUi } from '../ui.jsx';

export default function ActivateForm({ close }) {
  const { toast } = useUi();
  const [bal, setBal] = useState(null);
  const [mac, setMac] = useState('');
  const [months, setMonths] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { api('/partner/stock', { query: { page: 1, pageSize: 1 } }).then((r) => { const b = (r.balances || []).filter((x) => x.quantity > 0); setBal(b); if (b[0]) setMonths(String(b[0].months)); }).catch(() => setBal([])); }, []);
  const submit = async (e) => {
    e.preventDefault(); setErr('');
    if (!months) return setErr('Seu estoque está vazio.');
    setBusy(true);
    try {
      const r = await api('/partner/stock/apply', { method: 'POST', body: { mac: mac.trim(), months: Number(months) } });
      toast(`${r.action === 'renew' ? 'Licença renovada' : 'Licença ativada'} até ${fmtDate(r.expiresAt)}.`);
      close(); notifyChanged();
    } catch (ex) { setErr(errMsg(ex)); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={submit}>
      <label><span>MAC da TV</span><span className="control"><Icon name="tv" /><input value={mac} onChange={(e) => setMac(e.target.value)} placeholder="AA:BB:CC:DD:EE:FF" autoComplete="off" required /></span></label>
      <label><span>Duração (do seu estoque)</span><span className="control">
        <select value={months} onChange={(e) => setMonths(e.target.value)} required>
          {bal?.length ? bal.map((b) => <option key={b.months} value={b.months}>{monthsLabel(b.months)} · {b.quantity} disponível(is)</option>) : <option value="">Estoque vazio</option>}
        </select></span></label>
      {err && <p className="error" role="alert">{err}</p>}
      <div className="drawer-foot" style={{ justifyContent: "flex-end" }}><button className="btn ghost" type="button" onClick={close}>Cancelar</button><button className="btn primary" type="submit" disabled={busy}>Ativar</button></div>
    </form>
  );
}
