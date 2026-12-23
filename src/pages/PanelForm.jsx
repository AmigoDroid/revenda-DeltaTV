import PanelDns from './PanelDns.jsx';
import { forgetStats, rememberStats } from './PanelStats.jsx';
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
  login: 'https://painel.exemplo.com',
  custom: 'https://painel.com/api/renovar?user={username}&meses={months}&token=SEU_TOKEN',
};
const LATE = 'O painel demorou para responder. Confira no painel IPTV se o cliente foi renovado antes de tentar de novo.';

/**
 * Adicionar ou editar um painel IPTV: tipo, nome, acesso e quais DNS são dele. O acesso é digitado uma vez só por painel; endereços
 * e chaves ficam cifrados no servidor e não voltam. Quando o Pix do cliente é pago, o DeltaTV renova a linha dele aqui.
 */
export async function removePanel(form, panel) {
  const ok = await form({
    title: `Remover o painel ${panel.name}?`, submit: 'Sim, remover', cancel: 'Não', danger: true,
    text: `O DeltaTV esquece o acesso e para de renovar sozinho os clientes deste painel.${panel.dns.length ? ` ${panel.dns.length === 1 ? 'O DNS dele continua' : `Os ${panel.dns.length} DNS dele continuam`} no DeltaTV, sem painel.` : ''} Nada muda no painel IPTV nem nas TVs.`,
    onSubmit: () => rp(`/panels/${panel.id}`, { method: 'DELETE' }),
  });
  if (ok) window.dispatchEvent(new Event('panel-config'));
  return ok;
}

export default function PanelForm({ panel, types, dns, panels, startDns = [], close, onSaved, onAddDns }) {
  const { toast, form } = useUi();
  const [saved, setSaved] = useState(panel || null);
  const [name, setName] = useState(panel?.name || '');
  const [picked, setPicked] = useState(() => new Set(panel ? panel.dns.map((d) => d.id) : startDns));
  const [login, setLogin] = useState(null);
  const [found, setFound] = useState(false); // painel recém-adicionado: mostra os DNS que ele informa
  const [f, setF] = useState({ type: panel?.type || '', url: '', apiKey: '', secret: '', headers: '', userId: panel?.userId || '',
    method: panel?.method || '', message: panel?.message || '', body: panel?.body || '', bouquets: panel?.bouquets || '', packages: panel?.packages || {} });
  const [line, setLine] = useState({ username: '', months: 1 });
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [preview, setPreview] = useState(null);
  const [result, setResult] = useState(null);
  const def = types?.[f.type];
  const byLogin = f.type === 'neey' || f.type === 'login'; // entra com o usuário e a senha do painel
  const has = (k) => !!def?.fields.includes(k);
  const kept = saved?.type === f.type ? saved.saved || {} : {};
  const set = (k) => (e) => { setF((s) => ({ ...s, [k]: e.target.value })); setPreview(null); setResult(null); };
  const base = `/panels/${saved?.id}`;
  // `dns` é a lista de quando a tela abriu: soma os que entraram depois.
  const shownDns = [...dns, ...(saved?.dns || []).filter((d) => !dns.some((x) => x.id === d.id))];
  const ownerOf = (id) => panels.find((p) => p.id !== saved?.id && p.dns.some((d) => d.id === id));
  const keep = (k) => (kept[k] ? 'Já salvo. Deixe em branco para manter.' : undefined);

  const save = async (e) => {
    e.preventDefault(); setError(''); setBusy('save');
    try {
      const body = { type: f.type };
      for (const k of ['url', 'apiKey', 'secret', 'headers']) if (has(k) && f[k].trim()) body[k] = f[k].trim();
      for (const k of ['userId', 'method', 'message', 'body', 'bouquets']) if (has(k)) body[k] = f[k];
      if (has('packages')) body.packages = Object.fromEntries(PERIODS.map(([m]) => [m, String(f.packages[m] || '').trim()]));
      const next = await rp(saved ? base : '/panels', { method: saved ? 'PATCH' : 'POST', body: { name: name.trim() || def.label.slice(0, 60), config: body, providerIds: [...picked] } });
      setSaved(next); setName(next.name); setLogin(null); if (!saved) setFound(!!next.caps?.domains);
      setF((s) => ({ ...s, url: '', apiKey: '', secret: '', headers: '' }));
      toast(saved ? 'Painel salvo.' : 'Painel adicionado.'); onSaved?.(); window.dispatchEvent(new Event('panel-config'));
      if (next.check) setLogin(next.check); else if (next.caps?.check) await tryLogin(next.id);
    } catch (ex) { setError(ex.message); } finally { setBusy(''); }
  };
  // Confere o acesso na hora, sem mudar nada no painel.
  const tryLogin = async (id) => {
    try { const r = await rp(`/panels/${id}/check`, { method: 'POST', body: { fresh: true } }); setLogin(r); rememberStats(id, r); } catch (ex) { forgetStats(id); setLogin({ ok: false, reason: ex.message }); }
  };
  const remove = async () => { if (await removePanel(form, saved)) { toast('Painel removido.'); onSaved?.(); close(); } };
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

  const urlField = has('url') && <Field label={def.labels.url} hint={kept.url ? `Salvo: ${saved.host}. Deixe em branco para manter.` : undefined}>
          <input value={f.url} onChange={set('url')} placeholder={PLACEHOLDER[f.type]} required={!kept.url && !def.defaultUrl} spellCheck={false} maxLength={1000} /></Field>;

  return (
    <div className="tg">
      <form className="tg" onSubmit={save} autoComplete="off">
        <div className="pn-types" role="radiogroup" aria-label="Qual é o seu painel IPTV?">
          {Object.entries(types || {}).map(([k, t]) => <button key={k} type="button" role="radio" aria-checked={f.type === k} className={f.type === k ? 'is-on' : ''} onClick={() => { setF((s) => ({ ...s, type: k })); setPreview(null); setResult(null); setLogin(null); }}>{t.label}</button>)}
        </div>
        {!f.type && <Callout>Não sabe qual escolher? Procure no seu painel por “API”, “Integrações”, “Chatbot” ou “Webhook”, ou pergunte a quem te vendeu o painel: “tem API ou link para <b>renovar</b> cliente?”.</Callout>}
        {def && <Callout>{def.help}</Callout>}
        {def && <Field label="Nome do painel" hint="Só para você reconhecer na lista."><input value={name} onChange={(e) => setName(e.target.value)} placeholder={def.label} minLength={2} maxLength={60} /></Field>}
        {f.type === 'login' && urlField}
        {byLogin && <Field label={def.labels.userId}><input value={f.userId} onChange={set('userId')} required spellCheck={false} autoCapitalize="none" autoComplete="off" maxLength={80} /></Field>}
        {byLogin && <Field label={def.labels.apiKey} hint={keep('apiKey')}><input type="password" value={f.apiKey} onChange={set('apiKey')} required={!kept.apiKey} autoComplete="new-password" /></Field>}
        {f.type !== 'login' && urlField}
        {has('apiKey') && !byLogin && <Field label={def.labels.apiKey} hint={keep('apiKey')}><input type="password" value={f.apiKey} onChange={set('apiKey')} required={!kept.apiKey} autoComplete="new-password" /></Field>}
        {has('secret') && <Field label={def.labels.secret} hint={keep('secret')}><input type="password" value={f.secret} onChange={set('secret')} required={!kept.secret} autoComplete="new-password" /></Field>}
        {has('userId') && !byLogin && <Field label={def.labels.userId}><input value={f.userId} onChange={set('userId')} required spellCheck={false} maxLength={80} /></Field>}
        {has('bouquets') && <Field label={def.labels.bouquets} hint="Ex.: 1, 2, 5. São os canais que um cliente criado por aqui recebe."><input value={f.bouquets} onChange={set('bouquets')} spellCheck={false} maxLength={300} /></Field>}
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
        {def && <fieldset className="pn-pick">
          <legend>Quais DNS são deste painel?</legend>
          {!shownDns.length && <p className="muted tg-note">Você ainda não tem DNS. Salve o painel e toque em <b>Adicionar DNS</b> dentro dele.</p>}
          {shownDns.map((d) => {
            const other = ownerOf(d.id);
            return <label key={d.id}><input type="checkbox" checked={picked.has(d.id)} onChange={() => setPicked((s) => { const n = new Set(s); if (n.has(d.id)) n.delete(d.id); else n.add(d.id); return n; })} />
              <span><b>{d.name}</b><small>{other ? `Hoje está em ${other.name}` : d.baseUrl}</small></span></label>;
          })}
        </fieldset>}
        {error && <p className="error" role="alert">{error}</p>}
        {login && <div className={`tg-check ${login.ok ? 'ok' : 'bad'}`} role="status"><b><Icon name={login.ok ? 'circle-check' : 'circle-alert'} />{login.ok ? [`Acesso certo${login.account ? ` (conta de ${login.account})` : ''}`, login.clients != null && `${login.clients} cliente${login.clients === 1 ? '' : 's'} no painel`, login.credits != null && !login.monthly && `${login.credits} créditos`].filter(Boolean).join(' · ') : login.reason}</b></div>}
        {f.type === 'login' && (f.url ? /^http:/i.test(f.url.trim()) : saved?.insecure) && <Callout>Este endereço usa http, sem cadeado: a sua senha do painel vai sem proteção pela internet. Se o painel abrir com https://, use esse.</Callout>}
        <div className="btn-row">
          <button className="btn primary" type="submit" disabled={!!busy || !f.type}>{busy === 'save' ? 'Salvando…' : saved ? 'Salvar' : 'Adicionar painel'}</button>
          {saved && <button className="btn ghost danger" type="button" onClick={remove} disabled={!!busy}>Remover painel</button>}
        </div>
      </form>

      {found && login?.ok && <PanelDns panel={saved} onAdd={(preset) => onAddDns(saved, preset)} onChanged={async () => {
        // Os DNS que entraram agora também ficam marcados na lista acima, para o próximo Salvar não tirá-los.
        const fresh = (await rp('/panels')).panels.find((p) => p.id === saved.id);
        if (fresh) { setSaved(fresh); setPicked((s) => new Set([...s, ...fresh.dns.map((d) => d.id)])); }
        onSaved?.();
      }} />}

      {saved && saved.dns.length > 0 && (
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
      )}
    </div>
  );
}
