import { useEffect, useState } from 'react';
import { rp } from '../api.js';
import { day, whatsapp } from '../format.js';
import { Icon } from '../icons.jsx';
import { Badge, Callout, CopyButton, notifyChanged, useLoad, useUi } from '../ui.jsx';

// Cliente sem vencimento: a renovação conta de hoje, 30 dias por mês cobrado (mesma regra do servidor).
const untilFrom = (today, months) => new Date(Date.parse(`${today}T12:00:00Z`) + months * 30 * 86400000).toISOString().slice(0, 10);

const STACK = { display: 'grid', gap: 14 };

/**
 * "Cobrar na TV": a revenda escolhe o plano (1º o valor do cadastro) e a TV do cliente abre na hora a tela com o QR.
 * TV desligada: a cobrança aparece quando o cliente abrir o app (enquanto o Pix valer). O pagamento cai na conta da revenda
 * (Mercado Pago ou InfinitePay de Recebimentos) e a renovação é automática, igual ao WhatsApp.
 */
export default function TvCharge({ client, close }) {
  const { toast } = useUi();
  const base = `/clients/${client.clientId}/app-charge`;
  const info = useLoad(() => rp(base), [base]);
  const [picked, setOption] = useState(null); // índice do plano, ou 'custom' para o valor digitado
  const [customValue, setCustomValue] = useState('');
  const [customMonths, setCustomMonths] = useState(1);
  const [charge, setCharge] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [asking, setAsking] = useState(false); // perguntando se pode cobrar sem vencimento
  const d = info.data;
  const current = charge || d?.open || null;
  // Cliente sem valor no cadastro e revenda sem tabela: já abre em "Outro valor".
  const option = picked ?? (d?.options?.length ? 0 : 'custom');

  // Acompanha o pagamento enquanto a janela está aberta.
  useEffect(() => {
    if (!current || current.status !== 'pending') return undefined;
    const t = setInterval(async () => {
      try {
        const s = await rp(`${base}/${current.id}`);
        if (s.status !== 'pending') { setCharge(s); if (s.status === 'paid') notifyChanged(); }
      } catch { /* tenta no próximo ciclo */ }
    }, 5000);
    return () => clearInterval(t);
  }, [base, current?.id, current?.status]);

  // "35", "35,5", "1.234,56" → centavos
  const customCents = (() => {
    const t = customValue.trim().replace(/\s|R\$/g, '');
    if (!t) return null;
    const n = Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t);
    return Number.isFinite(n) ? Math.round(n * 100) : null;
  })();
  const customOk = customCents != null && customCents >= 100 && customCents <= 500000;
  const send = async (confirmNoDue = false) => {
    if (option === 'custom' && !customOk) { setError('Digite um valor entre R$ 1,00 e R$ 5.000,00.'); return; }
    if (d.noDueDate && !confirmNoDue) { setError(''); setAsking(true); return; }
    setBusy(true); setError('');
    try {
      const body = option === 'custom' ? { custom: { months: Number(customMonths), amountCents: customCents } } : { option };
      if (confirmNoDue) body.confirmNoDue = true;
      const c = await rp(base, { method: 'POST', body });
      setCharge(c); setAsking(false);
      toast(c.online ? 'Cobrança enviada: a TV já está mostrando o QR.' : 'Cobrança criada. A TV está desligada: o QR aparece quando o cliente abrir o app.');
    } catch (e) { setError(e.message); }
    setBusy(false);
  };
  const cancel = async () => {
    setBusy(true); setError('');
    try { await rp(`${base}/${current.id}`, { method: 'DELETE' }); setCharge(null); toast('Cobrança cancelada.'); info.reload(); }
    catch (e) { setError(e.message); }
    setBusy(false);
  };

  if (info.error) return <Callout tone="bad" icon="circle-alert">{info.error}</Callout>;
  if (!d) return <p className="muted">Carregando…</p>;
  if (!d.ready) return (
    <div style={STACK}>
      <Callout icon="info">{d.reason}</Callout>
      <div className="btn-row">
        {/Recebimentos/.test(d.reason) && <a className="btn primary" href="#/recebimentos" onClick={close}><Icon name="wallet" />Abrir Recebimentos</a>}
        <button type="button" className="btn" onClick={close}>Fechar</button>
      </div>
    </div>
  );

  if (current?.status === 'paid') return (
    <div style={{ ...STACK, textAlign: 'center', justifyItems: 'center' }}>
      <span className="empty-icon"><Icon name="circle-check" className="icon--xl" /></span>
      <h3>Pagamento recebido!</h3>
      <p>{current.message || 'Renovação feita.'}</p>
      <div className="btn-row" style={{ justifyContent: 'center' }}><button type="button" className="btn primary" onClick={close}>Fechar</button></div>
    </div>
  );

  if (current && current.status === 'pending') {
    const wa = whatsapp(client.phone);
    const text = current.pixCode
      ? `Olá${client.name ? ` ${client.name.split(' ')[0]}` : ''}! Segue o Pix da renovação (${current.period}, ${current.amount}). Copie e cole no app do seu banco:\n\n${current.pixCode}`
      : `Olá! Segue o link para pagar a renovação (${current.period}, ${current.amount}): ${current.payUrl}`;
    return (
      <div style={STACK}>
        <Callout icon="tv">
          {(charge ? charge.online : d.online)
            ? <>A tela de pagamento já abriu na TV do cliente. Quando ele pagar, a renovação é feita sozinha.</>
            : <>A TV está desligada agora. O QR aparece assim que o cliente abrir o app (enquanto o Pix valer).</>}
        </Callout>
        <div style={{ display: 'flex', gap: 18, alignItems: 'center', flexWrap: 'wrap' }}>
          <img src={current.qrUrl} alt="QR do pagamento" width="180" height="180" style={{ background: '#fff', borderRadius: 12, padding: 8 }} />
          <div>
            <div className="muted">{current.period}</div>
            <div style={{ fontSize: 28, fontWeight: 700 }}>{current.amount}</div>
            <div className="muted" style={{ marginTop: 6 }}><Badge tone="warn">Aguardando o pagamento…</Badge></div>
          </div>
        </div>
        <div className="btn-row">
          {current.pixCode && <CopyButton text={current.pixCode} label="Copiar Pix" done="Pix copia e cola copiado." className="" />}
          {!current.pixCode && current.payUrl && <CopyButton text={current.payUrl} label="Copiar link" done="Link copiado." className="" />}
          {wa && <a className="btn" href={`${wa}?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer"><Icon name="message-circle" />Mandar no WhatsApp</a>}
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="btn-row">
          <button type="button" className="btn ghost danger" onClick={cancel} disabled={busy}>Cancelar cobrança</button>
          <button type="button" className="btn" onClick={close}>Fechar</button>
        </div>
      </div>
    );
  }

  if (asking) {
    const months = option === 'custom' ? Number(customMonths) : d.options[option]?.months || 1;
    const amount = option === 'custom' ? (customCents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : d.options[option]?.amount;
    return (
      <div style={STACK} role="alertdialog" aria-label="Cliente sem vencimento">
        <Callout tone="warn" icon="circle-alert"><b>Este cliente está sem vencimento.</b></Callout>
        <p>A cobrança de <b>{amount}</b> vai considerar hoje, <b>{day(d.today)}</b>, como data de vencimento e somar <b>{months * 30} dias</b>.</p>
        <p>Quando o cliente pagar, o novo vencimento será <b>{day(untilFrom(d.today, months))}</b>. Se ele não pagar, nada muda no cadastro.</p>
        <p>Quer continuar?</p>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="btn-row">
          <button type="button" className="btn primary" autoFocus onClick={() => send(true)} disabled={busy}>{busy ? 'Gerando…' : 'Sim, cobrar'}</button>
          <button type="button" className="btn ghost" onClick={() => { setAsking(false); setError(''); }} disabled={busy}>Não</button>
        </div>
      </div>
    );
  }

  return (
    <div style={STACK}>
      {d.noDueDate && <Callout tone="warn" icon="circle-alert">Este cliente está sem vencimento. Ao cobrar, a renovação conta a partir de hoje.</Callout>}
      <p className="muted">{d.options.length ? 'Escolha o plano.' : 'Este cliente não tem valor no cadastro: digite quanto cobrar.'} A TV do cliente abre na hora a tela com o QR para pagar; o dinheiro cai na sua conta e a renovação é automática.</p>
      {current && current.status !== 'pending' && <Callout icon="info">A última cobrança {current.status === 'expired' ? 'venceu ou foi cancelada' : 'não deu certo'}. Gere outra.</Callout>}
      <div style={STACK} role="radiogroup" aria-label="Plano">
        {d.options.map((o) => (
          <label key={o.index} className="card" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px', cursor: 'pointer',
            outline: option === o.index ? '2px solid var(--accent, #7c6cff)' : 'none' }}>
            <input type="radio" name="tv-charge-plan" checked={option === o.index} onChange={() => setOption(o.index)} style={{ width: 16, height: 16, margin: 0 }} />
            <span style={{ flex: 1 }}>{o.label}</span>
            <b>{o.amount}</b>
          </label>
        ))}
        <label className="card" style={{ display: 'grid', gap: 10, padding: '12px 16px', cursor: 'pointer',
          outline: option === 'custom' ? '2px solid var(--accent, #7c6cff)' : 'none' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <input type="radio" name="tv-charge-plan" checked={option === 'custom'} onChange={() => setOption('custom')} style={{ width: 16, height: 16, margin: 0 }} />
            <span style={{ flex: 1 }}>Outro valor</span>
          </span>
          {option === 'custom' && (
            <span style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <input inputMode="decimal" autoFocus placeholder="Valor (R$)" aria-label="Valor da cobrança em reais" value={customValue}
                onChange={(e) => setCustomValue(e.target.value)} style={{ flex: '1 1 140px' }} />
              <select aria-label="Meses de renovação" value={customMonths} onChange={(e) => setCustomMonths(e.target.value)} style={{ flex: '1 1 140px' }}>
                {[1, 2, 3, 4, 5, 6, 12].map((m) => <option key={m} value={m}>{m === 1 ? 'Renova 1 mês' : `Renova ${m} meses`}</option>)}
              </select>
            </span>
          )}
        </label>
      </div>
      <p className="muted" style={{ fontSize: 13 }}>{d.online ? <><span className="badge online"><i />Online</span> A TV está ligada agora.</> : 'A TV está desligada: a cobrança fica esperando o cliente abrir o app.'}</p>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="btn-row">
        <button type="button" className="btn primary" onClick={() => send()} disabled={busy}><Icon name="qr-code" />{busy ? 'Gerando…' : 'Enviar cobrança para a TV'}</button>
        <button type="button" className="btn ghost" onClick={close} disabled={busy}>Cancelar</button>
      </div>
    </div>
  );
}
