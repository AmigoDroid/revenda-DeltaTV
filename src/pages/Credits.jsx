import { useCallback, useEffect, useRef, useState } from 'react';
import { rp } from '../api.js';
import { date, dateTime, money } from '../format.js';
import { Icon } from '../icons.jsx';
import { Callout, Card, CopyButton, Empty, Field, ListItem, LoadError, Page, Pager, Stat, Table, useLoad, useUi } from '../ui.jsx';

const KIND = { topup: 'Compra de créditos', panel_renewal: 'Renovação de painel', transfer_in: 'Créditos recebidos', transfer_out: 'Créditos repassados', adjust: 'Ajuste' };

const ORDER = { pending: 'Aguardando pagamento', claimed: 'Aguardando confirmação', waiting: 'Pago, aguardando liberação', rejected: 'Recusado' };
const amountText = (o) => (o.kind === 'monthly' ? `Mensalidade · ${o.credits} mês(es)` : o.kind === 'panel_extra' ? `Painel IPTV extra · ${o.credits} mês(es)` : o.kind === 'renewal' ? `${o.credits} mês(es)` : `${o.credits} crédito(s)`);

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
export function PixBody({ charge, onChange }) {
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
  if (status === 'paid') return <div className="pix-box"><b>Pagamento confirmado. {charge.kind === 'credits' || !charge.kind ? 'Os créditos estão no seu saldo.' : charge.kind === 'panel_extra' ? 'O painel extra está liberado.' : 'Seu painel foi renovado.'}</b></div>;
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

/** Quanto a tabela cobra por crédito numa compra de `n`: vale a maior faixa alcançada. */
const unitAt = (base, tiers, n) => tiers.reduce((best, t) => (n >= t.min && t.min > best.min ? t : best), { min: 0, priceCents: base }).priceCents;
const rowsOf = (tiers) => tiers.map((t) => ({ key: crypto.randomUUID(), min: String(t.min), price: (t.priceCents / 100).toFixed(2).replace('.', ',') }));
const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);

/** Faixas da rede (com o lucro somado), só leitura; `onChange` permite montar outra no lugar. */
function TierLine({ min, price, cost, tag, onChange }) {
  return (
    <div className="sell-tier">
      <div className="sell-tier-text"><b>{min} ou mais: {money(price)} cada</b><small className="muted">Você paga {money(cost)} · lucro {money(Math.max(0, price - cost))}{tag ? ` · ${tag}` : ''}</small></div>
      {onChange && <button type="button" className="btn small" onClick={onChange}>Mudar</button>}
    </div>
  );
}

/** Por quanto o crédito sai para as revendas logo abaixo e, se a administração liberou, o lucro e as faixas desta conta. */
function SellingCard({ selling, buyTiers, onSaved }) {
  const { run } = useUi();
  const { costCents: cost, capCents, canEdit } = selling;
  const cap = capCents ?? 1000000;
  const start = selling.markup || (selling.rule.mode === 'off' ? { mode: 'fixed', value: 0 } : selling.rule);
  const [mode, setMode] = useState(start.mode);
  const [text, setText] = useState(shown(start.value));
  const [rows, setRows] = useState(() => rowsOf(selling.ownTiers || []));
  const [busy, setBusy] = useState(false);
  const value = parse(text);
  const touched = mode !== start.mode || value !== start.value; // sem mexer no lucro, continua valendo o padrão da rede
  const valid = value != null && value >= 0;
  const withProfit = (cents) => (mode === 'fixed' ? cents + value : Math.round((cents * (10000 + value)) / 10000));
  const unit = !touched ? selling.sellCents : valid ? withProfit(cost) : null;
  const over = unit != null && unit > cap;
  const costOf = (n) => unitAt(cost, buyTiers, n);

  const own = rows.map((r) => ({ ...r, n: Number(r.min), cents: parse(r.price) }));
  const ordered = own.filter((r) => r.n >= 2).sort((x, y) => x.n - y.n);
  const problem = (r) => {
    if (!r.min.trim() || !r.price.trim()) return null;
    if (!Number.isInteger(r.n) || r.n < 2 || r.n > 1000) return 'Use uma quantidade de 2 a 1000.';
    if (own.some((x) => x.key !== r.key && x.n === r.n)) return 'Já existe uma faixa com essa quantidade.';
    if (r.cents == null) return 'Informe um valor, por exemplo 11,00.';
    if (r.cents < costOf(r.n)) return `Você paga ${money(costOf(r.n))} nessa quantidade. Venda por esse valor ou mais.`;
    if (r.cents > cap) return `O preço máximo na sua rede é ${money(cap)}.`;
    const before = ordered.filter((x) => x.n < r.n && x.cents != null).at(-1)?.cents ?? unit;
    return before != null && r.cents > before ? `Quem compra mais não pode pagar mais caro. Use até ${money(before)}.` : null;
  };
  const ready = own.every((r) => r.min.trim() && r.price.trim() && !problem(r));
  const tiers = ordered.map((r) => ({ min: r.n, priceCents: r.cents }));
  const tiersChanged = !same(tiers, selling.ownTiers || []) || rows.length !== (selling.ownTiers || []).length;
  // Faixas da rede que a revenda não trocou. Enquanto o lucro está sendo digitado, mostra como vão ficar.
  const inherited = [...new Set([...buyTiers.map((t) => t.min), ...selling.tiers.filter((t) => !(selling.ownTiers || []).some((o) => o.min === t.min)).map((t) => t.min)])]
    .filter((min) => !own.some((r) => r.n === min)).sort((x, y) => x - y)
    .map((min) => {
      const now = selling.tiers.find((t) => t.min === min);
      const usual = touched || !now || (selling.ownTiers || []).some((o) => o.min === min) ? (valid ? withProfit(costOf(min)) : costOf(min)) : now.sellCents;
      return { min, cost: costOf(min), price: Math.max(costOf(min), Math.min(usual, cap, ...ordered.filter((r) => r.n < min && r.cents != null).map((r) => r.cents))) };
    });
  const setRow = (key, field) => (e) => setRows(rows.map((r) => (r.key === key ? { ...r, [field]: e.target.value } : r)));
  const addRow = (min = '', price = '') => setRows([...rows, { key: crypto.randomUUID(), min: String(min), price }]);

  const save = async (body, message) => {
    setBusy(true);
    const result = await run(() => rp('/credits/selling', { method: 'PUT', body }), message);
    setBusy(false);
    if (!result) return;
    const next = result.markup || (result.rule.mode === 'off' ? { mode: 'fixed', value: 0 } : result.rule);
    setMode(next.mode); setText(shown(next.value)); setRows(rowsOf(result.ownTiers));
    onSaved();
  };
  const submit = (e) => { e.preventDefault(); save({ ...(touched ? { markup: { mode, value } } : {}), ...(tiersChanged ? { tiers } : {}) }, 'Seus preços foram salvos.'); };
  if (!canEdit) return (
    <Card icon="layers" title="Preço para as suas revendas">
      <div className="buy-form">
        <Summary cost={cost} sell={selling.sellCents} />
        {selling.tiers.map((t) => <TierLine key={t.min} min={t.min} price={t.sellCents} cost={t.costCents} />)}
        <small className="muted">O preço é definido por quem administra a rede.</small>
      </div>
    </Card>
  );
  return (
    <Card icon="layers" title="Preço para as suas revendas">
      <form className="buy-form" onSubmit={submit}>
        <Summary cost={cost} sell={unit ?? selling.sellCents} />
        <Field label="Como você quer ganhar">
          <select value={mode} onChange={(e) => setMode(e.target.value)}><option value="fixed">Valor fixo por crédito (R$)</option><option value="percent">Porcentagem por crédito (%)</option></select>
        </Field>
        <Field label={mode === 'fixed' ? 'Seu lucro por crédito (R$)' : 'Seu lucro por crédito (%)'}>
          <input inputMode="decimal" required value={text} onChange={(e) => setText(e.target.value)} placeholder={mode === 'fixed' ? 'Ex.: 2,00' : 'Ex.: 10'} />
        </Field>
        {over && <p className="error" role="alert">O preço máximo na sua rede é {money(cap)}. {cap > cost ? `O seu lucro pode ir até ${mode === 'fixed' ? money(cap - cost) : percent(Math.floor(((cap - cost) * 10000) / cost))} por crédito.` : 'Você já compra pelo preço máximo.'}</p>}

        <div className="sell-tiers">
          <b>Preço por quantidade</b>
          <small className="muted">Dê desconto para quem compra mais. Exemplo: a partir de 30 créditos, R$ 11,00 cada.</small>
          {inherited.map((t) => <TierLine key={t.min} min={t.min} price={t.price} cost={t.cost} tag="faixa da rede" onChange={() => addRow(t.min, (t.price / 100).toFixed(2).replace('.', ','))} />)}
          {own.map((r) => {
            const wrong = problem(r);
            return (
              <div key={r.key} className="sell-tier is-own">
                <label>A partir de<span className="control"><input type="number" inputMode="numeric" min="2" max="1000" step="1" value={r.min} onChange={setRow(r.key, 'min')} placeholder="30" /></span></label>
                <label>Cada crédito (R$)<span className="control"><input inputMode="decimal" value={r.price} onChange={setRow(r.key, 'price')} placeholder="11,00" /></span></label>
                <button type="button" className="btn small ghost icon-only" aria-label="Remover faixa" title="Remover faixa" onClick={() => setRows(rows.filter((x) => x.key !== r.key))}><Icon name="x" /></button>
                {wrong ? <small className="error" role="alert">{wrong}</small>
                  : r.n >= 2 && <small className="muted">Você paga {money(costOf(r.n))}{r.cents != null ? ` · lucro ${money(r.cents - costOf(r.n))} · ${r.n} créditos = ${money(r.n * r.cents)}` : ''}</small>}
              </div>
            );
          })}
          {rows.length < 20 && <button type="button" className="btn small" onClick={() => addRow()}><Icon name="plus" className="icon--sm" />Adicionar faixa</button>}
          {(inherited.length > 0 || own.length > 0) && <small className="muted">"Você paga" é o valor quando você também compra essa quantidade.</small>}
        </div>

        <div className="btn-row">
          <button className="btn primary" disabled={busy || !valid || over || !ready || (!touched && !tiersChanged)}>{busy ? 'Salvando…' : 'Salvar'}</button>
          {(selling.markup || selling.ownTiers?.length > 0) && <button type="button" className="btn ghost" disabled={busy} onClick={() => save({ markup: null, tiers: null }, 'Voltou ao padrão da rede.')}>Usar o padrão da rede</button>}
        </div>
        <small className="muted">{capCents != null && `Preço máximo na rede: ${money(cap)}. `}Pedidos já gerados mantêm o valor.</small>
      </form>
    </Card>
  );
}
const Summary = ({ cost, sell }) => <>
  <div className="sell-line">
    <span>Você paga<b>{money(cost)}</b></span><span>Você vende por<b>{money(sell)}</b></span><span>Seu lucro<b className="is-ok">{money(Math.max(0, sell - cost))}</b></span>
  </div>
  <small className="muted">Valor de 1 crédito para as revendas logo abaixo de você.</small>
</>;

/** Contagem regressiva (m:ss) a partir dos segundos que o servidor mandou; ao zerar, chama `onEnd`. */
function useCountdown(seconds, key, onEnd) {
  const [left, setLeft] = useState(seconds);
  const end = useRef(onEnd); end.current = onEnd;
  useEffect(() => {
    setLeft(seconds);
    if (!seconds) return undefined;
    const until = Date.now() + seconds * 1000;
    const timer = setInterval(() => {
      const next = Math.max(0, Math.ceil((until - Date.now()) / 1000));
      setLeft(next);
      if (!next) { clearInterval(timer); end.current(); }
    }, 1000);
    return () => clearInterval(timer);
  }, [seconds, key]);
  return left;
}
const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/**
 * Renovação emergencial: sempre na tela, com cadeado até quem está acima não conseguir renovar e as tentativas acabarem.
 * Nas primeiras vezes só renova; quando vira rotina (`leaves`), a revenda também sai da rede de quem está acima.
 */
function EmergencyCard({ e, wait, hasNetwork, onCharge }) {
  const { form } = useUi();
  const open = e.available && e.ready;
  const ask = () => form({
    title: 'Deseja fazer uma renovação emergencial?', submit: 'Sim, gerar pagamento', cancel: 'Agora não',
    text: `${e.leaves
      ? `Você paga ${money(e.monthlyFeeCents)} por mês direto a ${e.payTo}. Como ${e.sellerName} não conseguiu te renovar por vários meses seguidos, desta vez você também sai da rede dele quando o pagamento for confirmado: vai para o topo, vinculado apenas a ${e.payTo}.${hasNetwork ? ' As revendas abaixo de você continuam com você.' : ''}${e.losesTvRenewal ? ` A renovação pela TV dos seus clientes para até ${e.payTo} ligar na sua conta.` : ''}`
      : `Você paga ${money(e.monthlyFeeCents)} direto a ${e.payTo} e o seu painel é renovado por 1 mês. Você continua na rede de ${e.sellerName}. Use só em emergência: isso não deve virar rotina.`}${e.alreadyPaid ? ` Atenção: você já tem um pagamento informado a ${e.sellerName}. A renovação emergencial é outro pagamento; a devolução do primeiro você combina com ele.` : ''}`,
    fields: e.leaves ? [{ name: 'months', label: 'Meses', type: 'number', min: 1, max: 36, step: 1, value: 1, required: true }] : [],
    onSubmit: async (v) => onCharge(await rp('/credits', { method: 'POST', body: { credits: Number(v.months || 1), kind: 'emergency' } })),
  });
  return (
    <Card icon={open ? 'circle-alert' : 'lock'} title="Renovação emergencial">
      <div className="buy-form">
        {open ? <p><b>Seu master não pode te renovar agora.</b> Fale com {e.sellerName} ou, se não der para esperar, renove direto com {e.payTo}.</p>
          : <p className="muted">Só é liberada no dia do vencimento, depois de 3 tentativas de pagar ao seu master sem sucesso, com 5 minutos entre elas.</p>}
        {!open && e.tries > 0 && <p role="status"><b>Tentativa {Math.min(e.tries, e.needed)} de {e.needed}.</b> {e.tries >= e.needed ? `Liberada em ${clock(wait)}.` : wait ? `A próxima tentativa conta em ${clock(wait)}.` : 'Tente pagar de novo para contar a próxima.'}</p>}
        <button type="button" className="btn primary" disabled={!open} onClick={ask}><Icon name={open ? 'refresh-cw' : 'lock'} />Preciso renovar urgente</button>
        {e.available && !e.ready && <Callout>{e.payTo} ainda não recebe por aqui. Abra um chamado em Suporte.</Callout>}
      </div>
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
  const emergency = info?.emergency;
  const wait = useCountdown(emergency?.waitSeconds || 0, info, load.reload);
  // Enquanto o master não pode renovar, confere de tempos em tempos: se ele resolver, o pagamento normal volta na hora.
  useEffect(() => {
    if (!emergency?.blocked || !emergency.tries || emergency.available) return undefined;
    const timer = setInterval(() => { if (!document.hidden) load.reload(); }, 30000);
    return () => clearInterval(timer);
  }, [emergency?.blocked, emergency?.tries, emergency?.available, load.reload]);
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
    if (result) setCharge(result);
    load.reload(); // sem sucesso também: a tentativa conta para a renovação emergencial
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
  const buyCard = ({ title, label, value, change, min = 1, max, unit, body, options, tryAnyway, notice }) => (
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
        <button className="btn primary" disabled={busy || !(info?.canBuy || tryAnyway)}><Icon name="qr-code" />{busy ? 'Aguarde…' : 'Pagar'}</button>
        {notice}
        {info && !info.canBuy && !tryAnyway && <Callout>{payTo?.name} ainda não recebe por aqui. Combine o pagamento direto{contact ? `: ${contact}` : '.'}</Callout>}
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
      {me.state === 'disabled' && <Callout tone="danger" icon="circle-alert">O seu painel está vencido e as outras abas ficam fechadas. Para abrir de novo, use <b>"{top ? 'Pagar mensalidade' : info?.emergency?.available ? 'Preciso renovar urgente' : 'Pagar meu painel'}"</b>.{master && ' Comprar créditos não renova o seu painel.'}</Callout>}
      {master && !top && !info?.emergency?.available && <Callout>Os créditos servem só para criar e renovar as revendas abaixo de você. O seu painel você paga a {payTo?.name || 'quem está acima'} em "Pagar meu painel".</Callout>}
      <div className="buy-grid">
        {top && buyCard({ title: 'Pagar mensalidade', label: 'Meses', value: months, change: setMonths, max: 36, unit: info?.monthlyFeeCents,
          body: { credits: Number(months), kind: 'monthly' } })}
        {!top && buyCard({ tryAnyway: Boolean(emergency?.blocked),
          notice: info?.emergency?.tries > 0 && <Callout tone="danger" icon="circle-alert"><b>Seu master não pode te renovar agora.</b> {info.emergency.available ? 'Se for urgente, use a renovação emergencial.' : `Fale com ${emergency.sellerName} e tente de novo.`}</Callout>,
          title: 'Pagar meu painel', label: 'Meses', value: months, change: setMonths, max: 36, unit: info?.monthlyFeeCents,
          body: { credits: Number(months), kind: 'renewal' } })}
        {!top && info?.emergency && <EmergencyCard e={info.emergency} wait={wait} hasNetwork={me.role === 'master'} onCharge={(c) => { setCharge(c); load.reload(); }} />}
        {master && buyCard({ title: 'Comprar créditos', label: 'Quantidade', value: quantity, change: setQuantity,
          min: minCredits, max: info?.maxRecharge || 36, unit: creditPrice(Number(quantity) || 0), options: tiers, body: { credits: Number(quantity), kind: 'credits' } })}
        <Card icon="qr-code" title="Pagamento">
          {charge ? <PixCharge key={charge.id} charge={charge} onChange={paid} />
            : <Empty icon="qr-code" title="Escolha a quantidade e toque em Pagar" text="O código aparece aqui e a liberação entra assim que o pagamento é confirmado." />}
        </Card>
      </div>
      {/* Só aparece quando há lucro por degrau na rede ou quando esta conta pode definir o dela. */}
      {info?.selling && (info.selling.canEdit || info.selling.sellCents !== info.selling.costCents) && <SellingCard selling={info.selling} buyTiers={info.priceTiers || []} onSaved={paid} />}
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
