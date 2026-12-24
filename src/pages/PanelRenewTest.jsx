import { useState } from 'react';
import { rp } from '../api.js';
import { day } from '../format.js';
import { Icon } from '../icons.jsx';
import { Field, notifyChanged } from '../ui.jsx';

export const PERIODS = [[1, '1 mês'], [3, '3 meses'], [6, '6 meses'], [12, '12 meses']];
const LATE = 'O painel demorou para responder. Confira no painel IPTV se o cliente foi renovado antes de tentar de novo.';

/** Confere a renovação com um cliente da revenda: "Ver antes" só consulta; renovar de verdade pede confirmação. */
export default function PanelRenewTest({ panel }) {
  const [line, setLine] = useState({ username: '', months: 1 });
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [preview, setPreview] = useState(null);
  const [result, setResult] = useState(null);
  const base = `/panels/${panel.id}`;
  const body = () => ({ username: line.username.trim(), months: Number(line.months) });
  const show = async () => {
    setError(''); setResult(null); setBusy('preview');
    try { setPreview(await rp(`${base}/renewal/preview`, { method: 'POST', body: body() })); }
    catch (ex) { setError(ex.message); } finally { setBusy(''); }
  };
  const test = async () => {
    setError(''); setBusy('test');
    try { setResult(await rp(`${base}/renewal/test`, { method: 'POST', body: { ...body(), confirm: true } })); notifyChanged(); }
    catch (ex) { setResult({ status: 'manual', reason: ex.status === 0 ? LATE : ex.message }); }
    finally { setPreview(null); setBusy(''); }
  };
  return (
    <section className="tg-renew" aria-label="Testar a renovação">
      <b>Testar a renovação com um cliente seu</b>
      <p className="muted tg-note">Quando o cliente paga o Pix, o DeltaTV renova a linha dele neste painel. Teste com o usuário da lista de um cliente seu. “Ver antes” não gasta nada.</p>
      <div className="tg-grid">
        <Field label="Usuário da lista"><input value={line.username} onChange={(e) => { setLine({ ...line, username: e.target.value }); setPreview(null); setResult(null); }} spellCheck={false} maxLength={128} /></Field>
        <Field label="Período"><select value={line.months} onChange={(e) => { setLine({ ...line, months: e.target.value }); setPreview(null); }}>{PERIODS.map(([m, l]) => <option key={m} value={m}>{l}</option>)}</select></Field>
      </div>
      <div className="btn-row"><button type="button" className="btn" onClick={show} disabled={!!busy || !line.username.trim()}>{busy === 'preview' ? 'Consultando…' : 'Ver antes'}</button></div>
      {preview && (
        <div className="tg-check">
          {preview.login && <span><strong>Login no painel: certo.</strong>{preview.trial ? ' Este cliente ainda é teste no painel.' : ''}</span>}
          <span>{preview.known ? (preview.currentUntil ? <>Vencimento hoje no servidor: <strong>{day(preview.currentUntil)}</strong></> : 'O servidor não informou o vencimento desta linha: a renovação não poderá ser conferida sozinha.') : 'Nenhuma TV sua nos DNS deste painel usa esse usuário.'}</span>
          <span>Será enviado para <strong>{preview.host}</strong> ({preview.method}).</span>
          {preview.body && <details><summary>Ver o conteúdo enviado</summary><pre>{preview.body}</pre></details>}
          {preview.known && <>
            <span>O teste <strong>renova de verdade</strong> e pode gastar crédito no seu painel IPTV.</span>
            <div className="btn-row"><button type="button" className="btn primary" onClick={test} disabled={!!busy}>{busy === 'test' ? 'Renovando…' : `Sim, renovar ${line.username.trim()}`}</button><button type="button" className="btn ghost" onClick={() => setPreview(null)} disabled={!!busy}>Não</button></div>
          </>}
        </div>
      )}
      {result && (
        <div className={`tg-check ${result.status === 'renewed' ? 'ok' : 'bad'}`} role="status">
          <b><Icon name={result.status === 'renewed' ? 'circle-check' : 'circle-alert'} />{result.status === 'renewed' ? (result.panelUntil ? `Renovou! No servidor vence em ${day(result.panelUntil)}.` : 'O painel confirmou a renovação.') : result.reason}</b>
          {result.status === 'renewed' && !result.verified && <span>O servidor não informou o vencimento. Confira uma vez no painel IPTV.</span>}
          {result.status === 'renewed' && <span>O vencimento no cadastro do DeltaTV não muda neste teste.</span>}
        </div>
      )}
    </section>
  );
}
