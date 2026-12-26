import { useCallback, useEffect, useRef, useState } from 'react';
import { rp } from '../api.js';
import { date, dateTime, money } from '../format.js';
import { Icon } from '../icons.jsx';
import { Callout, Card, CopyButton, Empty, Field, ListItem, LoadError, Page, Pager, Stat, Table, useLoad, useUi } from '../ui.jsx';

const KIND = { topup: 'Compra de créditos', panel_renewal: 'Renovação de painel', transfer_in: 'Créditos recebidos', transfer_out: 'Créditos repassados', adjust: 'Ajuste' };

const ORDER = { pending: 'Aguardando pagamento', claimed: 'Aguardando confirmação', waiting: 'Pago, aguardando liberação', rejected: 'Recusado' };
const amountText = (o) => (o.kind === 'monthly' ? `Mensalidade · ${o.credits} mês(es)` : o.kind === 'renewal' ? `${o.credits} mês(es)` : `${o.credits} crédito(s)`);

/** Ao gerar o pagamento, a página rola até o código (no celular ele fica abaixo das opções de compra). */
function PixCharge(props) {
  const ref = useRef(null);
  useEffect(() => {
    const timer = setTimeout(() => ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120);
    return () => clearTimeout(timer);
  }, []);
  return <div ref={ref} className="pix-anchor"><PixBody {...props} /></div>;
}

/** Mostra o Pix e confere sozinho se já foi pago (ou confirmado por quem vende). */
function PixBody({ charge, onChange }) {
  const { run } = useUi();
  const [status, setStatus] = useState(charge.status);
  const [note, setNote] = useState(charge.note);
  const manual = charge.method === 'pix_key';
  const link = charge.method === 'infinitepay';
  const open = status === 'pending' || status === 'claimed' || status === 'waiting';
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
  if (status === 'paid') return <div className="pix-box"><b>Pagamento confirmado. {charge.kind === 'credits' || !charge.kind ? 'Os créditos estão no seu saldo.' : 'Seu painel foi renovado.'}</b></div>;
  if (status === 'waiting') return <div className="pix-box"><b>Pagamento recebido.</b><span>A liberação sai assim que quem vendeu tiver créditos; avise essa pessoa.</span></div>;
  if (!open) return <div className="pix-box"><b>{status === 'rejected' ? `Pedido recusado${note ? `: ${note}` : ''}.` : 'Este Pix não foi concluído. Gere um novo.'}</b></div>;
  const image = charge.qrCodeBase64 && (charge.qrCodeBase64.startsWith('data:') ? charge.qrCodeBase64 : `data:image/png;base64,${charge.qrCodeBase64}`);
  if (link) return (
    <div className="pix-box">
      <b>Pague {money(charge.amountCents)} pela InfinitePay</b>
      {/^https:\/\//.test(charge.payUrl || '') && <a className="btn primary" href={charge.payUrl}>Pagar com Pix ou cartão</a>}
      <small className="muted">A liberação sai quando a InfinitePay confirmar. Esta tela atualiza sozinha.</small>
    </div>
  );
  return (
    <div className="pix-box">
      <b>Pague {money(charge.amountCents)} por Pix</b>
      {charge.payeeName && <span>Recebedor: {charge.payeeName}</span>}
      {image && <img src={image} alt="QR Code do Pix" />}
      <div className="pix-code">{charge.qrCode}</div>
      <CopyButton text={charge.qrCode} label="Copiar Pix copia e cola" className="primary" />
      {manual ? (
        status === 'pending'
          ? <><button type="button" className="btn primary" onClick={claim}>Já paguei</button><small className="muted">Depois de pagar, avise aqui. A liberação sai quando o pagamento for conferido.</small></>
          : <small className="muted">Aviso enviado. A liberação sai assim que o pagamento for conferido.</small>
      ) : <small className="muted">Aguardando pagamento{charge.expiresAt ? ` · válido até ${dateTime(charge.expiresAt)}` : ''}. Esta tela confirma sozinha.</small>}
    </div>
  );
}

const percent = (value) => `${(value / 100).toLocaleString('pt-BR')}%`;
const parse = (text) => { const n = Number(String(text).trim().replace(/\./g, (m, i, all) => (all.includes(',') ? '' : m)).replace(',', '.')); return Number.isFinite(n) && String(text).trim() ? Math.round(n * 100) : null; };
const shown = (value) => (value / 100).toFixed(2).replace('.', ',').replace(/,00$/, '');

/** O mesmo lucro nas compras por quantidade. */
function SellTiers({ rows, sell }) {
  if (!rows.length) return null;
  return (
    <div className="sell-tiers">
      <div><span>Quem compra</span><span>Você paga</span><span>Vende por</span><span>Lucro</span></div>
      {rows.map((t) => <div key={t.min}><span>{t.min} ou mais</span><span>{money(t.costCents)}</span><b>{money(sell(t))}</b><b className="is-ok">{money(Math.max(0, sell(t) - t.costCents))}</b></div>)}
      <small className="muted">Valor de cada crédito. "Você paga" vale quando você também compra essa quantidade.</small>
    </div>
  );
}

/** Por quanto o crédito sai para as revendas logo abaixo e, se a administração liberou, o lucro desta conta. */
function SellingCard({ selling, onSaved }) {
  const { run } = useUi();
  const start = selling.markup || (selling.rule.mode === 'off' ? { mode: 'fixed', value: 0 } : selling.rule);
  const [mode, setMode] = useState(start.mode);
  const [text, setText] = useState(shown(start.value));
  const [busy, setBusy] = useState(false);
  const { costCents: cost, sellCents: sell, capCents: cap, canEdit } = selling;
  const value = parse(text);
  const withProfit = (cents) => (mode === 'fixed' ? cents + value : Math.round((cents * (10000 + value)) / 10000));
  const raw = value == null || value < 0 ? null : withProfit(cost);
  const over = raw != null && cap != null && raw > cap;
  const save = async (markup) => {
    setBusy(true);
    const result = await run(() => rp('/credits/selling', { method: 'PUT', body: { markup } }), markup ? 'Seu lucro foi salvo.' : 'Voltou ao padrão da rede.');
    setBusy(false);
    if (!result) return;
    if (!markup) { const r = result.rule.mode === 'off' ? { mode: 'fixed', value: 0 } : result.rule; setMode(r.mode); setText(shown(r.value)); }
    onSaved();
  };
  return (
    <Card icon="layers" title="Preço para as suas revendas">
      <form className="buy-form" onSubmit={(e) => { e.preventDefault(); save({ mode, value }); }}>
        <div className="sell-line">
          <span>Você paga<b>{money(cost)}</b></span><span>Você vende por<b>{money(sell)}</b></span><span>Seu lucro<b className="is-ok">{money(Math.max(0, sell - cost))}</b></span>
        </div>
        <small className="muted">Valor de 1 crédito para as revendas logo abaixo de você.</small>
        {canEdit ? <>
          <Field label="Como você quer ganhar">
            <select value={mode} onChange={(e) => setMode(e.target.value)}><option value="fixed">Valor fixo por crédito (R$)</option><option value="percent">Porcentagem por crédito (%)</option></select>
          </Field>
          <Field label={mode === 'fixed' ? 'Seu lucro por crédito (R$)' : 'Seu lucro por crédito (%)'}>
            <input inputMode="decimal" required value={text} onChange={(e) => setText(e.target.value)} placeholder={mode === 'fixed' ? 'Ex.: 2,00' : 'Ex.: 10'} />
          </Field>
          <div className="buy-total"><span className="muted">Suas revendas vão pagar</span><b>{raw == null ? '—' : money(raw)}</b></div>
          {/* Compras maiores têm preço menor: o lucro é somado em cada faixa. */}
          {raw != null && !over && <SellTiers rows={selling.tiers} sell={(t) => Math.min(withProfit(t.costCents), cap ?? Infinity)} />}
          {over && <p className="error" role="alert">O preço máximo na sua rede é {money(cap)}. {cap > cost ? `O seu lucro pode ir até ${mode === 'fixed' ? money(cap - cost) : percent(Math.floor(((cap - cost) * 10000) / cost))} por crédito.` : 'Você já compra pelo preço máximo.'}</p>}
          <div className="btn-row">
            <button className="btn primary" disabled={busy || raw == null || over}>Salvar</button>
            {selling.markup && <button type="button" className="btn ghost" disabled={busy} onClick={() => save(null)}>Usar o padrão da rede</button>}
          </div>
          {cap != null && !over && <small className="muted">Preço máximo na rede: {money(cap)}. Pedidos já gerados mantêm o valor.</small>}
        </> : <><SellTiers rows={selling.tiers} sell={(t) => t.sellCents} /><small className="muted">O preço é definido por quem administra a rede.</small></>}
      </form>
    </Card>
  );
}

export default function Credits({ me, reload }) {
  const { run } = useUi();
  const [page, setPage] = useState(1);
  const load = useLoad(() => rp('/credits', { query: { page, pageSize: 20 } }), [page]);
  const [quantity, setQuantity] = useState(1);
  const [months, setMonths] = useState(1);
  const [charge, setCharge] = useState(null);
  const [busy, setBusy] = useState(false);
  const info = load.data;
  const paid = useCallback(() => { load.reload(); reload(); }, [load.reload, reload]);
  // A quantidade já começa na compra mínima definida pela administração.
  useEffect(() => { if (info?.minCredits > 1) setQuantity((q) => Math.max(Number(q) || 0, info.minCredits)); }, [info?.minCredits]);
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

  const buy = async (e, body) => {
    e.preventDefault(); setBusy(true); setCharge(null);
    const result = await run(() => rp('/credits', { method: 'POST', body }));
    if (result) { setCharge(result); load.reload(); }
    setBusy(false);
  };
  if (me.houseAccount) return (
    <Page title="Minha conta" sub="Esta é uma conta própria da DeltaTV.">
      <Callout>Sem mensalidade e sem créditos: o seu painel fica sempre ativo, e você cria e renova as revendas abaixo de graça. As revendas abaixo de você pagam pelos meios de pagamento da DeltaTV.</Callout>
    </Page>
  );
  const master = Boolean(me.canBuyCredits);
  const top = Boolean(me.isTop); // Master principal: mensalidade em dinheiro + créditos para a rede
  const payTo = info?.payTo;
  const contact = payTo?.phone || me.supportContact;
  // Faixas por quantidade: vale a maior alcançada (o servidor calcula de novo na hora de cobrar).
  const minCredits = info?.minCredits || 1;
  const allTiers = (master && info?.priceTiers) || []; // o cálculo usa todas, como o servidor; os botões, só as que dá para comprar
  const tiers = allTiers.filter((t) => t.min >= minCredits);
  const blocked = !top && me.role !== 'master';
  const creditPrice = (n) => allTiers.reduce((best, t) => (n >= t.min && t.min > best.min ? t : best), { min: 0, priceCents: info?.priceCents }).priceCents;
  const buyCard = ({ title, label, value, change, min = 1, max, unit, body, options }) => (
    <Card icon="shopping-cart" title={title}>
      <form className="buy-form" onSubmit={(e) => buy(e, body)}>
        {payTo && <p className="muted">Você paga para: <b>{payTo.name}</b></p>}
        <Field label={label}>
          <input type="number" min={min} max={max} step="1" required value={value} onChange={(e) => { change(e.target.value); setCharge(null); }} />
        </Field>
        {min > 1 && <small className="muted">Compra mínima: {min} créditos.</small>}
        {options?.length > 0 && (
          <div className="btn-row">
            {options.map((t) => (
              <button type="button" key={t.min} className={`btn small ${Number(value) === t.min ? 'primary' : ''}`} onClick={() => { change(t.min); setCharge(null); }}>
                {t.min} créditos · {money(t.min * t.priceCents)} ({money(t.priceCents)} cada)
              </button>
            ))}
          </div>
        )}
        {options?.length > 0 && <small className="muted">Cada crédito sai por {money(unit)} nesta quantidade.</small>}
        <div className="buy-total"><span className="muted">Total</span><b>{info ? money(unit * (Number(value) || 0)) : '—'}</b></div>
        <button className="btn primary" disabled={busy || !info?.canBuy}><Icon name="qr-code" />Pagar</button>
        {info && !info.canBuy && <Callout>{payTo?.name} ainda não recebe por aqui. Combine o pagamento direto{contact ? `: ${contact}` : '.'}</Callout>}
      </form>
    </Card>
  );
  const due = me.daysLeft > 0 ? `faltam ${me.daysLeft} dia(s)` : 'vencido';
  return (
    <Page title={top ? (master ? 'Mensalidade e créditos' : 'Mensalidade') : master ? 'Créditos e meu painel' : 'Renovar painel'} sub={top
      ? `A mensalidade mantém o seu painel ativo.${master ? ' Os créditos são para a sua rede: 1 crédito = 1 mês de 1 revenda.' : ''}`
      : master
        ? '1 crédito = 1 mês do painel de 1 revenda abaixo de você. Você compra os créditos de quem está logo acima e usa para criar e renovar a sua rede. O seu próprio painel é pago a quem está acima.'
        : `Pague a mensalidade do seu painel a quem está acima de você. Clientes e aparelhos não têm custo extra.${blocked ? '' : ' Depois do teste você também pode montar a sua rede.'}`}>
      <LoadError load={load} />
      <div className="stats stats--compact">
        <Stat label="Painel vence em" value={date(me.endsAt)} hint={due} />
        <Stat label="Mensalidade do painel" value={info ? money(info.monthlyFeeCents) : null}
          hint={info?.appRenew?.addonCents ? `${money(info.appRenew.baseFeeCents)} do painel + ${money(info.appRenew.addonCents)} da renovação pelo app (${info.appRenew.accounts} × ${money(info.appRenew.feeCents)})` : payTo ? `você paga para ${payTo.name}` : ''} />
        {master && <Stat label="Saldo de créditos" value={info?.balance ?? me.credits} hint="disponíveis" />}
        {master && <Stat label="Valor de 1 crédito" value={info ? money(info.priceCents) : null} hint={payTo ? `você paga para ${payTo.name}` : ''} />}
      </div>
      {me.state === 'disabled' && <Callout tone="danger" icon="circle-alert">O seu painel está vencido e as outras abas ficam fechadas. Para abrir de novo, use <b>"{top ? 'Pagar mensalidade' : 'Pagar meu painel'}"</b>.{master && ' Comprar créditos não renova o seu painel.'}</Callout>}
      {master && !top && <Callout>Os créditos servem só para criar e renovar as revendas abaixo de você. O seu painel você paga a {payTo?.name || 'quem está acima'} em "Pagar meu painel".</Callout>}
      <div className="buy-grid">
        {top && buyCard({ title: 'Pagar mensalidade', label: 'Meses', value: months, change: setMonths, max: 36, unit: info?.monthlyFeeCents,
          body: { credits: Number(months), kind: 'monthly' } })}
        {!top && buyCard({ title: 'Pagar meu painel', label: 'Meses', value: months, change: setMonths, max: 36, unit: info?.monthlyFeeCents,
          body: { credits: Number(months), kind: 'renewal' } })}
        {master && buyCard({ title: 'Comprar créditos', label: 'Quantidade', value: quantity, change: setQuantity,
          min: minCredits, max: info?.maxRecharge || 36, unit: creditPrice(Number(quantity) || 0), options: tiers, body: { credits: Number(quantity), kind: 'credits' } })}
        <Card icon="qr-code" title="Pagamento">
          {charge ? <PixCharge key={charge.id} charge={charge} onChange={paid} />
            : <Empty icon="qr-code" title="Escolha a quantidade e toque em Pagar" text="O código aparece aqui e a liberação entra assim que o pagamento é confirmado." />}
        </Card>
      </div>
      {/* Só aparece quando há lucro por degrau na rede ou quando esta conta pode definir o dela. */}
      {info?.selling && (info.selling.canEdit || info.selling.sellCents !== info.selling.costCents) && <SellingCard selling={info.selling} onSaved={paid} />}
      {info?.orders?.length > 0 && (
        <Card title="Pedidos recentes">
          <div className="card-body">
            <div className="list">
              {info.orders.map((o) => (
                <ListItem key={o.id} left={<><b>{amountText(o)} · {money(o.amountCents)}</b><br /><small className="muted">{dateTime(o.createdAt)}{o.note ? ` · ${o.note}` : ''}</small></>}
                  right={<><span className={`badge ${o.status === 'paid' ? 'active' : o.status === 'rejected' ? 'blocked' : 'pending'}`}>{o.status === 'paid' ? 'Pago' : ORDER[o.status] || o.status}</span>
                    {(o.status === 'pending' || o.status === 'claimed') && <button type="button" className="btn small" onClick={() => openOrder(o.id)}>Ver pagamento</button>}</>} />
              ))}
            </div>
          </div>
        </Card>
      )}
      {master && <>
        <h2 className="card-title">Movimentações de crédito</h2>
        <Table load={load} rows={info?.ledger?.data} emptyIcon="wallet" emptyTitle="Sem movimentações" columns={[
          ['Quando', (r) => dateTime(r.at)],
          ['Movimento', (r) => <div className="cell-stack">{KIND[r.kind] || r.kind}{r.note && <small>{r.note}</small>}</div>],
          ['Créditos', (r) => <b style={r.delta > 0 ? { color: 'var(--ok)' } : undefined}>{r.delta > 0 ? `+${r.delta}` : r.delta}</b>],
          ['Saldo', (r) => r.balanceAfter],
        ]} />
        <Pager meta={info?.ledger?.meta} onPage={setPage} />
      </>}
    </Page>
  );
}
