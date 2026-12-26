import { useEffect, useState } from 'react';
import { rp } from '../api.js';
import { money } from '../format.js';
import { Icon } from '../icons.jsx';
import { Badge, Field, LoadError, useLoad, useUi } from '../ui.jsx';
import { PixBody } from './Credits.jsx';

/** O vencimento é sempre contado no horário de Brasília, onde quer que a pessoa esteja. */
export const day = (at) => new Date(at).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });

/** Situação da cobrança do painel. O primeiro é incluído; os outros são pagos por mês à rede (nunca ao Master acima). */
const STATE = {
  included: ['muted', () => 'Incluído'], free: null,
  active: ['ok', (b) => `Painel extra, vale até ${day(b.until)}`], late: ['warn', (b) => `Extra venceu em ${day(b.until)}`],
  suspended: ['bad', () => 'Pausado: falta pagar'], pending: ['warn', () => 'Aguardando pagamento'],
};
export const isLocked = (panel) => ['suspended', 'pending'].includes(panel.billing?.state);
export function ExtraBadge({ billing, single }) {
  const s = billing && STATE[billing.state];
  return !s || (single && billing.state === 'included') ? null : <Badge tone={s[0]}>{s[1](billing)}</Badge>;
}
const soon = (b) => b.state === 'active' && new Date(b.until) - Date.now() < 5 * 86_400_000;

/** Faixa dentro do cartão: só aparece quando há algo a pagar agora. Em dia, fica um botão discreto para adiantar. */
export function ExtraStrip({ panel, extra, onPay }) {
  const b = panel.billing;
  if (!b?.next) return null;
  if (b.claimedId) return <div className="px-strip" role="status"><Icon name="clock" /><span>Você avisou que pagou. Assim que a sua rede conferir, o painel é liberado.</span><button type="button" className="btn small" onClick={onPay}>Ver pagamento</button></div>;
  if (b.state === 'active' && !soon(b)) return <p className="px-note">Painel extra: {money(extra.priceCents)} por mês. <button type="button" className="pn-link" onClick={onPay}>Adiantar pagamento</button></p>;
  const text = {
    pending: 'Pague para liberar este painel.',
    active: `Vence em ${day(b.until)}. Pague para ele continuar renovando os clientes.`,
    late: `Venceu em ${day(b.until)}. Se não pagar, ele será pausado em até ${extra.graceDays} dia(s) depois do vencimento.`,
    suspended: 'Ele não renova nem cria clientes enquanto estiver pausado. As TVs que já usam continuam iguais.',
  }[b.state];
  return <div className={`px-strip is-${b.state}`} role="status"><Icon name="circle-alert" /><span>{text}</span><button type="button" className="btn small primary" onClick={onPay}><Icon name="qr-code" className="icon--sm" />Pagar {money(b.next.amountCents)}</button></div>;
}

/** Escolhe os meses e mostra o Pix. O valor vem sempre do servidor. */
export function ExtraPay({ panel, extra, onPaid }) {
  const { run } = useUi();
  const [months, setMonths] = useState(1);
  const [charge, setCharge] = useState(null);
  const [busy, setBusy] = useState(false);
  const quote = useLoad(() => rp(`/panels/${panel.id}/quote`, { query: { months } }), [panel.id, months], { live: false });
  const q = quote.data;
  const claimedId = panel.billing?.claimedId;
  useEffect(() => { if (claimedId) run(() => rp(`/credits/charges/${claimedId}`)).then((c) => c && setCharge(c)); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const pay = async () => {
    setBusy(true);
    const made = await run(() => rp(`/panels/${panel.id}/pay`, { method: 'POST', body: { months } }));
    if (made) setCharge(made);
    setBusy(false);
  };
  if (charge) return <PixBody key={charge.id} charge={charge} onChange={onPaid} />;
  return (
    <div className="px-pay">
      <p className="muted">Você paga direto para a sua rede. Todo painel extra vence no dia {extra.dueDay}.</p>
      <Field label="Meses"><select value={months} onChange={(e) => setMonths(Number(e.target.value))}>{[1, 2, 3, 6, 12].map((m) => <option key={m} value={m}>{m === 1 ? '1 mês' : `${m} meses`}</option>)}</select></Field>
      {quote.error ? <LoadError load={quote} /> : <>
        <div className="buy-total"><span className="muted">Total</span><b>{q ? money(q.amountCents) : '—'}</b></div>
        {q && <small className="muted">Vale até {day(q.until)}.{q.days ? ` O primeiro período tem ${q.days} dias e é proporcional; depois são ${money(extra.priceCents)} por mês.` : ''}</small>}
      </>}
      <button type="button" className="btn primary" disabled={busy || !q || quote.loading} onClick={pay}><Icon name="qr-code" />{busy ? 'Gerando…' : 'Gerar pagamento'}</button>
    </div>
  );
}
