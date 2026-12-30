import { useEffect, useState } from 'react';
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
    panelType: current?.panelType || 'chatbot', url: '', apiKey: '', packageId: current?.packageId || '', planId: current?.planId || '', access: current?.access || 'panel', userId: current?.userId || '', bouquets: current?.bouquets || '',
    method: current?.method || 'auto', message: current?.message || '', headers: '', body: current?.body || '',
    hours: current?.hours ?? 4, maxConnections: current?.maxConnections ?? 1, dailyLimit: current?.dailyLimit ?? 20,
    cooldownDays: current?.cooldownDays ?? 30, enabled: current?.enabled ?? true,
  });
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [check, setCheck] = useState(null);
  const [saved, setSaved] = useState(current || null);
  const set = (k, num) => (e) => setF((s) => ({ ...s, [k]: e.target.type === 'checkbox' ? e.target.checked : num ? Number(e.target.value) : e.target.value }));
  const panel = panels?.[f.panelType] || { fields: [] };
  const has = (k) => panel.fields.includes(k);
  const sameType = saved?.panelType === f.panelType;

  // Deadpool: os testes que o painel deste DNS oferece. null = lendo.
  const dead = f.panelType === 'deadpool';
  const own = dead && f.access === 'own'; // acesso digitado aqui, para DNS que não está num painel Deadpool
  const ownSaved = sameType && saved?.access === 'own' && saved.hasKey;
  const [plans, setPlans] = useState(null); const [plansError, setPlansError] = useState('');
  const access = () => ({ access: own ? 'own' : 'panel', ...(own ? { userId: f.userId.trim(), ...(f.url.trim() ? { url: f.url.trim() } : {}), ...(f.apiKey.trim() ? { apiKey: f.apiKey.trim() } : {}) } : {}) });
  const readPlans = async (alive = () => true) => {
    setPlans(null); setPlansError(''); setBusy('plans');
    try { const r = await rp(`/trial-generators/${provider.id}/plans`, { method: 'POST', body: access() }); if (alive()) setPlans(r.plans); }
    catch (ex) {
      if (!alive()) return;
      setPlans([]);
      if (ex.code === 'TRIAL_PANEL_REQUIRED') setF((s) => ({ ...s, access: 'own' })); // sem painel: já abre para digitar
      else setPlansError(ex.message);
    } finally { if (alive()) setBusy(''); }
  };
  useEffect(() => {
    if (!dead) return undefined;
    if (own && !ownSaved) { setPlans([]); setPlansError(''); return undefined; } // espera a revenda digitar e tocar em "Entrar e ver os testes"
    let on = true; readPlans(() => on);
    return () => { on = false; setBusy((b) => (b === 'plans' ? '' : b)); };
  }, [dead, own, provider.id]); // eslint-disable-line

  const body = () => {
    const b = { panelType: f.panelType, hours: f.hours, maxConnections: f.maxConnections, dailyLimit: f.dailyLimit, cooldownDays: f.cooldownDays, enabled: f.enabled };
    if (dead) Object.assign(b, access(), { planId: f.planId.trim() });
    if (has('url') && f.url.trim()) b.url = f.url.trim();
    if (has('apiKey') && f.apiKey.trim()) b.apiKey = f.apiKey.trim();
    if (has('packageId')) b.packageId = f.packageId.trim();
    if (has('bouquets')) b.bouquets = f.bouquets.trim();
    if (has('method')) b.method = f.method;
    if (has('message')) b.message = f.message.trim();
    if (has('headers') && f.headers.trim()) b.headers = f.headers.trim();
    if (has('body')) b.body = f.body;
    return b;
  };
  const save = async (e) => {
    e?.preventDefault(); setError(''); setBusy('save');
    try { const g = await rp(`/trial-generators/${provider.id}`, { method: 'PUT', body: body() }); setSaved(g); setF((s) => ({ ...s, url: '', apiKey: '', headers: '' })); toast('Gerador salvo.'); onSaved?.(); notifyChanged(); return g; }
    catch (ex) { setError(ex.message); return null; }
    finally { setBusy(''); }
  };
  const test = async () => {
    setError(''); setCheck(null);
    if (f.url.trim() || f.apiKey.trim() || !saved || (dead && (!sameType || f.planId !== saved.planId || f.access !== saved.access || (own && f.userId.trim() !== saved.userId)))) { const g = await save(); if (!g) return; }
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

      {has('url') && <Field label={f.panelType === 'chatbot' ? 'Link de teste do painel (com o token)' : f.panelType === 'xui' ? 'Endereço da API do XUI' : 'Endereço (URL)'}
        hint={saved && sameType ? `Salvo: ${saved.host}. Deixe em branco para manter.` : undefined}>
        <input value={f.url} onChange={set('url')} spellCheck={false} required={!saved || saved.panelType === 'deadpool'}
          placeholder={f.panelType === 'xui' ? 'http://painel.com:8080/CodigoDeAcesso/' : f.panelType === 'xtream' ? 'http://painel.com:25500' : 'https://painel.com/api/…'} />
      </Field>}
      {dead && <Field label="Com qual acesso?"><select value={f.access} onChange={set('access')}>
        <option value="panel">O do painel Deadpool deste DNS</option><option value="own">Digitar usuário e senha</option></select></Field>}
      {own && <>
        <Field label="Endereço do painel" hint={ownSaved ? `Salvo: ${saved.host}. Deixe em branco para manter.` : 'Deixe em branco para usar deadpool.sbs.'}><input value={f.url} onChange={set('url')} placeholder="https://deadpool.sbs" spellCheck={false} autoCapitalize="none" maxLength={1000} /></Field>
        <Field label="Usuário do painel"><input value={f.userId} onChange={set('userId')} required spellCheck={false} autoCapitalize="none" autoComplete="off" maxLength={80} /></Field>
        <Field label="Senha do painel" hint={ownSaved ? 'Já salva. Deixe em branco para manter.' : undefined}><input type="password" value={f.apiKey} onChange={set('apiKey')} autoComplete="new-password" required={!ownSaved} maxLength={500} /></Field>
        <button type="button" className="btn" onClick={() => readPlans()} disabled={!!busy || !f.userId.trim() || !(f.apiKey.trim() || ownSaved)}>{busy === 'plans' ? 'Entrando…' : 'Entrar e ver os testes'}</button>
      </>}
      {dead && plansError && <Callout tone="danger" icon="circle-alert">{plansError}</Callout>}
      {has('planId') && (plans?.length
        ? <Field label="Qual teste gerar?"><select value={f.planId} onChange={set('planId')} required>
            <option value="">Escolha</option>{f.planId && !plans.some((p) => p.id === f.planId) && <option value={f.planId}>Teste {f.planId}</option>}{plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
        : <Field label="Número do teste no Deadpool" hint={!plans ? 'Lendo os testes do seu painel…' : own && !ownSaved ? 'Toque em “Entrar e ver os testes” para escolher pelo nome, ou digite o número (plan_id).' : 'Não consegui ler os nomes dos testes no painel. Digite o número (plan_id), ex.: 5 ou 6.'}>
            <input value={f.planId} onChange={set('planId')} inputMode="numeric" pattern="[0-9]+" maxLength={9} required disabled={!plans} /></Field>)}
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
      {dead && <p className="muted tg-note">No Deadpool, quem decide a duração e as telas é o teste escolhido. O cliente recebe a hora em que o painel diz que o teste acaba.</p>}
      <label className="tg-switch"><input type="checkbox" checked={f.enabled} onChange={set('enabled')} /> Gerador ligado</label>

      <p className="muted tg-note">A renovação do cliente fica no painel deste DNS, em <b>Painéis</b>.</p>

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
