import { useEffect, useRef, useState } from 'react';
import { Icon } from '../icons.jsx';
import { api, errMsg, notifyChanged } from '../lib/api.js';
import { fmtDateTime, fmtMoney, monthsLabel } from '../lib/format.js';
import { CopyButton, Empty, LoadError, PageHead, Pager, Stat, useLoad, useUi } from './../ui.jsx';
import { TableCard } from './Outras.jsx';

const KIND = { grant: 'Entrada', adjust: 'Ajuste', transfer_in: 'Recebida de', transfer_out: 'Enviada para', consume: 'Aplicada em cliente' };
const wantedMonths = () => Number(new URLSearchParams(location.hash.split('?')[1] || '').get('months')) || null;

/** Cartão do Pix: mostra o código e fica perguntando ao backend se já foi pago. */
function PixBox({ order, onPaid }) {
  const { toast } = useUi();
  const [status, setStatus] = useState(order.status || 'pending');
  const done = useRef(false);
  useEffect(() => {
    if (status !== 'pending') return undefined;
    const t = setInterval(async () => {
      try {
        const r = await api(`/partner/pix/charges/${order.id}`);
        if (r.status !== 'pending' && r.status !== 'paid') setStatus(r.status);
        if (r.status === 'paid' && !done.current) { done.current = true; setStatus('paid'); toast('Pagamento confirmado. Licenças adicionadas ao estoque.'); notifyChanged(); onPaid?.(); }
      } catch { /* tenta de novo no próximo ciclo */ }
    }, 4000);
    return () => clearInterval(t);
  }, [order.id, status, toast, onPaid]);
  if (status === 'paid') return <div className="pix-box"><b><Icon name="circle-check" /> Pagamento confirmado</b><span className="muted">As licenças já estão no seu estoque.</span></div>;
  if (status !== 'pending') return <div className="pix-box"><b>Pagamento não concluído</b><span className="muted">{status === 'review' ? 'O pagamento está em análise. Fale com a plataforma.' : 'Este Pix expirou ou falhou. Gere um novo.'}</span></div>;
  return (
    <div className="pix-box">
      <b>Pague {fmtMoney(order.amountCents)} por Pix</b>
      {order.qrCodeBase64 && <img src={`data:image/png;base64,${order.qrCodeBase64}`} alt="QR Code do Pix" />}
      <div className="pix-code" aria-label="Pix copia e cola">{order.qrCode}</div>
      <CopyButton text={order.qrCode} label="Copiar código Pix" done="Código Pix copiado." small={false} className="primary" />
      <span className="muted small">Aguardando pagamento{order.expiresAt ? ` · válido até ${fmtDateTime(order.expiresAt)}` : ''}. Esta tela confirma sozinha.</span>
    </div>
  );
}

/** Revenda vinculada a um Master: compra com créditos, pela tabela do Master. */
function CompraMaster({ network, onDone }) {
  const { dialog, toast } = useUi();
  const offers = network?.offers || [];
  const buy = async (o) => {
    const idempotencyKey = crypto.randomUUID(); // repetir o envio nesta janela não compra duas vezes
    if (await dialog({ title: `Comprar licenças de ${monthsLabel(o.months)}`, body: `${o.priceCredits} crédito(s) cada. Saldo: ${network.creditBalance ?? 0}.`, confirmLabel: 'Comprar',
      fields: [{ name: 'quantity', label: 'Quantidade', type: 'number', min: 1, value: 1, required: true }],
      onSubmit: (v) => api('/partner/network/buy', { method: 'POST', body: { months: o.months, quantity: Number(v.quantity), expectedUnitPriceCredits: o.priceCredits, idempotencyKey } }) })) {
      toast('Licenças adicionadas ao estoque.'); notifyChanged(); onDone();
    }
  };
  return (
    <div className="card">
      <div className="card-head"><h2 className="card-title"><Icon name="shopping-cart" />Comprar do seu Master</h2><span className="muted">Créditos: <b>{network?.creditBalance ?? 0}</b></span></div>
      {offers.length ? <div className="list">{offers.map((o) => <div className="list-item" key={o.months}><div><b>{monthsLabel(o.months)}</b><br /><small className="muted">{o.priceCredits} crédito(s) por licença</small></div><div><button className="btn small primary" type="button" onClick={() => buy(o)}>Comprar</button></div></div>)}</div>
        : <Empty icon="tag" title="Seu Master ainda não definiu preços" />}
    </div>
  );
}

export default function Comprar() {
  const [page, setPage] = useState(1);
  const d = useLoad(async () => {
    const [stock, config] = await Promise.all([api('/partner/stock', { query: { page, pageSize: 20 } }), api('/partner/pix/config').catch((ex) => ({ enabled: false, canBuyStock: true, prices: [], error: errMsg(ex) }))]);
    const network = config.canBuyStock ? null : await api('/partner/network', { query: { pageSize: 1 } });
    return { stock, config, network };
  }, [page]);
  const [months, setMonths] = useState(wantedMonths() || '');
  const [qty, setQty] = useState(1);
  const [order, setOrder] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const config = d.data?.config, plans = config?.prices || [], max = config?.maxQuantity || 1000;
  const bal = d.data?.stock?.balances || [], led = d.data?.stock?.ledger?.data || [];
  useEffect(() => { if (plans.length && !plans.some((p) => p.months === Number(months))) setMonths(plans[0].months); }, [plans, months]);
  const plan = plans.find((p) => p.months === Number(months));
  const total = plan ? plan.priceCents * Math.max(1, Number(qty) || 1) : null;
  const submit = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try { setOrder(await api('/partner/pix/stock', { method: 'POST', body: { months: Number(months), quantity: Math.max(1, Number(qty) || 1) } })); }
    catch (ex) { setErr(errMsg(ex)); }
    finally { setBusy(false); }
  };
  return (
    <section className="page">
      <PageHead title="Comprar licenças" />
      <LoadError error={d.error} onRetry={d.reload} />
      <div className="stats stats--compact">
        {bal.length ? bal.map((b) => <Stat key={b.months} label={monthsLabel(b.months)} value={b.quantity} hint="licença(s) em estoque" />) : <Stat label="Estoque" value={d.data ? 0 : '—'} hint="vazio" />}
      </div>
      {config && !config.canBuyStock ? <CompraMaster network={d.data.network} onDone={d.reload} /> : (
        <div className="buy-grid">
          <form className="card" onSubmit={submit}>
            <div className="card-head"><h2 className="card-title"><Icon name="shopping-cart" />Nova compra</h2></div>
            <div className="buy-form">
              <label><span>Duração</span><span className="control"><select value={months} onChange={(e) => { setMonths(e.target.value); setOrder(null); }} required>
                {plans.length ? plans.map((p) => <option key={p.months} value={p.months}>{monthsLabel(p.months)} · {fmtMoney(p.priceCents)} cada</option>) : <option value="">Nenhum plano disponível</option>}
              </select></span></label>
              <label><span>Quantidade</span><span className="control"><input type="number" min="1" max={max} value={qty} onChange={(e) => { setQty(e.target.value); setOrder(null); }} required /></span></label>
              <div className="buy-total"><span className="muted">Total</span><b>{total != null ? fmtMoney(total) : '—'}</b></div>
              {err && <p className="error" role="alert">{err}</p>}
              <button className="btn primary" type="submit" disabled={busy || !plan || !config?.enabled}><Icon name="qr-code" />Gerar Pix</button>
              {config && !config.enabled && <p className="muted small">{config.error || 'A compra por Pix está desligada no momento.'}</p>}
            </div>
          </form>
          <div className="card">
            <div className="card-head"><h2 className="card-title"><Icon name="qr-code" />Pagamento</h2></div>
            {order ? <PixBox key={order.id} order={order} /> : <div className="empty"><span className="empty-icon"><Icon name="qr-code" className="icon--xl" /></span><b>Escolha o plano e gere o Pix</b><p>O código aparece aqui e a licença entra no estoque assim que o pagamento é confirmado.</p></div>}
          </div>
        </div>
      )}
      <div className="card">
        <div className="card-head"><h2 className="card-title">Movimentações do estoque</h2></div>
        <TableCard loading={d.loading && !d.data} cols={6} head={<><th>Quando</th><th>Movimento</th><th>Duração</th><th>Qtd.</th><th>Saldo</th><th>Detalhe</th></>}
          empty={d.data && !led.length && <Empty icon="layers" title="Sem movimentações" />}>
          {led.map((r) => (
            <tr key={r.id}><td>{fmtDateTime(r.at)}</td><td>{KIND[r.kind] || r.kind}{r.counterparty ? ` ${r.counterparty.name}` : ''}</td><td>{monthsLabel(r.months)}</td>
              <td style={r.delta > 0 ? { color: 'var(--ok)', fontWeight: 700 } : undefined}>{r.delta > 0 ? `+${r.delta}` : r.delta}</td><td>{r.balanceAfter}</td>
              <td>{[r.unitPriceCents != null ? `${fmtMoney(r.unitPriceCents)} cada` : null, r.note].filter(Boolean).join(' · ') || '—'}</td></tr>
          ))}
        </TableCard>
        <Pager meta={d.data?.stock?.ledger?.meta} onPage={setPage} />
      </div>
    </section>
  );
}
