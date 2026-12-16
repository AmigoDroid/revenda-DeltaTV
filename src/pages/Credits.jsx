import { useEffect, useState } from 'react';
import { rp } from '../api.js';
import { dateTime, money } from '../format.js';
import { CopyButton, Field, Page, Pager, Table, useLoad, useUi } from '../ui.jsx';

const KIND = { topup: 'Recarga por Pix', panel_renewal: 'Renovação de painel', transfer_in: 'Créditos recebidos', transfer_out: 'Créditos repassados', adjust: 'Ajuste' };

/** Mostra o Pix e confere sozinho se já foi pago. */
function PixCharge({ charge, onPaid }) {
  const [status, setStatus] = useState(charge.status);
  useEffect(() => {
    if (status !== 'pending') return undefined;
    const timer = setInterval(async () => {
      try {
        const current = await rp(`/credits/charges/${charge.id}`);
        if (current.status !== 'pending') { setStatus(current.status); if (current.status === 'paid') onPaid(); }
      } catch { /* tenta de novo no próximo ciclo */ }
    }, 4000);
    return () => clearInterval(timer);
  }, [charge.id, status, onPaid]);
  if (status === 'paid') return <p className="alert info">Pagamento confirmado. Os créditos estão no seu saldo.</p>;
  if (status !== 'pending') return <p className="alert warn">Este Pix não foi concluído. Gere um novo.</p>;
  const image = charge.qrCodeBase64 && (charge.qrCodeBase64.startsWith('data:') ? charge.qrCodeBase64 : `data:image/png;base64,${charge.qrCodeBase64}`);
  return (
    <div className="pix">
      <b>Pague {money(charge.amountCents)} por Pix</b>
      {image && <img src={image} alt="QR Code do Pix" />}
      <p className="link-box mono">{charge.qrCode}</p>
      <CopyButton text={charge.qrCode} label="Copiar código Pix" />
      <small className="muted">Aguardando pagamento{charge.expiresAt ? ` · válido até ${dateTime(charge.expiresAt)}` : ''}. Esta tela confirma sozinha.</small>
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
  const paid = () => { load.reload(); reload(); };

  const buy = async (e) => {
    e.preventDefault(); setBusy(true);
    const result = await run(() => rp('/credits', { method: 'POST', body: { credits: Number(quantity) } }));
    if (result) setCharge(result);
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
          <button className="btn primary" disabled={busy || !info?.canBuy}>Gerar Pix</button>
          {info && !info.canBuy && <p className="muted">A compra por Pix não está disponível agora.{me.supportContact ? ` Fale com o suporte: ${me.supportContact}` : ' Fale com o suporte.'}</p>}
        </form>
      </div>
      {charge && <div className="card"><PixCharge key={charge.id} charge={charge} onPaid={paid} /></div>}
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
