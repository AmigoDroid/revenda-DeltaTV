import { useCallback, useEffect, useState } from 'react';
import { rp } from '../api.js';
import { dateTime, money } from '../format.js';
import { CopyButton, Field, Page, Pager, Table, useLoad, useUi } from '../ui.jsx';

const KIND = { topup: 'Compra de créditos', panel_renewal: 'Renovação de painel', transfer_in: 'Créditos recebidos', transfer_out: 'Créditos repassados', adjust: 'Ajuste' };

const ORDER = { pending: 'Aguardando pagamento', claimed: 'Aguardando confirmação', rejected: 'Recusado' };

/** Mostra o Pix e confere sozinho se já foi pago (ou confirmado por quem vende). */
function PixCharge({ charge, onChange }) {
  const { run } = useUi();
  const [status, setStatus] = useState(charge.status);
  const [note, setNote] = useState(charge.note);
  const manual = charge.method === 'pix_key';
  const link = charge.method === 'infinitepay';
  const open = status === 'pending' || status === 'claimed';
  useEffect(() => {
    if (!open) return undefined;
    const timer = setInterval(async () => {
      try {
        const current = await rp(`/credits/charges/${charge.id}`);
        setNote(current.note);
        if (current.status !== status) { setStatus(current.status); onChange(); }
      } catch { /* tenta de novo no próximo ciclo */ }
    }, manual ? 15000 : 4000);
    return () => clearInterval(timer);
  }, [charge.id, status, open, manual, onChange]);
  const claim = async () => {
    const current = await run(() => rp(`/credits/charges/${charge.id}/claim`, { method: 'POST', body: {} }));
    if (current) { setStatus(current.status); onChange(); }
  };
  if (status === 'paid') return <p className="alert info">Pagamento confirmado. Os créditos estão no seu saldo.</p>;
  if (!open) return <p className="alert warn">{status === 'rejected' ? `Pedido recusado${note ? `: ${note}` : ''}.` : 'Este Pix não foi concluído. Gere um novo.'}</p>;
  const image = charge.qrCodeBase64 && (charge.qrCodeBase64.startsWith('data:') ? charge.qrCodeBase64 : `data:image/png;base64,${charge.qrCodeBase64}`);
  if (link) return (
    <div className="pix">
      <b>Pague {money(charge.amountCents)} pela InfinitePay</b>
      {/^https:\/\//.test(charge.payUrl || '') && <a className="btn primary" href={charge.payUrl}>Pagar com Pix ou cartão</a>}
      <small className="muted">Os créditos entram quando a InfinitePay confirmar. Esta tela atualiza sozinha.</small>
    </div>
  );
  return (
    <div className="pix">
      <b>Pague {money(charge.amountCents)} por Pix</b>
      {charge.payeeName && <span>Recebedor: {charge.payeeName}</span>}
      {image && <img src={image} alt="QR Code do Pix" />}
      <p className="link-box mono">{charge.qrCode}</p>
      <CopyButton text={charge.qrCode} label="Copiar Pix copia e cola" />
      {manual ? (
        status === 'pending'
          ? <><button type="button" className="btn primary" onClick={claim}>Já paguei</button><small className="muted">Depois de pagar, avise aqui. Os créditos entram quando o pagamento for conferido.</small></>
          : <small className="muted">Aviso enviado. Os créditos entram assim que o pagamento for conferido.</small>
      ) : <small className="muted">Aguardando pagamento{charge.expiresAt ? ` · válido até ${dateTime(charge.expiresAt)}` : ''}. Esta tela confirma sozinha.</small>}
    </div>
  );
}

export default function Credits({ me, reload }) {
  const { form, run } = useUi();
  const [page, setPage] = useState(1);
  const load = useLoad(() => rp('/credits', { query: { page, pageSize: 20 } }), [page]);
  const [quantity, setQuantity] = useState(1);
  const [charge, setCharge] = useState(null);
  const [busy, setBusy] = useState(false);
  const info = load.data;
  const paid = useCallback(() => { load.reload(); reload(); }, [load.reload, reload]);
  // Voltou da InfinitePay: confere o pagamento com os dados da URL e limpa a barra de endereço.
  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const id = query.get('pedido');
    if (!id) return;
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.hash}`);
    const transactionNsu = query.get('transaction_nsu');
    const slug = query.get('slug') || query.get('invoice_slug');
    run(() => (transactionNsu && slug
      ? rp(`/credits/charges/${encodeURIComponent(id)}/verify`, { method: 'POST', body: { transactionNsu, slug } })
      : rp(`/credits/charges/${encodeURIComponent(id)}`))).then((result) => { if (result) { setCharge(result); paid(); } });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const openOrder = async (id) => {
    const result = await run(() => rp(`/credits/charges/${id}`));
    if (result) setCharge(result);
  };

  const buy = async (e) => {
    e.preventDefault(); setBusy(true);
    const result = await run(() => rp('/credits', { method: 'POST', body: { credits: Number(quantity) } }));
    if (result) { setCharge(result); load.reload(); }
    setBusy(false);
  };
  const renew = async () => {
    const idempotencyKey = crypto.randomUUID();
    if (await form({ title: 'Renovar meu painel', submit: 'Renovar', text: `1 crédito por mês. Saldo: ${me.credits}.`,
      fields: [{ name: 'months', label: 'Meses', type: 'number', min: 1, max: 36, step: 1, value: 1, required: true }],
      onSubmit: (v) => rp('/renew', { method: 'POST', body: { months: Number(v.months), idempotencyKey } }) })) paid();
  };

  return (
    <Page title="Créditos">
      <p className="muted">1 crédito = 1 mês de 1 painel. Serve para criar ou renovar revendas e o seu próprio painel. Clientes e aparelhos não gastam crédito.</p>
      {load.error && <p className="error" role="alert">{load.error}</p>}
      <div className="grid">
        <div className="card">
          <h2>Saldo: {info?.balance ?? me.credits} crédito(s)</h2>
          <p className="muted">Use o saldo para renovar o seu painel.</p>
          <button type="button" className="btn primary" onClick={renew} disabled={!me.credits}>Renovar meu painel</button>
        </div>
        <form className="card" onSubmit={buy}>
          <h2>Comprar créditos</h2>
          <Field label="Quantidade"><input type="number" min="1" max="1000" step="1" required value={quantity} onChange={(e) => { setQuantity(e.target.value); setCharge(null); }} /></Field>
          <p>Total: <b>{info ? money(info.priceCents * (Number(quantity) || 0)) : '—'}</b></p>
          <button className="btn primary" disabled={busy || !info?.canBuy}>Comprar</button>
          {info && !info.canBuy && <p className="muted">A compra de créditos não está disponível na sua rede.{me.supportContact ? ` Fale com o suporte: ${me.supportContact}` : ' Fale com o suporte.'}</p>}
        </form>
      </div>
      {charge && <div className="card"><PixCharge key={charge.id} charge={charge} onChange={paid} /></div>}
      {info?.orders?.length > 0 && (
        <div className="card">
          <h2>Pedidos recentes</h2>
          {info.orders.map((o) => (
            <p key={o.id}>
              {dateTime(o.createdAt)} · {o.credits} crédito(s) · {money(o.amountCents)} · <b>{ORDER[o.status] || o.status}</b>
              {o.note && <span className="muted"> ({o.note})</span>}{' '}
              {o.status !== 'rejected' && <button type="button" className="btn" onClick={() => openOrder(o.id)}>Ver pagamento</button>}
            </p>
          ))}
        </div>
      )}
      <h2>Movimentações</h2>
      <Table load={load} rows={info?.ledger?.data} empty="Sem movimentações." columns={[
        ['Quando', (r) => dateTime(r.at)],
        ['Movimento', (r) => <>{KIND[r.kind] || r.kind}{r.note && <div className="muted">{r.note}</div>}</>],
        ['Créditos', (r) => <b>{r.delta > 0 ? `+${r.delta}` : r.delta}</b>],
        ['Saldo', (r) => r.balanceAfter],
      ]} />
      <Pager meta={info?.ledger?.meta} onPage={setPage} />
    </Page>
  );
}
