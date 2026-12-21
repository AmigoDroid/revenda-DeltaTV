import { useState } from 'react';
import { rp } from '../api.js';
import { Icon } from '../icons.jsx';
import { ago } from '../format.js';
import { Callout, Field, notifyChanged, useUi } from '../ui.jsx';

/**
 * Gerador de teste de um DNS: a API do painel IPTV (a mesma dos bots de WhatsApp) cria o teste
 * e o Revenda Pro já ativa a TV lida pelo QR code. URL e token ficam cifrados no servidor e nunca voltam para cá.
 */
export default function TrialGenerator({ provider, current, panels, close, onSaved }) {
  const { toast } = useUi();
  const [f, setF] = useState({
    panelType: current?.panelType || 'chatbot', url: '', apiKey: '', packageId: current?.packageId || '', bouquets: current?.bouquets || '',
    method: current?.method || 'auto', message: current?.message || '', headers: '', body: current?.body || '',
    hours: current?.hours ?? 4, maxConnections: current?.maxConnections ?? 1, dailyLimit: current?.dailyLimit ?? 20,
    cooldownDays: current?.cooldownDays ?? 30, enabled: current?.enabled ?? true,
    renewUrl: '', renewMethod: current?.renew?.method || '', renewBody: current?.renew?.body || '', renewHeaders: '',
  });
  const [showRenew, setShowRenew] = useState(!!current?.renew?.configured);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [check, setCheck] = useState(null);
  const [saved, setSaved] = useState(current || null);
  const set = (k, num) => (e) => setF((s) => ({ ...s, [k]: e.target.type === 'checkbox' ? e.target.checked : num ? Number(e.target.value) : e.target.value }));
  const panel = panels?.[f.panelType] || { fields: [] };
  const has = (k) => panel.fields.includes(k);
  const sameType = saved?.panelType === f.panelType;

  const body = () => {
    const b = { panelType: f.panelType, hours: f.hours, maxConnections: f.maxConnections, dailyLimit: f.dailyLimit, cooldownDays: f.cooldownDays, enabled: f.enabled };
    if (f.url.trim()) b.url = f.url.trim();
    if (has('apiKey') && f.apiKey.trim()) b.apiKey = f.apiKey.trim();
    if (has('packageId')) b.packageId = f.packageId.trim();
    if (has('bouquets')) b.bouquets = f.bouquets.trim();
    if (has('method')) b.method = f.method;
    if (has('message')) b.message = f.message.trim();
    if (has('headers') && f.headers.trim()) b.headers = f.headers.trim();
    if (has('body')) b.body = f.body;
    if (showRenew) {
      if (f.renewUrl.trim()) b.renewUrl = f.renewUrl.trim();
      b.renewMethod = f.renewMethod; b.renewBody = f.renewBody;
      if (f.renewHeaders.trim()) b.renewHeaders = f.renewHeaders.trim();
    }
    return b;
  };
  const save = async (e) => {
    e?.preventDefault(); setError(''); setBusy('save');
    try { const g = await rp(`/trial-generators/${provider.id}`, { method: 'PUT', body: body() }); setSaved(g); setF((s) => ({ ...s, url: '', apiKey: '', headers: '', renewUrl: '', renewHeaders: '' })); toast('Gerador salvo.'); onSaved?.(); notifyChanged(); return g; }
    catch (ex) { setError(ex.message); return null; }
    finally { setBusy(''); }
  };
  const test = async () => {
    setError(''); setCheck(null);
    if (f.url.trim() || f.apiKey.trim() || !saved) { const g = await save(); if (!g) return; }
    setBusy('test');
    try { setCheck(await rp(`/trial-generators/${provider.id}/check`, { method: 'POST', body: {} })); onSaved?.(); }
    catch (ex) { setCheck({ ok: false, message: ex.message, raw: ex.details?.raw }); }
    finally { setBusy(''); }
  };
  const remove = async () => {
    setBusy('remove');
    try { await rp(`/trial-generators/${provider.id}`, { method: 'DELETE' }); toast('Gerador removido.'); onSaved?.(); close(); }
    catch (ex) { setError(ex.message); }
    finally { setBusy(''); }
  };

  return (
    <form className="tg" onSubmit={save} autoComplete="off">
      <p className="muted tg-intro">Com isso, ao ler o QR code da TV você toca em <b>Gerar teste</b>: o painel IPTV cria o usuário e a senha e a TV já abre com os canais.</p>

      <Field label="Qual é o seu painel IPTV?">
        <select value={f.panelType} onChange={set('panelType')}>
          {Object.entries(panels || {}).map(([k, p]) => <option key={k} value={k}>{p.label}</option>)}
        </select>
      </Field>
      {panel.help && <Callout>{panel.help}</Callout>}

      <Field label={f.panelType === 'chatbot' ? 'Link de teste do painel (com o token)' : f.panelType === 'xui' ? 'Endereço da API do XUI' : 'Endereço (URL)'}
        hint={saved && sameType ? `Salvo: ${saved.host}. Deixe em branco para manter.` : undefined}>
        <input value={f.url} onChange={set('url')} spellCheck={false} required={!saved}
          placeholder={f.panelType === 'xui' ? 'http://painel.com:8080/CodigoDeAcesso/' : f.panelType === 'xtream' ? 'http://painel.com:25500' : 'https://painel.com/api/…'} />
      </Field>
      {has('apiKey') && <Field label="API Key" hint={saved?.hasKey && sameType ? 'Já salva. Deixe em branco para manter.' : undefined}><input type="password" value={f.apiKey} onChange={set('apiKey')} autoComplete="new-password" required={!(saved?.hasKey && sameType)} /></Field>}
      {has('packageId') && <Field label="ID do pacote de teste (opcional)" hint="Revenda no XUI: o pacote que tem o teste. Admin: pode deixar vazio."><input value={f.packageId} onChange={set('packageId')} /></Field>}
      {has('bouquets') && <Field label="Bouquets (opcional)" hint="Números separados por vírgula. Vazio = os do padrão do painel."><input value={f.bouquets} onChange={set('bouquets')} placeholder="1, 2, 3" /></Field>}
      {has('method') && (
        <Field label="Como chamar">
          <select value={f.method} onChange={set('method')}>
            {f.panelType === 'chatbot' && <option value="auto">Automático (recomendado)</option>}
            <option value="GET">GET</option><option value="POST">POST</option>
          </select>
        </Field>
      )}
      {has('message') && <Field label="Mensagem enviada ao painel (opcional)" hint="Alguns painéis escolhem o pacote pela mensagem do bot. Padrão: teste"><input value={f.message} onChange={set('message')} placeholder="teste" /></Field>}
      {has('headers') && <Field label="Cabeçalhos em JSON (opcional)" hint={saved?.hasHeaders && sameType ? 'Já salvos. Deixe em branco para manter.' : 'Ex.: {"Authorization": "Bearer SEU_TOKEN"}'}><textarea rows={2} value={f.headers} onChange={set('headers')} spellCheck={false} /></Field>}
      {has('body') && <Field label="Corpo (opcional)" hint="Variáveis: {mac} {phone} {name} {hours} {username} {password} {exp}"><textarea rows={3} value={f.body} onChange={set('body')} spellCheck={false} /></Field>}

      <div className="tg-grid">
        <Field label="Duração do teste (horas)"><input type="number" min="1" max="72" value={f.hours} onChange={set('hours', true)} /></Field>
        <Field label="Telas simultâneas"><input type="number" min="1" max="5" value={f.maxConnections} onChange={set('maxConnections', true)} /></Field>
        <Field label="Máximo por dia"><input type="number" min="1" max="500" value={f.dailyLimit} onChange={set('dailyLimit', true)} /></Field>
        <Field label="Mesma TV de novo após (dias)"><input type="number" min="0" max="365" value={f.cooldownDays} onChange={set('cooldownDays', true)} /></Field>
      </div>
      {(f.panelType === 'chatbot') && <p className="muted tg-note">Duração e telas valem para XUI e Xtream UI. No link de teste quem decide é o seu painel; aqui fica só para o aviso ao cliente.</p>}
      <label className="tg-switch"><input type="checkbox" checked={f.enabled} onChange={set('enabled')} /> Gerador ligado</label>

      <details className="tg-renew" open={showRenew} onToggle={(e) => setShowRenew(e.currentTarget.open)}>
        <summary>Renovação da linha pelo WhatsApp (opcional){saved?.renew?.configured ? ` · configurado (${saved.renew.host})` : ''}</summary>
        <p className="muted tg-note">Quando o cliente paga a renovação pelo bot, o DeltaTV chama este link para estender a linha no painel IPTV. Se o seu painel não tiver API de renovação, deixe em branco: você recebe o aviso no sino para renovar à mão.</p>
        <Field label="Link de renovação" hint={saved?.renew?.configured ? `Salvo: ${saved.renew.host}. Deixe em branco para manter.` : 'Variáveis: {username} {password} {months} {days} {exp} {mac} {phone}'}>
          <input value={f.renewUrl} onChange={set('renewUrl')} placeholder="https://painel.com/api/renovar?user={username}&meses={months}&token=SEU_TOKEN" spellCheck={false} />
        </Field>
        <div className="tg-grid">
          <Field label="Método"><select value={f.renewMethod} onChange={set('renewMethod')}><option value="">Automático</option><option>GET</option><option>POST</option><option>PUT</option></select></Field>
        </div>
        <Field label="Corpo (opcional)" hint="Ex.: {&quot;username&quot;: &quot;{username}&quot;, &quot;months&quot;: {months}}"><textarea rows={2} value={f.renewBody} onChange={set('renewBody')} spellCheck={false} /></Field>
        <Field label="Cabeçalhos em JSON (opcional)" hint={saved?.renew?.hasHeaders ? 'Já salvos. Deixe em branco para manter.' : 'Ex.: {"Authorization": "Bearer SEU_TOKEN"}'}><textarea rows={2} value={f.renewHeaders} onChange={set('renewHeaders')} spellCheck={false} /></Field>
      </details>

      {saved?.lastError && !check && <Callout tone="danger" icon="circle-alert">Último erro: {saved.lastError}</Callout>}
      {saved?.lastOkAt && !saved?.lastError && !check && <p className="muted tg-note">Funcionou pela última vez {ago(saved.lastOkAt)}.</p>}
      {check && (
        <div className={`tg-check ${check.ok ? 'ok' : 'bad'}`}>
          <b><Icon name={check.ok ? 'circle-check' : 'circle-alert'} />{check.ok ? `Funcionou! Teste criado com o usuário ${check.username}.` : check.message}</b>
          {check.ok && <span>Senha lida ({check.passwordLength} caracteres). Esse teste ficou criado no seu painel.</span>}
          {check.raw && <details><summary>Resposta do painel</summary><pre>{check.raw}</pre></details>}
          {!check.ok && check.raw && <span>Se o painel mostra o usuário e a senha num formato diferente, me mande essa resposta.</span>}
        </div>
      )}
      {error && <p className="error" role="alert">{error}</p>}

      <div className="drawer-foot tg-foot">
        {saved && <button className="btn ghost danger" type="button" onClick={remove} disabled={!!busy}>Remover</button>}
        <span style={{ flex: 1 }} />
        <button className="btn" type="button" onClick={test} disabled={!!busy}>{busy === 'test' ? 'Gerando…' : 'Testar (cria 1 teste)'}</button>
        <button className="btn primary" type="submit" disabled={!!busy}>{busy === 'save' ? 'Salvando…' : 'Salvar'}</button>
      </div>
    </form>
  );
}
