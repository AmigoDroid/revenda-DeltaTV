import { useState } from 'react';
import { rp } from '../api.js';
import { day } from '../format.js';
import { Icon } from '../icons.jsx';
import { Callout, Field, notifyChanged, useUi } from '../ui.jsx';

const PERIODS = [[1, '1 mês'], [3, '3 meses'], [6, '6 meses'], [12, '12 meses']];
const PLACEHOLDER = {
  xui: 'http://painel.com:8080/CodigoDeAcesso/', xtream: 'http://painel.com:25500', sigma: 'https://painel.com',
  chatbot: 'https://painel.com/api/…/renovar', client_api: 'https://painel.com/api', activation: 'https://painel.com/api/api.php',
  neey: 'https://painel.neeyimports.sbs',
  custom: 'https://painel.com/api/renovar?user={username}&meses={months}&token=SEU_TOKEN',
};
const LATE = 'O painel demorou para responder. Confira no painel IPTV se o cliente foi renovado antes de tentar de novo.';

/**
 * Renovação no painel IPTV de um DNS: quando o Pix do cliente é pago, o DeltaTV renova a linha dele no painel.
 * A revenda escolhe o tipo do painel e vê só os campos dele. Endereços e chaves ficam cifrados no servidor e não voltam.
 */
export default function PanelRenew({ provider, current, types, close, onSaved }) {
  const { toast } = useUi();
  const [saved, setSaved] = useState(current?.configured ? current : null);
  const [f, setF] = useState({ type: current?.type || '', url: '', apiKey: '', secret: '', headers: '', userId: current?.userId || '',
    method: current?.method || '', message: current?.message || '', body: current?.body || '', packages: current?.packages || {} });
  const [line, setLine] = useState({ username: '', months: 1 });
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [preview, setPreview] = useState(null);
  const [result, setResult] = useState(null);
  const def = types?.[f.type];
  const has = (k) => !!def?.fields.includes(k);
  const kept = saved?.type === f.type ? saved.saved || {} : {};
  const set = (k) => (e) => { setF((s) => ({ ...s, [k]: e.target.value })); setPreview(null); setResult(null); };
  const keep = (k) => (kept[k] ? 'Já salvo. Deixe em branco para manter.' : undefined);

  const save = async (e) => {
    e.preventDefault(); setError(''); setBusy('save');
    try {
      const body = { type: f.type };
      for (const k of ['url', 'apiKey', 'secret', 'headers']) if (has(k) && f[k].trim()) body[k] = f[k].trim();
      for (const k of ['userId', 'method', 'message', 'body']) if (has(k)) body[k] = f[k];
      if (has('packages')) body.packages = Object.fromEntries(PERIODS.map(([m]) => [m, String(f.packages[m] || '').trim()]));
      setSaved(await rp(`/trial-generators/${provider.id}/renewal`, { method: 'PUT', body }));
      setF((s) => ({ ...s, url: '', apiKey: '', secret: '', headers: '' }));
      toast('Renovação salva. Agora faça um teste com um cliente seu.'); onSaved?.(); window.dispatchEvent(new Event('panel-config'));
    } catch (ex) { setError(ex.message); } finally { setBusy(''); }
  };
  const remove = async () => {
    setBusy('remove');
    try { await rp(`/trial-generators/${provider.id}/renewal`, { method: 'DELETE' }); toast('Renovação no painel removida.'); onSaved?.(); window.dispatchEvent(new Event('panel-config')); close(); }
    catch (ex) { setError(ex.message); } finally { setBusy(''); }
  };
  const body = () => ({ username: line.username.trim(), months: Number(line.months) });
  const show = async () => {
    setError(''); setResult(null); setBusy('preview');
    try { setPreview(await rp(`/trial-generators/${provider.id}/renewal/preview`, { method: 'POST', body: body() })); }
    catch (ex) { setError(ex.message); } finally { setBusy(''); }
  };
  const test = async () => {
    setError(''); setBusy('test');
    try { setResult(await rp(`/trial-generators/${provider.id}/renewal/test`, { method: 'POST', body: { ...body(), confirm: true } })); notifyChanged(); }
    catch (ex) { setResult({ status: 'manual', reason: ex.status === 0 ? LATE : ex.message }); }
    finally { setPreview(null); setBusy(''); }
  };

  return (
    <div className="tg">
      <form className="tg" onSubmit={save} autoComplete="off">
        <p className="muted tg-intro">Quando o cliente paga o Pix (pelo WhatsApp, pela TV ou em <b>Cobrar na TV</b>), o DeltaTV renova a linha dele neste painel e confere no servidor se o vencimento avançou.</p>
        <Field label="Qual é o seu painel IPTV?">
          <select value={f.type} onChange={set('type')} required>
            <option value="" disabled>Escolha…</option>
            {Object.entries(types || {}).map(([k, t]) => <option key={k} value={k}>{t.label}</option>)}
          </select>
        </Field>
        {!f.type && <Callout>Não sabe qual escolher? Procure no seu painel por “API”, “Integrações”, “Chatbot” ou “Webhook”, ou pergunte a quem te vendeu o painel: “tem API ou link para <b>renovar</b> cliente?”.</Callout>}
        {def && <Callout>{def.help}</Callout>}
        {f.type === 'neey' && <Field label={def.labels.userId}><input value={f.userId} onChange={set('userId')} required spellCheck={false} autoCapitalize="none" autoComplete="off" maxLength={80} /></Field>}
        {f.type === 'neey' && <Field label={def.labels.apiKey} hint={keep('apiKey')}><input type="password" value={f.apiKey} onChange={set('apiKey')} required={!kept.apiKey} autoComplete="new-password" /></Field>}
        {has('url') && <Field label={def.labels.url} hint={kept.url ? `Salvo: ${saved.host}. Deixe em branco para manter.` : undefined}>
          <input value={f.url} onChange={set('url')} placeholder={PLACEHOLDER[f.type]} required={!kept.url && !def.defaultUrl} spellCheck={false} maxLength={1000} /></Field>}
        {has('apiKey') && f.type !== 'neey' && <Field label={def.labels.apiKey} hint={keep('apiKey')}><input type="password" value={f.apiKey} onChange={set('apiKey')} required={!kept.apiKey} autoComplete="new-password" /></Field>}
        {has('secret') && <Field label={def.labels.secret} hint={keep('secret')}><input type="password" value={f.secret} onChange={set('secret')} required={!kept.secret} autoComplete="new-password" /></Field>}
        {has('userId') && f.type !== 'neey' && <Field label={def.labels.userId}><input value={f.userId} onChange={set('userId')} required spellCheck={false} maxLength={80} /></Field>}
        {has('packages') && (
          <div className="tg-grid" role="group" aria-label="ID do pacote de cada período">
            {PERIODS.map(([m, label]) => <Field key={m} label={`Pacote de ${label}${def.packagesRequired ? '' : ' (opcional)'}`}>
              <input value={f.packages[m] || ''} onChange={(e) => setF((s) => ({ ...s, packages: { ...s.packages, [m]: e.target.value } }))} placeholder="ID do pacote" spellCheck={false} maxLength={60} /></Field>)}
          </div>
        )}
        {has('packages') && def.packagesRequired && <p className="muted tg-note">Período sem pacote não é renovado sozinho: você recebe o aviso para renovar à mão.</p>}
        {has('message') && <Field label="Mensagem enviada ao painel (opcional)" hint="Padrão: renovar {username} {months}"><input value={f.message} onChange={set('message')} placeholder="renovar {username} {months}" maxLength={200} /></Field>}
        {has('method') && <Field label="Como chamar"><select value={f.method} onChange={set('method')}><option value="">Automático (recomendado)</option><option>GET</option><option>POST</option>{f.type === 'custom' && <><option>PUT</option><option>PATCH</option></>}</select></Field>}
        {has('body') && <Field label="Corpo (opcional)" hint={'Ex.: {"username": "{username}", "months": {months}}'}><textarea rows={2} value={f.body} onChange={set('body')} spellCheck={false} /></Field>}
        {has('headers') && <Field label="Cabeçalhos em JSON (opcional)" hint={keep('headers') || 'Ex.: {"Authorization": "Bearer SEU_TOKEN"}'}><textarea rows={2} value={f.headers} onChange={set('headers')} spellCheck={false} /></Field>}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="btn-row">
          <button className="btn primary" type="submit" disabled={!!busy || !f.type}>{busy === 'save' ? 'Salvando…' : 'Salvar'}</button>
          {saved && <button className="btn ghost danger" type="button" onClick={remove} disabled={!!busy}>Remover</button>}
        </div>
      </form>

      {saved && (
        <section className="tg-renew" aria-label="Testar a renovação">
          <b>Testar com um cliente seu</b>
          <p className="muted tg-note">Use o usuário da lista de um cliente deste DNS. “Ver antes” não gasta nada.</p>
          <div className="tg-grid">
            <Field label="Usuário da lista"><input value={line.username} onChange={(e) => { setLine({ ...line, username: e.target.value }); setPreview(null); setResult(null); }} spellCheck={false} maxLength={128} /></Field>
            <Field label="Período"><select value={line.months} onChange={(e) => { setLine({ ...line, months: e.target.value }); setPreview(null); }}>{PERIODS.map(([m, l]) => <option key={m} value={m}>{l}</option>)}</select></Field>
          </div>
          <div className="btn-row"><button type="button" className="btn" onClick={show} disabled={!!busy || !line.username.trim()}>{busy === 'preview' ? 'Consultando…' : 'Ver antes'}</button></div>
          {preview && (
            <div className="tg-check">
              {preview.login && <span><strong>Login no painel: certo.</strong>{preview.trial ? ' Este cliente ainda é teste no painel.' : ''}</span>}
              <span>{preview.known ? (preview.currentUntil ? <>Vencimento hoje no servidor: <strong>{day(preview.currentUntil)}</strong></> : 'O servidor não informou o vencimento desta linha: a renovação não poderá ser conferida sozinha.') : 'Nenhuma TV sua neste DNS usa esse usuário.'}</span>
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
      )}
    </div>
  );
}
