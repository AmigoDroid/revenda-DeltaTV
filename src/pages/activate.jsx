import { useEffect, useState } from 'react';
import { Icon } from '../icons.jsx';
import { rp } from '../api.js';
import { useFeature } from '../features.jsx';
import { savedLink } from '../sigma-direct.js';
import { CAPS as SIGMA, sigmaAsk } from '../sigma-panel.js';
import { Callout, Field, LoadError, Tabs, notifyChanged, useLoad, useUi } from '../ui.jsx';
import MacScan from './MacScan.jsx';
import SigmaEnter from './SigmaEnter.jsx';

/**
 * Ativar dispositivo (gaveta lateral): o cliente entra com o código do seu DNS + usuário e senha dele.
 * `mac` preenchido (botão da linha do aparelho) trava o campo do MAC. Não gasta crédito.
 */
function ActivateForm({ close, mac: fixedMac = '', client = null, linkTo = null }) {
  const { toast } = useUi(); const hasSigma = useFeature('integracao-sigma');
  const load = useLoad(async () => {
    const [providers, codes, trial, iptv, sigma] = await Promise.all([rp('/providers'), rp('/codes'), rp('/trial-generators').catch(() => null), rp('/panels').catch(() => null), hasSigma ? rp('/panels/integracao-sigma').catch(() => null) : null]);
    const names = new Map(providers.data.map((p) => [p.id, p.name]));
    const live = codes.data.filter((c) => c.status !== 'revoked' && !c.revokedAt && names.has(c.providerId));
    // Teste grátis: só DNS com gerador ligado e com código.
    const gens = (trial?.generators || []).filter((g) => g.enabled && live.some((c) => c.providerId === g.providerId))
      .map((g) => ({ providerId: g.providerId, hours: g.hours, name: names.get(g.providerId) }));
    // Cliente novo criado no painel IPTV: só DNS que está num painel que permite criar e tem código.
    const makers = (iptv?.panels || []).filter((p) => p.caps?.create).flatMap((p) => p.dns.filter((d) => live.some((c) => c.providerId === d.id))
      .map((d) => ({ panelId: p.id, caps: p.caps, providerId: d.id, name: `${p.name} · ${d.name}` })));
    // Painel Sigma: quem cria é esta página, então precisa ter entrado nele (a própria gaveta oferece).
    for (const p of (sigma?.panels || []).filter((x) => x.status === 'ativo')) {
      const ask = sigmaAsk(p.id);
      for (const d of p.dns.filter((x) => live.some((c) => c.providerId === x.id))) makers.push({ panelId: p.id, caps: SIGMA, providerId: d.id, name: `${p.name} · ${d.name}`, ask, sigma: p });
    }
    return { makers, codes: live.map((c) => [c.code, `${names.get(c.providerId)} (código ${c.code})`]), gens };
  });
  const [f, setF] = useState({
    mac: fixedMac, code: '', username: '', password: '',
    name: client?.clientId ? client.name || '' : '', phone: client?.phone || '', dueDate: client?.dueDate?.slice(0, 10) || '',
    price: client?.priceCents != null ? (client.priceCents / 100).toFixed(2) : '',
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // Cliente: novo (nome etc.) ou um que já existe (a TV entra como mais um aparelho dele).
  const [owner, setOwner] = useState(linkTo ? 'existing' : 'new');
  const [picked, setPicked] = useState(linkTo);
  const [same, setSame] = useState(''); // id da ativação de outra TV do cliente cujo acesso será copiado
  const tvsOf = (c) => (c?.devices?.length ? c.devices : c ? [{ clientId: c.clientId, mac: c.mac, device: c.device }] : []);
  const accesses = tvsOf(picked).filter((t) => t.device?.status === 'active' && t.device?.username);
  const bind = (k) => ({ value: f[k], onChange: (e) => setF((s) => ({ ...s, [k]: e.target.value })) });
  const codes = load.data?.codes || [];
  const gens = load.data?.gens || [];
  const makers = fixedMac || linkTo ? [] : load.data?.makers || [];
  const [tab, setTab] = useState(null);
  const mode = tab || (gens.length && !fixedMac && !linkTo ? 'trial' : 'manual');
  const [trialDns, setTrialDns] = useState('');
  const [done, setDone] = useState(null);
  const gen = gens.find((g) => g.providerId === trialDns) || gens[0];

  const trial = async (e) => {
    e.preventDefault(); setError(''); setBusy(true);
    try {
      const body = { mac: f.mac.trim(), providerId: gen.providerId };
      if (f.name.trim()) body.client = { name: f.name.trim(), phone: f.phone.trim() || null };
      const r = await rp('/mac/trial', { method: 'POST', body });
      if (r?.clientError) toast(`TV ativada, mas o cliente não foi salvo: ${r.clientError}`, 'bad');
      setDone(r); notifyChanged();
    } catch (ex) { setError(ex.message); setUsed(ex.code === 'TRIAL_ALREADY_USED'); } finally { setBusy(false); }
  };
  // "Esta TV já ganhou teste": apaga o teste anterior desta TV e gera de novo.
  const [used, setUsed] = useState(false);
  const clearAndRetry = async (e) => {
    setBusy(true); setError('');
    try { await rp('/trials/delete', { method: 'POST', body: { mac: f.mac.trim() } }); setUsed(false); }
    catch (ex) { setError(ex.message); setBusy(false); return; }
    setBusy(false);
    await trial(e);
  };

  const submit = async (e) => {
    e.preventDefault(); setError(''); setBusy(true);
    try {
      const body = { mac: f.mac.trim() };
      if (owner === 'existing' && same) body.sameAs = same;
      else body.configuration = { mode: 'partner', confirm: true, code: f.code || codes[0][0], username: f.username.trim(), password: f.password };
      if (owner === 'existing') {
        if (!picked) throw new Error('Escolha o cliente.');
        body.linkClientId = picked.clientId;
      // Cadastra o cliente no mesmo passo (se o nome foi preenchido).
      } else if (f.name.trim()) body.client = { name: f.name.trim(), phone: f.phone.trim() || null, dueDate: f.dueDate || null, priceCents: f.price === '' ? null : Math.round(Number(f.price) * 100) };
      const r = await rp('/mac/configure', { method: 'POST', body });
      if (r?.clientError) toast(`TV ativada, mas o cliente não foi salvo: ${r.clientError}`, 'bad');
      else toast(body.linkClientId ? `TV ativada e vinculada a ${picked.name}.` : body.client ? 'TV ativada e cliente cadastrado.' : 'Aparelho ativado.');
      close(); notifyChanged();
    } catch (ex) { setError(ex.message); setBusy(false); }
  };

  // Cliente existente: só liga o MAC ao cliente (a lista pode ser mandada depois)
  const linkOnly = async () => {
    setError(''); setBusy(true);
    try {
      await rp(`/clients/${picked.clientId}/devices`, { method: 'POST', body: { mac: f.mac.trim() } });
      toast(`TV ${f.mac.trim().toUpperCase()} vinculada a ${picked.name}.`); close(); notifyChanged();
    } catch (ex) { setError(ex.message); setBusy(false); }
  };
  if (load.error) return <LoadError load={load} />;
  if (done) return (
    <div className="trial-done">
      <Icon name="circle-check" className="icon--xl" />
      <h3>Teste liberado na TV!</h3>
      <p>Usuário <b className="mono">{done.username}</b> no DNS <b>{done.provider}</b>, por {done.hours} hora{done.hours > 1 ? 's' : ''} (até {new Date(done.endsAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}).</p>
      <p className="muted">Se o app estiver aberto, a TV carrega os canais em alguns segundos.</p>
      <div className="btn-row"><button type="button" className="btn" onClick={() => { setDone(null); setF((s) => ({ ...s, mac: '', name: '', phone: '' })); }}>Gerar outro</button><button type="button" className="btn primary" onClick={close}>Fechar</button></div>
    </div>
  );
  if (load.data && !codes.length) return (
    <div className="stack">
      <Callout>Primeiro cadastre um DNS e crie o código dele.</Callout>
      <a className="btn primary" href="#/codigos" onClick={close}><Icon name="server" />Ir para DNS e códigos</a>
    </div>
  );
  const macField = <>
    <Field label="MAC da TV" icon="tv"><input required placeholder="AA:BB:CC:DD:EE:FF" readOnly={!!fixedMac} spellCheck={false} {...bind('mac')} /></Field>
    {!fixedMac && <MacScan onMac={(mac) => setF((s) => ({ ...s, mac }))} />}
  </>;
  const tabs = gens.length || makers.length ? <><Tabs tabs={[...(gens.length ? [['trial', 'Teste grátis']] : []), ...(makers.length ? [['create', 'Criar no painel']] : []), ['manual', 'Usuário e senha']]} value={mode} onChange={(k) => { setTab(k); setError(''); }} /><div style={{ height: 14 }} /></> : null;
  if (mode === 'create' && makers.length) return <PanelClient makers={makers} f={f} bind={bind} tabs={tabs} macField={macField} close={close} />;
  if (mode === 'trial' && gens.length) return (
    <form onSubmit={trial} autoComplete="off">
      {tabs}
      <p className="muted" style={{ margin: '0 0 12px' }}>Leia o QR code e toque em <b>Gerar teste</b>: o painel cria o usuário e a senha e a TV já abre com os canais.</p>
      {macField}
      {gens.length > 1 && <Field label="Servidor do teste" icon="server"><select value={gen.providerId} onChange={(e) => setTrialDns(e.target.value)}>{gens.map((g) => <option key={g.providerId} value={g.providerId}>{g.name} — {g.hours} h</option>)}</select></Field>}
      <Field label="Nome do cliente (opcional)" hint="Preencha para o teste já entrar na sua lista de clientes." icon="user"><input autoComplete="off" maxLength={120} {...bind('name')} /></Field>
      {f.name.trim() && <Field label="WhatsApp do cliente" icon="phone"><input type="tel" autoComplete="off" maxLength={30} {...bind('phone')} /></Field>}
      {error && <p className="error" role="alert" style={{ marginTop: 12 }}>{error}</p>}
      {used && <button type="button" className="btn" style={{ marginTop: 8 }} disabled={busy} onClick={clearAndRetry}><Icon name="trash-2" />Apagar o teste anterior desta TV e gerar de novo</button>}
      <div className="drawer-foot" style={{ justifyContent: 'flex-end' }}>
        <button className="btn ghost" type="button" onClick={close}>Cancelar</button>
        <button className="btn primary" type="submit" disabled={busy || !f.mac.trim()}><Icon name="zap" />{busy ? 'Gerando teste…' : `Gerar teste de ${gen.hours} h`}</button>
      </div>
    </form>
  );
  return (
    <form onSubmit={submit} autoComplete="off">
      {tabs}
      {macField}
      {!fixedMac && <div className="act-owner" role="radiogroup" aria-label="Cliente">
        <button type="button" role="radio" aria-checked={owner === 'new'} className={owner === 'new' ? 'is-on' : ''} onClick={() => { setOwner('new'); setSame(''); }}><Icon name="user" className="icon--sm" />Cliente novo</button>
        <button type="button" role="radio" aria-checked={owner === 'existing'} className={owner === 'existing' ? 'is-on' : ''} onClick={() => setOwner('existing')}><Icon name="users" className="icon--sm" />Já é cliente (mais uma TV)</button>
      </div>}
      {owner === 'existing' ? <>
        <ClientPicker value={picked} onPick={(c) => { setPicked(c); setSame(''); }} />
        {picked && <div className="act-access">
          <span className="act-access-title">Acesso desta TV</span>
          {accesses.map((t) => (
            <label key={t.device.id} className={`act-radio${same === t.device.id ? ' is-on' : ''}`}>
              <input type="radio" name="same" checked={same === t.device.id} onChange={() => setSame(t.device.id)} />
              <span>Mesmo usuário da TV <b className="mono">{t.mac}</b><small>{t.device.provider || 'Servidor'} · usuário <span className="mono">{t.device.username}</span></small></span>
            </label>
          ))}
          <label className={`act-radio${!same ? ' is-on' : ''}`}>
            <input type="radio" name="same" checked={!same} onChange={() => setSame('')} />
            <span>Outro usuário e senha<small>Um acesso só para esta TV</small></span>
          </label>
        </div>}
      </> : <>
        <Field label="Nome do cliente" hint="Preencha para já cadastrar o cliente junto com a TV." icon="user"><input autoComplete="off" maxLength={120} {...bind('name')} /></Field>
        {f.name.trim() && <>
          <Field label="WhatsApp do cliente" icon="phone"><input type="tel" autoComplete="off" maxLength={30} {...bind('phone')} /></Field>
          <Field label="Vencimento"><input type="date" {...bind('dueDate')} /></Field>
          <Field label="Valor mensal (R$)"><input type="number" min="0" step="0.01" {...bind('price')} /></Field>
        </>}
      </>}
      {!(owner === 'existing' && same) && <>
        <Field label="Servidor" icon="key-round"><select {...bind('code')}>{codes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Field>
        <Field label="Usuário do cliente (login do servidor)" icon="user"><input required autoComplete="off" spellCheck={false} {...bind('username')} /></Field>
        <Field label="Senha do cliente" icon="lock"><input type="password" required autoComplete="new-password" {...bind('password')} /></Field>
      </>}
      {error && <p className="error" role="alert" style={{ marginTop: 12 }}>{error}</p>}
      <div className="drawer-foot" style={{ justifyContent: 'flex-end' }}>
        <button className="btn ghost" type="button" onClick={close}>Cancelar</button>
        {owner === 'existing' && picked && <button className="btn" type="button" disabled={busy || f.mac.trim().length < 12} onClick={linkOnly} title="Liga o MAC ao cliente sem mandar a lista agora">Só vincular</button>}
        <button className="btn primary" type="submit" disabled={busy || !codes.length || (owner === 'existing' && !picked)}><Icon name="upload" />{busy ? 'Ativando…' : 'Ativar'}</button>
      </div>
    </form>
  );
}

const PERIODS = [[1, '1 mês'], [2, '2 meses'], [3, '3 meses'], [6, '6 meses'], [12, '12 meses']];
/** O mesmo cadastro, aberto da tela de clientes do painel: aqui a TV é opcional. */
export function NewPanelClient({ panel, caps, close, onCreated }) {
  const [f, setF] = useState({ mac: '', name: '', phone: '', price: '' });
  const bind = (k) => ({ value: f[k], onChange: (e) => setF((s) => ({ ...s, [k]: e.target.value })) });
  const macField = <>
    <Field label="MAC da TV (opcional)" icon="tv" hint="Em branco, cria só no painel. A TV pode ser ativada depois."><input placeholder="AA:BB:CC:DD:EE:FF" spellCheck={false} {...bind('mac')} /></Field>
    <MacScan onMac={(mac) => setF((s) => ({ ...s, mac }))} />
  </>;
  return <PanelClient ask={panel.ask} makers={panel.dns.length ? panel.dns.map((d) => ({ panelId: panel.id, caps, providerId: d.id, name: d.name })) : [{ panelId: panel.id, caps, providerId: '', name: panel.name }]} f={f} bind={bind} macField={panel.dns.length ? macField : null} close={close} macOptional onCreated={onCreated} />;
}

/** Cliente novo (não é teste): cria no painel IPTV, ativa a TV e cadastra a ficha. */
function PanelClient({ ask: given = rp, makers, f, bind, tabs = null, macField, close, macOptional = false, onCreated }) {
  const { toast } = useUi();
  const [dns, setDns] = useState(makers[0].providerId);
  const [pkg, setPkg] = useState('');
  const [vod, setVod] = useState('');
  const [screens, setScreens] = useState('1');
  const [months, setMonths] = useState('1');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [made, setMade] = useState(null);
  const { panelId, caps, sigma, ask = given } = makers.find((m) => m.providerId === dns);
  const [link, setLink] = useState(savedLink);
  useEffect(() => { const up = () => setLink(savedLink()); window.addEventListener('sigma-direct', up); return () => window.removeEventListener('sigma-direct', up); }, []);
  const outside = !!sigma && !(link?.token && link.panelId === panelId); // Sigma escolhido, mas sem ter entrado nele
  const packs = useLoad(() => (outside ? Promise.resolve(null) : caps.packages ? ask(`/panels/${panelId}/packages`) : Promise.resolve({ period: 'months', packages: [] })), [panelId, outside], { live: false });
  const list = packs.data?.packages || [];
  const vods = packs.data?.vods || [];
  const maxScreens = packs.data?.maxScreens || 10;
  // Conta de revenda do XUI: o período, as telas e os créditos vêm do pacote.
  const byPackage = packs.data?.period === 'package';
  const packText = (p) => (byPackage && p.months ? `${p.name} · ${p.months === 1 ? '1 mês' : `${p.months} meses`}${p.credits ? ` · ${p.credits} crédito${p.credits === 1 ? '' : 's'}` : ''}` : p.name);
  const submit = async (e) => {
    e.preventDefault(); setError(''); setBusy(true);
    try {
      setMade(await ask('/mac/panel-client', { method: 'POST', body: { mac: f.mac.trim() || null, panelId, ...(f.mac.trim() ? { providerId: dns } : {}), name: f.name.trim(), phone: f.phone.trim() || null, packageName: pkg, ...(vod ? { vodPackage: vod } : {}),
        connections: Number(screens), months: byPackage ? list.find((p) => p.id === pkg)?.months || 1 : Number(months), priceCents: f.price === '' ? null : Math.round(Number(f.price) * 100) } }));
      notifyChanged(); onCreated?.(); if (sigma) window.dispatchEvent(new Event('sigma-paid')); // a tela do painel, se estiver aberta atrás, relê
    } catch (ex) { setError(ex.message); } finally { setBusy(false); }
  };
  if (made) return (
    <div className="trial-done">
      <Icon name={made.ok ? 'circle-check' : 'info'} className="icon--xl" />
      <h3>{made.ok ? (made.mac ? 'Cliente criado e TV ativada!' : 'Cliente criado no painel!') : 'Cliente criado, mas a TV não ativou'}</h3>
      <p>Usuário <b className="mono">{made.username}</b> · senha <b className="mono">{made.password}</b><br />Vence em <b>{made.dueDate.split('-').reverse().join('/')}</b> · <b>{made.provider}</b>.</p>
      {made.tvError && <Callout>{made.tvError} Não crie de novo: use a aba “Usuário e senha” com os dados acima.</Callout>}
      {made.warning && <Callout>{made.warning}</Callout>}
      {made.clientError && <Callout>A ficha do cliente não foi salva: {made.clientError}</Callout>}
      <div className="btn-row"><button type="button" className="btn" onClick={() => navigator.clipboard?.writeText(`Usuário: ${made.username}\nSenha: ${made.password}`).then(() => toast('Copiado.'), () => toast('Não foi possível copiar.', 'bad'))}>Copiar acesso</button><button type="button" className="btn primary" onClick={close}>Fechar</button></div>
    </div>
  );
  const pickDns = makers.length > 1 && (!macOptional || f.mac.trim()) && <Field label={macOptional ? 'DNS da TV' : 'Painel'} icon="server"><select value={dns} onChange={(e) => { setDns(e.target.value); setPkg(''); setVod(''); setScreens('1'); setMonths('1'); setError(''); }}>{makers.map((m) => <option key={m.providerId} value={m.providerId}>{m.name}</option>)}</select></Field>;
  if (outside) return <div>{tabs}{!macOptional && macField}{pickDns}<div className="act-enter"><SigmaEnter key={panelId} panel={sigma} onDone={() => setLink(savedLink())} /></div></div>;
  return (
    <form onSubmit={submit} autoComplete="off">
      {tabs}
      <p className="muted" style={{ margin: '0 0 12px' }}>{macOptional ? 'Cria um cliente oficial no painel IPTV, com usuário e senha gerados na hora.' : 'Cria o cliente no painel IPTV, ativa a TV e cadastra a ficha. Não é teste.'}</p>
      {!macOptional && macField}
      {pickDns}
      <Field label="Nome do cliente" icon="user"><input required autoComplete="off" maxLength={120} {...bind('name')} /></Field>
      <Field label="WhatsApp do cliente" icon="phone"><input type="tel" autoComplete="off" maxLength={30} {...bind('phone')} /></Field>
      {packs.error ? <LoadError load={packs} /> : caps.packages && <Field label="Pacote" hint={packs.data ? (list.length ? undefined : 'Digite o nome igual ao do painel.') : 'Buscando no painel…'}>
        {packs.data && !list.length ? <input required maxLength={120} value={pkg} onChange={(e) => setPkg(e.target.value)} />
          : <select required disabled={!packs.data} value={pkg} onChange={(e) => { setPkg(e.target.value); const p = list.find((x) => x.id === e.target.value); if (p?.screens) setScreens(String(p.screens)); }}><option value="">Escolha…</option>{list.map((p) => <option key={p.id} value={p.id}>{packText(p)}</option>)}</select>}
      </Field>}
      {vods.length > 1 && <Field label="Filmes e séries"><select value={vod} onChange={(e) => setVod(e.target.value)}><option value="">Padrão do painel</option>{vods.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select></Field>}
      {!byPackage && <Field label="Período"><select value={months} onChange={(e) => setMonths(e.target.value)}>{PERIODS.filter(([v]) => caps.months.includes(v)).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>}
      {caps.screens && (!byPackage || packs.data?.screens) && <Field label="Telas" hint={packs.data?.maxScreens ? `Sua conta permite até ${maxScreens}.` : undefined}><input type="number" min="1" max={maxScreens} required value={screens} onChange={(e) => setScreens(e.target.value)} /></Field>}
      {(!caps.priceOnCard || f.mac.trim()) && <Field label="Valor mensal (R$)"><input type="number" min="0" step="0.01" {...bind('price')} /></Field>}
      {macOptional && macField}
      {error && <p className="error" role="alert" style={{ marginTop: 12 }}>{error}</p>}
      <div className="drawer-foot" style={{ justifyContent: 'flex-end' }}>
        <button className="btn ghost" type="button" onClick={close}>Cancelar</button>
        <button className="btn primary" type="submit" disabled={busy || !packs.data || (!macOptional && !f.mac.trim())}><Icon name="user" />{busy ? 'Criando…' : f.mac.trim() || !macOptional ? 'Criar e ativar' : 'Criar cliente'}</button>
      </div>
    </form>
  );
}

/** Busca um cliente já cadastrado (nome, telefone ou MAC). */
function ClientPicker({ value, onPick }) {
  const [q, setQ] = useState('');
  const [found, setFound] = useState([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (value || q.trim().length < 2) { setFound([]); return undefined; }
    let alive = true;
    setBusy(true);
    const t = setTimeout(async () => {
      try {
        const r = await rp(`/clients?q=${encodeURIComponent(q.trim())}&pageSize=8`);
        if (alive) setFound(r.data.filter((c) => c.clientId));
      } catch { if (alive) setFound([]); } finally { if (alive) setBusy(false); }
    }, 300);
    return () => { alive = false; clearTimeout(t); };
  }, [q, value]);
  const count = (c) => (c.devices?.length || 1);
  if (value) return (
    <div className="act-picked">
      <span className="avatar">{(value.name || '?').trim().slice(0, 1).toUpperCase()}</span>
      <div><b>{value.name}</b><small>{value.phone || 'Sem telefone'} · {count(value)} {count(value) > 1 ? 'aparelhos' : 'aparelho'}{value.dueDate ? ` · vence ${value.dueDate.split('-').reverse().join('/')}` : ''}</small></div>
      <button type="button" className="btn small ghost" onClick={() => { onPick(null); setQ(''); }}>Trocar</button>
    </div>
  );
  return (
    <div className="act-search">
      <Field label="Cliente" icon="search"><input autoFocus autoComplete="off" placeholder="Nome, WhatsApp ou MAC" value={q} onChange={(e) => setQ(e.target.value)} /></Field>
      {busy && <p className="muted">Procurando…</p>}
      {!busy && q.trim().length >= 2 && !found.length && <p className="muted">Nenhum cliente encontrado.</p>}
      {found.map((c) => (
        <button key={c.clientId} type="button" className="act-hit" onClick={() => onPick(c)}>
          <span className="avatar">{(c.name || '?').trim().slice(0, 1).toUpperCase()}</span>
          <span><b>{c.name}</b><small>{c.phone || 'Sem telefone'} · {count(c)} {count(c) > 1 ? 'aparelhos' : 'aparelho'}</small></span>
        </button>
      ))}
    </div>
  );
}

export function useActivate() {
  const { openDrawer } = useUi();
  // linkTo: abre já com "Já é cliente" e o cliente escolhido (botão "+ Aparelho" do cartão)
  return (mac = '', client = null, linkTo = null) => openDrawer({
    kicker: linkTo ? `Mais uma TV para ${linkTo.name}` : 'Ativar dispositivo', title: mac ? 'Trocar o acesso' : 'Ativar na TV',
    meta: mac || 'O aplicativo precisa estar instalado e aberto. O MAC aparece na tela da TV.',
    body: ({ close }) => <ActivateForm close={close} mac={mac} client={client} linkTo={linkTo} />,
  });
}
