import { api, notifyChanged } from '../lib/api.js';
import { useUi } from '../ui.jsx';

/** Revenda Master renova o próprio painel com os créditos do saldo (1 crédito = 1 mês). */
export default function RenovarPainel({ balance }) {
  const { dialog, act } = useUi();
  const renew = async () => {
    const r = await dialog({ title: 'Renovar meu painel', body: 'Gasta 1 crédito por mês do seu saldo.', confirmLabel: 'Renovar',
      fields: [{ name: 'months', label: 'Meses', type: 'number', value: 1, min: 1, max: 36, step: 1, required: true }] });
    if (!r) return;
    const months = Math.max(1, Math.min(36, Math.floor(Number(r.months) || 1)));
    if (await act(() => api('/partner/renew', { method: 'POST', body: { months, idempotencyKey: crypto.randomUUID() } }), 'Painel renovado.')) notifyChanged();
  };
  return (
    <div className="card">
      <div className="card-head"><h2 className="card-title">Meu painel</h2></div>
      <div style={{ display: 'grid', gap: 12, justifyItems: 'start', padding: '0 20px 20px' }}>
      <p className="muted">Use 1 crédito para cada mês. Saldo atual: {balance ?? '—'}.</p>
      <button className="btn primary" type="button" onClick={renew} disabled={!balance}>Renovar meu painel</button>
      </div>
    </div>
  );
}
