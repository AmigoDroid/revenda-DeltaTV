import { useEffect, useState } from 'react';
import { rp } from '../api.js';
import { whatsapp } from '../format.js';
import { Icon } from '../icons.jsx';
import { Badge, Callout, CopyButton, notifyChanged, useLoad, useUi } from '../ui.jsx';

const STACK = { display: 'grid', gap: 14 };

/**
 * "Cobrar na TV": a revenda escolhe o plano (1º o valor do cadastro) e a TV do cliente abre na hora a tela com o QR.
 * TV desligada: a cobrança aparece quando o cliente abrir o app (enquanto o Pix valer). O pagamento cai na conta da revenda
 * (Mercado Pago ou InfinitePay de WhatsApp → Renovação) e a renovação é automática, igual ao WhatsApp.
 */
export default function TvCharge({ client, close }) {
  const { toast } = useUi();
  const base = `/clients/${client.clientId}/app-charge`;
  const info = useLoad(() => rp(base), [base]);
  const [option, setOption] = useState(0);
  const [charge, setCharge] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const d = info.data;
  const current = charge || d?.open || null;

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

  const send = async () => {
    setBusy(true); setError('');
    try {
      const c = await rp(base, { method: 'POST', body: { option } });
      setCharge(c);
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
      <div className="btn-row"><button type="button" className="btn" onClick={close}>Fechar</button></div>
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

  return (
    <div style={STACK}>
      <p className="muted">Escolha o plano. A TV do cliente abre na hora a tela com o QR para pagar; o dinheiro cai na sua conta e a renovação é automática.</p>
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
      </div>
      <p className="muted" style={{ fontSize: 13 }}>{d.online ? <><span className="badge online"><i />Online</span> A TV está ligada agora.</> : 'A TV está desligada: a cobrança fica esperando o cliente abrir o app.'}</p>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="btn-row">
        <button type="button" className="btn primary" onClick={send} disabled={busy}><Icon name="qr-code" />{busy ? 'Gerando…' : 'Enviar cobrança para a TV'}</button>
        <button type="button" className="btn ghost" onClick={close} disabled={busy}>Cancelar</button>
      </div>
    </div>
  );
}
