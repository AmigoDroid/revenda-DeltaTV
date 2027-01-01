import { useEffect, useRef, useState } from 'react';
import { rp } from '../api.js';
import { Icon } from '../icons.jsx';
import { Callout, Field, LoadError, Secret, useLoad, useUi } from '../ui.jsx';
import PanelDns from './PanelDns.jsx';
import PanelRenewTest, { PERIODS } from './PanelRenewTest.jsx';
import { forgetStats, PanelStats, rememberStats } from './PanelStats.jsx';
import { ExtraPay, day, isLocked } from './PanelExtra.jsx';
import PanelIcon from './PanelIcon.jsx';
import PanelIntegration from './PanelIntegration.jsx';
import { useFeature } from '../features.jsx';
import PanelTypes, { shortLabel } from './PanelTypes.jsx';

// Sugestões para o “Painel por API”; a revenda pode digitar outro.
const PANEL_NAMES = ['Sigma', 'kOffice', 'PlayFast', 'Warez', 'GOAT', 'Club', 'Streaming Pro', 'XUI.one'];
const PLACEHOLDER = {
  xui: 'http://painel.com:8080/CodigoDeAcesso/', xtream: 'http://painel.com:25500', sigma: 'https://seupainel.sigmab.pro', sigma_login: 'https://seupainel.sigmab.pro', painel_api: 'https://sua-api.com/deltatv',
  chatbot: 'https://painel.com/api/…/renovar', client_api: 'https://painel.com/api', activation: 'https://painel.com/api/api.php',
  neey: 'https://painel.neeyimports.sbs', deadpool: 'https://deadpool.sbs', login: 'https://painel.exemplo.com',
  custom: 'https://painel.com/api/renovar?user={username}&meses={months}&token=SEU_TOKEN',
};

export async function removePanel(form, panel) {
  const ok = await form({
    title: `Remover o painel ${panel.name}?`, submit: 'Sim, remover', cancel: 'Não', danger: true,
    text: `O DeltaTV esquece o acesso e para de renovar sozinho os clientes deste painel.${panel.dns.length ? ` ${panel.dns.length === 1 ? 'O DNS dele continua' : `Os ${panel.dns.length} DNS dele continuam`} no DeltaTV, sem painel.` : ''} Nada muda no painel IPTV nem nas TVs.${['active', 'late'].includes(panel.billing?.state) ? ` Ele vale até ${day(panel.billing.until)}, e o que foi pago não volta nem passa para outro painel.` : ''}`,
    onSubmit: () => rp(`/panels/${panel.id}`, { method: 'DELETE' }),
  });
  if (ok) window.dispatchEvent(new Event('panel-config'));
  return ok;
}

/** Só faz falta quando há mais de um pacote do mesmo período: o DeltaTV já repete o pacote atual do cliente. */
function SigmaPackages({ panel, value, onChange }) {
  const load = useLoad(() => rp(`/panels/${panel.id}/packages`), [panel.id], { live: false });
  const list = load.data?.packages || [];
  return (
    <details className="pf-more"><summary>Qual pacote usar ao renovar ou recriar (opcional)</summary>
      <p className="muted tg-note">O DeltaTV renova no pacote que o cliente já tem. Escolha aqui para quando ele pagar um período diferente, ou quando a lista dele foi apagada do painel e o DeltaTV precisar criar outra.</p>
      {load.error ? <LoadError load={load} /> : <div className="tg-grid">
        {PERIODS.map(([m, label]) => <Field key={m} label={label}><select value={value[m] || ''} disabled={!load.data} onChange={(e) => onChange({ ...value, [m]: e.target.value })}>
          <option value="">Automático</option>{list.filter((p) => p.months === m).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>)}
      </div>}
    </details>
  );
}

/** Streaming Pro e Activation: o pacote usado se a lista do cliente foi apagada do painel e ele pagar. */
function NewPackage({ panel, value, onChange }) {
  const load = useLoad(() => rp(`/panels/${panel.id}/packages`), [panel.id], { live: false });
  const list = load.data?.packages || [];
  return (
    <details className="pf-more"><summary>Pacote para recriar lista apagada (opcional)</summary>
      <p className="muted tg-note">Se você apagar a lista de um cliente no painel e ele pagar depois, o DeltaTV cria outra neste pacote e põe na TV dele. Sem escolher, ele chama você para finalizar{panel.type === 'activation' ? '' : ', a não ser que o cliente ainda esteja na lixeira do painel'}.</p>
      {load.error ? <LoadError load={load} /> : <Field label="Pacote"><select value={value} disabled={!load.data} onChange={(e) => onChange(e.target.value)}>
        <option value="">Chamar a revenda</option>{value && !list.some((p) => p.id === value) && <option value={value}>{value}</option>}{list.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>}
    </details>
  );
}

/** O Sigma não deixou entrar só com usuário e senha: mostra o outro caminho, sem perder o endereço digitado. */
const NEEDS_TOKEN = ['PANEL_CAPTCHA', 'PANEL_TWO_FACTOR'];
const TokenSteps = ({ url }) => (
  <Callout icon="info"><b>Como pegar o token, uma vez só</b>
    <ol className="pf-token">
      <li>{/^https:\/\/\S+$/i.test(url) ? <a href={url} target="_blank" rel="noreferrer">Abra o seu Sigma</a> : 'Abra o seu Sigma'} e entre normalmente.</li>
      <li>No menu, vá em <b>Integrações</b> e depois em <b>API de Revenda</b>.</li>
      <li>Crie um token e marque as permissões da lista abaixo.</li>
      <li>Copie o token e cole aqui. Ele só aparece uma vez no Sigma.</li>
    </ol></Callout>
);

const Steps = ({ at }) => (
  <ol className="pf-steps" aria-label={`Passo ${at} de 3`}>
    {['Painel', 'Acesso', 'Pronto'].map((label, i) => <li key={label} className={i + 1 < at ? 'is-done' : i + 1 === at ? 'is-on' : ''} aria-current={i + 1 === at ? 'step' : undefined}><i>{i + 1 < at ? <Icon name="check" className="icon--xs" /> : i + 1}</i>{label}</li>)}
  </ol>
);

/**
 * Adicionar um painel IPTV em três passos (qual é, o acesso, pronto) ou editar um que já existe. O acesso é digitado uma vez só;
 * endereços e chaves ficam cifrados no servidor e não voltam. Quando o Pix do cliente é pago, o DeltaTV renova a linha dele aqui.
 */
export default function PanelForm({ panel, extra, types, dns, panels, startDns = [], close, onSaved, onAddDns, onSigma }) {
  const { toast, form } = useUi();
  const [step, setStep] = useState(panel ? 'access' : 'type');
  const [saved, setSaved] = useState(panel || null);
  const [name, setName] = useState(panel?.name || '');
  const [picked, setPicked] = useState(() => new Set(panel ? panel.dns.map((d) => d.id) : startDns));
  const [added, setAdded] = useState([]); // DNS cadastrados aqui mesmo, sem sair da tela
  const [login, setLogin] = useState(null);
  const [ownUrl, setOwnUrl] = useState(false); // tipo com endereço pronto: mostra o campo só se a revenda quiser outro
  const [f, setF] = useState({ type: panel?.type || '', url: '', apiKey: '', secret: '', headers: '', userId: panel?.userId || '',
    method: panel?.method || '', message: panel?.message || '', body: panel?.body || '', panelName: panel?.panelName || '', panelUrl: panel?.panelUrl || '', bouquets: panel?.bouquets || '', newPackage: panel?.newPackage || '', packages: panel?.packages || {} });
  const [busy, setBusy] = useState(false);
  const canTest = useFeature('teste-integracao'); const [failed, setFailed] = useState(null); // acesso recusado, para o relatório
  const [error, setError] = useState('');
  const canBrowse = useFeature('integracao-sigma'); const [blocked, setBlocked] = useState(false); // o Sigma barrou a VPS: o caminho é o navegador do computador
  const [needToken, setNeedToken] = useState(false); // o Sigma pediu captcha ou código no login
  const [guide, setGuide] = useState(false); // veio do login recusado: mostra o passo a passo do token
  const top = useRef(null); const problem = useRef(null);
  useEffect(() => { if (needToken) problem.current?.scrollIntoView?.({ block: 'center' }); }, [needToken]); // o botão do token não fica atrás do rodapé
  useEffect(() => { if (guide) top.current?.scrollIntoView?.({ block: 'start' }); }, [guide]);
  useEffect(() => { top.current?.scrollIntoView?.({ block: 'start' }); }, [step]);
  const def = types?.[f.type];
  const has = (k) => !!def?.fields.includes(k);
  const kept = saved?.type === f.type ? saved.saved || {} : {};
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  // `dns` é a lista de quando a tela abriu: soma os que entraram depois.
  const shownDns = [...new Map([...(saved?.dns || []), ...added, ...dns].map((d) => [d.id, d])).values()];
  const ownerOf = (id) => panels.find((p) => p.id !== saved?.id && p.dns.some((d) => d.id === id));
  const keep = (k) => (kept[k] ? 'Já salvo. Deixe em branco para manter.' : undefined);
  const pick = (type) => { setFailed(null); setF((s) => ({ ...s, type })); setLogin(null); setError(''); setOwnUrl(false); setNeedToken(false); setGuide(false); setStep('access'); };
  const useToken = () => { setFailed(null); setF((s) => ({ ...s, type: 'sigma', apiKey: '', userId: '' })); setError(''); setLogin(null); setNeedToken(false); setGuide(true); };
  const goSigma = () => { close(); onSigma?.(); }; // "Sigma" no seletor: fecha o drawer e abre o cadastro do painel Sigma

  // Cadastra um DNS novo e já deixa marcado. Ele entra no painel junto com os outros, ao salvar.
  const newDns = async () => {
    let made;
    if (await form({
      title: 'Novo DNS', submit: 'Cadastrar',
      fields: [{ name: 'name', label: 'Nome', required: true, minLength: 2, maxLength: 120, placeholder: 'Servidor 1' }, { name: 'baseUrl', label: 'Endereço (DNS)', required: true, maxLength: 500, placeholder: 'http://servidor.com:8080' }],
      onSubmit: async (v) => { const body = { name: v.name.trim(), baseUrl: v.baseUrl.trim() }; made = { ...body, ...(await rp('/providers', { method: 'POST', body })) }; },
    })) {
      setAdded((s) => [...s, { id: made.id, name: made.name, baseUrl: made.baseUrl }]); setPicked((s) => new Set([...s, made.id]));
      onSaved?.();
    }
  };

  // Confere o acesso na hora, sem mudar nada no painel.
  const tryLogin = async (id) => {
    try { const r = await rp(`/panels/${id}/check`, { method: 'POST', body: { fresh: true } }); rememberStats(id, r); return r; } catch (ex) { forgetStats(id); return { ok: false, reason: ex.message }; }
  };
  const save = async (e) => {
    e.preventDefault(); setError(''); setBlocked(false); setNeedToken(false); setFailed(null); let sent = null; setLogin(null); setBusy(true);
    try {
      const body = { type: f.type };
      for (const k of ['url', 'apiKey', 'secret', 'headers']) if (has(k) && f[k].trim()) body[k] = f[k].trim();
      for (const k of ['userId', 'method', 'message', 'body', 'panelName', 'panelUrl', 'bouquets', 'newPackage']) if (has(k)) body[k] = f[k];
      if (has('packages')) body.packages = Object.fromEntries(PERIODS.map(([m]) => [m, String(f.packages[m] || '').trim()]));
      sent = body;
      const next = await rp(saved ? `/panels/${saved.id}` : '/panels', { method: saved ? 'PATCH' : 'POST', body: { name: name.trim() || shortLabel(def).slice(0, 60), config: body, providerIds: [...picked] } });
      setSaved(next); setName(next.name); setF((s) => ({ ...s, url: '', apiKey: '', secret: '', headers: '' }));
      onSaved?.(); window.dispatchEvent(new Event('panel-config'));
      const check = next.check || (next.caps?.check && !isLocked(next) ? await tryLogin(next.id) : null);
      setLogin(check);
      if (!panel && (!check || check.ok)) setStep('done'); else if (check?.ok !== false) toast('Painel salvo.');
    } catch (ex) { setError(ex.message); setBlocked(f.type === 'sigma_login' && ex.code === 'PANEL_BLOCKED'); setNeedToken(f.type === 'sigma_login' && NEEDS_TOKEN.includes(ex.code)); if (canTest && def.caps?.check && sent && /^(PANEL_|RENEW_(LOGIN|PANEL))/.test(ex.code || '')) setFailed(sent); } finally { setBusy(false); }
  };
  const remove = async () => { if (await removePanel(form, saved)) { toast('Painel removido.'); onSaved?.(); close(); } };
  // Os DNS que entraram agora também ficam marcados, para o próximo Salvar não tirá-los.
  const refresh = async () => {
    const fresh = (await rp('/panels')).panels.find((p) => p.id === saved.id);
    if (fresh) { setSaved(fresh); setPicked((s) => new Set([...s, ...fresh.dns.map((d) => d.id)])); }
    onSaved?.();
  };

  if (step === 'type') return <div className="pf" ref={top}>{!panel && <Steps at={1} />}<PanelTypes types={types} value={f.type} onPick={pick} onBrowser={onSigma ? goSigma : undefined} /></div>;

  if (step === 'done' && isLocked(saved)) return (
    <div className="pf" ref={top}>
      <Steps at={3} />
      <div className="pf-done" role="status">
        <span className="pf-done-icon"><PanelIcon type={saved.type} size={72} /></span>
        <h3>{saved.name} foi cadastrado</h3>
        <p>Falta o pagamento do painel extra. Assim que ele for confirmado, o painel é liberado.</p>
      </div>
      {extra && <ExtraPay panel={saved} extra={extra} onPaid={() => { refresh(); window.dispatchEvent(new Event('panel-config')); }} />}
      <div className="pf-foot"><button type="button" className="btn" onClick={close}>Pagar depois</button></div>
    </div>
  );

  if (step === 'done') return (
    <div className="pf" ref={top}>
      <Steps at={3} />
      <div className="pf-done" role="status">
        <span className="pf-done-icon"><PanelIcon type={saved.type} size={72} /><i><Icon name="check" className="icon--sm" /></i></span>
        <h3>{saved.name} {login?.ok ? 'está conectado' : 'foi adicionado'}</h3>
        <p>{login?.ok ? 'O acesso entrou certo. ' : ''}{saved.dns.length ? 'Quando um cliente deste painel pagar o Pix, o DeltaTV renova sozinho.' : 'Falta pôr um DNS neste painel, para o DeltaTV saber quais clientes renovar.'}</p>
      </div>
      {login?.ok && <PanelStats stats={login} />}
      {saved.caps?.domains ? <PanelDns panel={saved} onAdd={(preset) => onAddDns(saved, preset)} onChanged={refresh} />
        : !saved.dns.length && <button type="button" className="pn-add" onClick={async () => { if (await onAddDns(saved)) refresh(); }}><Icon name="plus" className="icon--sm" />Adicionar DNS neste painel</button>}
      {saved.dns.length > 0 && <details className="pf-more"><summary>Testar a renovação com um cliente</summary><PanelRenewTest panel={saved} /></details>}
      <div className="pf-foot">
        <button type="button" className="btn ghost" onClick={() => setStep('access')}>Editar</button>
        <a className="btn" href={`#/clientes-painel/${saved.id}`} onClick={close}><Icon name="users" className="icon--sm" />Ver clientes</a>
        <button type="button" className="btn primary" onClick={close}>Concluir</button>
      </div>
    </div>
  );

  const urlField = has('url') && (def.defaultUrl && !ownUrl && !kept.url
    ? <p className="pf-fixed"><Icon name="link" className="icon--sm" /><span>{def.defaultUrl.replace(/^https?:\/\//, '')}</span><button type="button" className="cl-link" onClick={() => setOwnUrl(true)}>Usar outro endereço</button></p>
    : <Field label={def.labels.url.replace(/ \(só se mudar\)$/, '')} icon="link" hint={kept.url ? `Salvo: ${saved.host}. Deixe em branco para manter.` : undefined}>
        <input value={f.url} onChange={set('url')} placeholder={PLACEHOLDER[f.type]} required={!kept.url && !def.defaultUrl} spellCheck={false} autoCapitalize="none" maxLength={1000} /></Field>);
  const lateDns = !panel && def.caps?.domains && !startDns.length; // o painel informa os DNS dele depois de conectar
  const dnsList = (
    <div className="pn-pick">
      {!shownDns.length && <p className="muted tg-note">Você ainda não tem DNS. Cadastre aqui, ou logo depois de conectar.</p>}
      {shownDns.map((d) => {
        const other = ownerOf(d.id);
        return <label key={d.id} className={picked.has(d.id) ? 'is-on' : ''}><input type="checkbox" checked={picked.has(d.id)} onChange={() => setPicked((s) => { const n = new Set(s); if (n.has(d.id)) n.delete(d.id); else n.add(d.id); return n; })} />
          <span><b>{d.name}</b><small>{other ? `Hoje está em ${other.name}` : d.baseUrl}</small></span></label>;
      })}
      <button type="button" className="pn-add" onClick={newDns} disabled={busy}><Icon name="plus" className="icon--sm" />Cadastrar novo DNS</button>
    </div>
  );

  return (
    <div className="pf" ref={top}>
      {!panel && <Steps at={2} />}
      <div className="pf-chosen"><PanelIcon type={f.type} /><b>{shortLabel(def)}</b>
        <button type="button" className="btn small" onClick={() => setStep('type')} disabled={busy}>Trocar</button><p>{def.help}</p></div>
      <form id="panel-form" className="pf-form tg" onSubmit={save} autoComplete="off">
        {guide && f.type === 'sigma' && <TokenSteps url={f.url.trim()} />}
        {urlField}
        {has('panelName') && <Field label={def.labels.panelName} icon="layers" hint="Escolha ou digite. A API usa este nome para saber em qual sistema entrar."><input list="pf-panel-names" value={f.panelName} onChange={set('panelName')} placeholder="Sigma" required spellCheck={false} autoComplete="off" maxLength={40} /><datalist id="pf-panel-names">{PANEL_NAMES.map((n) => <option key={n} value={n} />)}</datalist></Field>}
        {has('panelUrl') && <Field label={def.labels.panelUrl} icon="server" hint="Com o caminho, se tiver. Ex.: http://painel.com:8080/AbCdEf"><input value={f.panelUrl} onChange={set('panelUrl')} placeholder="https://seupainel.com" required spellCheck={false} autoCapitalize="none" maxLength={300} /></Field>}
        {has('userId') && <Field label={def.labels.userId} icon="user"><input value={f.userId} onChange={set('userId')} required spellCheck={false} autoCapitalize="none" autoComplete="off" maxLength={80} /></Field>}
        {has('apiKey') && <Secret label={def.labels.apiKey} hint={keep('apiKey')} icon={['neey', 'login', 'deadpool', 'sigma_login'].includes(f.type) ? 'lock' : 'key-round'} value={f.apiKey} onChange={set('apiKey')} required={!kept.apiKey && !has('panelUrl')} />}
        {has('secret') && <Secret label={def.labels.secret} hint={keep('secret')} value={f.secret} onChange={set('secret')} required={!kept.secret} />}
        {f.type === 'login' && (f.url ? /^http:/i.test(f.url.trim()) : saved?.insecure) && <Callout>Este endereço usa http, sem cadeado: a sua senha do painel vai sem proteção pela internet. Se o painel abrir com https://, use esse.</Callout>}
        {has('bouquets') && <Field label={def.labels.bouquets} hint="Ex.: 1, 2, 5. São os canais que um cliente criado por aqui recebe."><input value={f.bouquets} onChange={set('bouquets')} spellCheck={false} maxLength={300} /></Field>}
        {f.type === 'sigma' && !saved?.legacy && <details className="pf-more" open={guide || undefined}><summary>Permissões do token</summary>
          <p className="muted tg-note">Ao criar o token no Sigma, marque estas. Deixe <b>sem restrição de IP</b>, ou libere só o IP da VPS do DeltaTV.</p>
          <ul className="pf-scopes">{def.scopes.map(([k, what]) => <li key={k}><code>{k}</code><span>{what}</span></li>)}</ul></details>}
        {f.type === 'sigma' && saved?.legacy && <Callout icon="info">Este painel ainda usa o token de integração antigo, que só renova. Cole aqui um token da <b>API de Revenda</b> para também ver, criar e editar os clientes.</Callout>}
        {has('packages') && ['sigma', 'sigma_login', 'painel_api'].includes(f.type) && saved?.type === f.type && !saved.legacy && <SigmaPackages panel={saved} value={f.packages} onChange={(packages) => setF((s) => ({ ...s, packages }))} />}
        {has('packages') && (!['sigma', 'sigma_login', 'painel_api'].includes(f.type) || saved?.legacy) && (
          <fieldset className="pf-group">
            <legend>Pacote de cada período{def.packagesRequired || saved?.legacy ? '' : ' (opcional)'}</legend>
            <div className="tg-grid">
              {PERIODS.map(([m, label]) => <Field key={m} label={label}>
                <input value={f.packages[m] || ''} onChange={(e) => setF((s) => ({ ...s, packages: { ...s.packages, [m]: e.target.value } }))} placeholder="ID do pacote" spellCheck={false} maxLength={60} /></Field>)}
            </div>
            {def.packagesRequired && <p className="muted tg-note">Período sem pacote não é renovado sozinho: você recebe o aviso para renovar à mão.</p>}
          </fieldset>
        )}
        {has('newPackage') && saved?.type === f.type && <NewPackage panel={saved} value={f.newPackage} onChange={(newPackage) => setF((s) => ({ ...s, newPackage }))} />}
        {has('message') && <Field label="Mensagem enviada ao painel (opcional)" hint="Padrão: renovar {username} {months}"><input value={f.message} onChange={set('message')} placeholder="renovar {username} {months}" maxLength={200} /></Field>}
        {has('method') && <Field label="Como chamar"><select value={f.method} onChange={set('method')}><option value="">Automático (recomendado)</option><option>GET</option><option>POST</option>{f.type === 'custom' && <><option>PUT</option><option>PATCH</option></>}</select></Field>}
        {has('body') && <Field label="Corpo (opcional)" hint={'Ex.: {"username": "{username}", "months": {months}}'}><textarea rows={2} value={f.body} onChange={set('body')} spellCheck={false} /></Field>}
        {has('headers') && <Field label="Cabeçalhos em JSON (opcional)" hint={keep('headers') || 'Ex.: {"Authorization": "Bearer SEU_TOKEN"}'}><textarea rows={2} value={f.headers} onChange={set('headers')} spellCheck={false} /></Field>}
        <Field label="Nome na sua lista (opcional)" icon="tag"><input value={name} onChange={(e) => setName(e.target.value)} placeholder={shortLabel(def)} minLength={2} maxLength={60} /></Field>

        {lateDns ? <details className="pf-more"><summary>Escolher ou cadastrar os DNS agora (opcional)</summary><p className="muted tg-note">Ao conectar, o painel informa os DNS dele, e os que você já tem entram sozinhos.</p>{dnsList}</details>
          : <fieldset className="pf-group"><legend>DNS deste painel</legend>{dnsList}</fieldset>}

        {error && <div className="tg-check bad" role="alert" ref={problem}><b><Icon name="circle-alert" />{error}</b>{needToken && <><span>Dá para ligar pelo token, que você cria uma vez no seu Sigma. A próxima tela mostra onde.</span><button type="button" className="btn small" onClick={useToken}>Ligar pelo token</button></>}{blocked && canBrowse && <><span>Dá para usar o Sigma direto deste navegador, pela sua internet, com o mesmo usuário e senha.</span><a className="btn small" href="#/sigma-navegador" onClick={close}>Abrir Sigma no navegador</a></>}</div>}
        {failed && <details className="pf-more"><summary>Gerar relatório para o suporte</summary><PanelIntegration config={failed} label={def.label} /></details>}
        {busy && f.type === 'sigma_login' && <Callout icon="info">Entrando no seu Sigma. Isso pode levar até 1 minuto: não feche esta tela.</Callout>}
        {login && <div className={`tg-check ${login.ok ? 'ok' : 'bad'}`} role="status"><b><Icon name={login.ok ? 'circle-check' : 'circle-alert'} />{login.ok ? ['Acesso certo', login.clients != null && `${login.clients} cliente${login.clients === 1 ? '' : 's'} no painel`].filter(Boolean).join(' · ') : login.reason}</b>
          {!login.ok && <span>O painel ficou salvo, mas ainda não funciona. Corrija e tente de novo.</span>}</div>}
      </form>
      {/* Fora do formulário: Enter no teste não salva o painel. */}
      {panel && saved.dns.length > 0 && <PanelRenewTest panel={saved} />}
      <div className="pf-foot">
        {saved ? <button className="btn ghost danger" type="button" onClick={remove} disabled={busy}>Remover</button>
          : <button type="button" className="btn ghost" onClick={() => setStep('type')} disabled={busy}><Icon name="chevron-left" className="icon--sm" />Voltar</button>}
        <button className="btn primary" type="submit" form="panel-form" disabled={busy}>{busy ? (def.caps?.check ? 'Conectando…' : 'Salvando…') : panel ? 'Salvar' : 'Conectar painel'}</button>
      </div>
    </div>
  );
}
