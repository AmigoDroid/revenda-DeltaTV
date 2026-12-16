import { useEffect, useRef, useState } from 'react';
import { Icon } from '../icons.jsx';
import { api, errMsg, isPanel, notifyChanged } from '../lib/api.js';
import { fmtDateTime, fmtMoney } from '../lib/format.js';
import { CopyButton, Empty, LoadError, PageHead, Pager, Stat, useLoad, useUi } from './../ui.jsx';
import { TableCard } from './Outras.jsx';
import RenovarPainel from './RenovarPainel.jsx';

const KIND = { transfer_in: 'Créditos recebidos', transfer_out: 'Créditos repassados', topup: 'Recarga por Pix', purchase: 'Uso de crédito', panel_renewal: 'Renovação de painel de revenda', adjust: 'Ajuste', network_buy: 'Compra na rede', network_sale: 'Venda na rede' };

/** Cartão do Pix: mostra o código e fica perguntando ao backend se já foi pago. */
function PixBox({ order }) {
  const { toast } = useUi();
  const [status, setStatus] = useState(order.status || 'pending');
  const done = useRef(false);
  useEffect(() => {
    if (status === 'paid') return undefined;
    const t = setInterval(async () => {
      try {
        const r = await api(`/partner/pix/charges/${order.id}`);
        if (r.status === 'paid' && !done.current) { done.current = true; setStatus('paid'); toast('Pagamento confirmado. Créditos adicionados ao seu saldo.'); notifyChanged(); }
        else if (['expired', 'cancelled', 'failed'].includes(r.status)) setStatus(r.status);
      } catch { /* tenta de novo no próximo ciclo */ }
    }, 4000);
    return () => clearInterval(t);
  }, [order.id, status, toast]);
  if (status === 'paid') return <div className="pix-box"><b><Icon name="circle-check" /> Pagamento confirmado</b><span className="muted">Os créditos já estão no seu saldo.</span></div>;
  if (status !== 'pending') return <div className="pix-box"><b>Este Pix {status === 'expired' ? 'expirou' : 'não foi concluído'}</b><span className="muted">Gere um novo código para continuar.</span></div>;
  const img = order.qrCodeBase64 ? (String(order.qrCodeBase64).startsWith('data:') ? order.qrCodeBase64 : `data:image/png;base64,${order.qrCodeBase64}`) : null;
  return (
    <div className="pix-box">
      <b>Pague {fmtMoney(order.amountCents)} por Pix</b>
      {img && <img src={img} alt="QR Code do Pix" />}
      <div className="pix-code" aria-label="Pix copia e cola">{order.qrCode}</div>
      <CopyButton text={order.qrCode} label="Copiar código Pix" done="Código Pix copiado." small={false} className="primary" />
      <span className="muted small">Aguardando pagamento{order.expiresAt ? ` · válido até ${fmtDateTime(order.expiresAt)}` : ''}. Esta tela confirma sozinha.</span>
    </div>
  );
}

/** Créditos: recarga por Pix. 1 crédito = 1 revenda por 1 mês (criar ou renovar). Licenças por MAC ficam fora por enquanto. */
export default function Comprar() {
  const { act } = useUi();
  const [page, setPage] = useState(1);
  const d = useLoad(async () => {
    const [ov, ledger] = await Promise.all([api('/partner/credits'), api('/partner/credits/ledger', { query: { page, pageSize: 20 } })]);
    return { ov, ledger };
  }, [page]);
  const [credits, setCredits] = useState(10);
  const [order, setOrder] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const ov = d.data?.ov, led = d.data?.ledger?.data || [];
  const qty = Math.max(1, Math.min(Number(credits) || 1, ov?.maxRecharge || 10000));
  const total = ov?.rateCents ? ov.rateCents * qty : null;
  const submit = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true);
    const r = await act(() => api('/partner/pix/credits', { method: 'POST', body: { credits: qty } }));
    setBusy(false);
    if (r && r !== true) setOrder(r); else if (!r) setErr('Não foi possível gerar o Pix. Tente novamente.');
  };
  return (
    <section className="page">
      <PageHead title="Créditos" />
      <p className="page-sub" style={{ marginTop: -8 }}>Crédito serve para criar ou renovar revendas: 1 crédito = 1 revenda por 1 mês. Clientes e aparelhos não gastam crédito.</p>
      <LoadError error={d.error} onRetry={d.reload} />
      <div className="stats stats--compact">
        <Stat label="Saldo de créditos" value={ov ? ov.balance : '—'} hint="disponíveis" />
        {ov?.rateCents ? <Stat label="Valor de 1 crédito" value={fmtMoney(ov.rateCents)} hint="por Pix" /> : null}
      </div>
      {ov?.purchaseViaMaster && <div className="callout"><Icon name="info" /><span>Sua conta pertence a uma rede. Peça créditos ao seu Master.</span></div>}
      {isPanel() && <RenovarPainel balance={ov?.balance} />}
      <div className="buy-grid">
        <form className="card" onSubmit={submit}>
          <div className="card-head"><h2 className="card-title"><Icon name="shopping-cart" />Comprar créditos</h2></div>
          <div className="buy-form">
            <label><span>Quantidade de créditos</span><span className="control"><input type="number" min="1" max={ov?.maxRecharge || 10000} value={credits} onChange={(e) => { setCredits(e.target.value); setOrder(null); }} required /></span></label>
            <div className="buy-total"><span className="muted">Total</span><b>{total != null ? fmtMoney(total) : '—'}</b></div>
            {err && <p className="error" role="alert">{err}</p>}
            <button className="btn primary" type="submit" disabled={busy || !ov?.canRecharge}><Icon name="qr-code" />Gerar Pix</button>
            {ov && !ov.canRecharge && !ov.purchaseViaMaster && <p className="muted small">A recarga por Pix não está disponível agora. Fale com a plataforma.</p>}
          </div>
        </form>
        <div className="card">
          <div className="card-head"><h2 className="card-title"><Icon name="qr-code" />Pagamento</h2></div>
          {order ? <PixBox key={order.id} order={order} /> : <div className="empty"><span className="empty-icon"><Icon name="qr-code" className="icon--xl" /></span><b>Escolha a quantidade e gere o Pix</b><p>O código aparece aqui e os créditos entram no saldo assim que o pagamento é confirmado.</p></div>}
        </div>
      </div>
      <div className="card">
        <div className="card-head"><h2 className="card-title">Movimentações de crédito</h2></div>
        <TableCard loading={d.loading && !d.data} cols={4} head={<><th>Quando</th><th>Movimento</th><th>Créditos</th><th>Saldo</th></>}
          empty={d.data && !led.length && <Empty icon="wallet" title="Sem movimentações" />}>
          {led.map((r) => (
            <tr key={r.id}><td>{fmtDateTime(r.at)}</td><td>{KIND[r.kind] || r.kind}{r.note ? <small className="muted"> · {r.note}</small> : null}</td>
              <td style={r.delta > 0 ? { color: 'var(--ok)', fontWeight: 700 } : undefined}>{r.delta > 0 ? `+${r.delta}` : r.delta}</td><td>{r.balanceAfter}</td></tr>
          ))}
        </TableCard>
        <Pager meta={d.data?.ledger?.meta} onPage={setPage} />
      </div>
    </section>
  );
}
