import { useEffect, useRef, useState } from 'react';
import { rp } from '../api.js';
import { connectDirect, drainPaid, forgetDirect, kick, originOf, readAccount, readCustomer, savedLink, startDirect } from '../sigma-direct.js';
import { ago, dateTime } from '../format.js';
import { Icon } from '../icons.jsx';
import { Badge, Callout, Card, CopyButton, Empty, Field, LoadError, Page, Secret, Table, useLoad, useUi } from '../ui.jsx';
import { useFeature } from '../features.jsx';
import { PanelStats } from './PanelStats.jsx';
import { PaidQueue } from './SigmaPanels.jsx';

const Box = ({ children, ...card }) => <Card {...card}><div className="card-body">{children}</div></Card>;

const AT = '/panels/navegador';
const STATE = { conectado: ['Conectado', 'ok'], login: ['Falta entrar no Sigma', 'warn'], abrindo: ['Abrindo', 'info'], parado: ['Parou', 'bad'], desligado: ['Conectando', 'info'] };
const STATUS = { queued: ['Na fila', 'info'], running: ['Em andamento', 'info'], done: ['Concluído', 'ok'], failed: ['Falhou', 'bad'], unsure: ['Confira no Sigma', 'alert'] };
const KIND = { clientes: 'Consultar clientes', testes: 'Ver testes disponíveis', renovar: 'Renovar', teste: 'Criar teste', pacotes: 'Ver pacotes', criar: 'Criar cliente', editar: 'Editar cliente', bloquear: 'Bloquear ou liberar', apagar: 'Apagar cliente' };
const BUSY = { clientes: 'Consultando clientes…', testes: 'Buscando os testes…', renovar: 'Renovando no Sigma…', teste: 'Criando o teste…', pacotes: 'Buscando os pacotes…', criar: 'Criando o cliente…', editar: 'Salvando no Sigma…', bloquear: 'Mudando a situação…', apagar: 'Apagando no Sigma…' };
const READS = ['clientes', 'testes', 'pacotes'];
const kindText = (o) => (o.kind === 'bloquear' && o.summary?.on != null ? (o.summary.on ? 'Bloquear cliente' : 'Liberar cliente') : KIND[o.kind] || o.kind);
const when = (sec) => dateTime(sec * 1000);
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
const PAGE = 50;
const plain = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const num = (v) => Number(v).toLocaleString('pt-BR');
const now = () => Date.now() / 1000;
const DUE = {
  all: ['Todos', () => true],
  soon: ['Vencem em 7 dias', (c) => c.until > now() && c.until <= now() + 7 * 86400],
  expired: ['Vencidos', (c) => c.until != null && c.until <= now()],
  trial: ['Em teste', (c) => c.trial],
};
/** A situação vem do Sigma como está; o vencimento é contado aqui. */
const dueBadge = (c) => (c.until == null ? <Badge>Sem vencimento</Badge> : c.until <= now() ? <Badge tone="alert">Vencido</Badge> : c.until <= now() + 7 * 86400 ? <Badge tone="warn">Vence logo</Badge> : <Badge tone="ok">Em dia</Badge>);
const statusText = (s) => ({ ACTIVE: 'Ativo', INACTIVE: 'Bloqueado' })[s] || s || '—';

/** Faltou parte da lista: diz quanto, para ninguém achar que um cliente não existe. */
const partial = (s) => s?.total != null && s.read < s.total;

const SCOPES = [['customers.read', 'ver clientes'], ['packages.read', 'ver pacotes'], ['customers.renew', 'renovar'], ['customers.create', 'criar'], ['customers.update', 'editar'], ['customers.delete', 'apagar']];
function Connect({ onDone, other, saved }) {
  const old = savedLink(); const { toast } = useUi(); // sessão vencida: já traz o endereço e o usuário
  const [kept, setKept] = useState(saved || null); const [save, setSave] = useState(true);
  const [f, setF] = useState({ url: old?.origin || kept?.origin || '', username: old?.username || kept?.username || '', password: '', code: '', token: '' });
  const [ask2fa, setAsk2fa] = useState(false); const [byToken, setByToken] = useState(false); const [capFailed, setCapFailed] = useState(false);
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const useKept = !!kept && kept.origin === originOf(f.url) && kept.username === f.username.trim(); // a senha salva só vale para o mesmo endereço e usuário
  const capBox = useRef(null); const origin = originOf(f.url); const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const go = async (e) => {
    e.preventDefault(); setBusy(true); setError('');
    const access = { origin: originOf(f.url), username: f.username.trim() };
    try {
      const password = byToken ? '' : f.password || (await rp(`${AT}/acesso/usar`, { method: 'POST', body: access })).password;
      await connectDirect(byToken ? { address: f.url, token: f.token } : { address: f.url, username: f.username, password, code: ask2fa ? f.code : '' }, () => rp(`${AT}/codigo`, { method: 'POST' }), capBox.current);
      if (!byToken) { // só depois de o Sigma aceitar
        try { if (!save) { if (kept) await rp(`${AT}/acesso`, { method: 'DELETE' }); } else if (f.password) await rp(`${AT}/acesso`, { method: 'PUT', body: { ...access, password } }); }
        catch { toast(save ? 'Conectou, mas não consegui salvar o acesso.' : 'Conectou, mas não consegui apagar o acesso salvo.', 'bad'); }
      }
      await onDone();
    }
    catch (ex) { setError(ex.message); if (ex.code2fa) setAsk2fa(true); if (ex.cap) setCapFailed(true); setBusy(false); }
  };
  const forget = async () => { try { await rp(`${AT}/acesso`, { method: 'DELETE' }); setKept(null); setF((s) => ({ ...s, password: '' })); toast('Acesso salvo apagado.'); } catch (ex) { toast(ex.message, 'bad'); } };
  return (
    <Card icon="link" title={old ? 'Entrar no Sigma de novo' : 'Conectar o Sigma'}>
      <form className="sb-form" onSubmit={go} autoComplete="off">
        {other && <Callout icon="info">O Sigma está ligado em outro navegador ({other}). Conectar aqui desliga o de lá.</Callout>}
        <Field label="Endereço do Sigma" icon="link"><input value={f.url} onChange={set('url')} placeholder="https://seu-sigma.com" required spellCheck={false} autoCapitalize="none" maxLength={300} /></Field>
        {!byToken && <>
          <Field label="Usuário do Sigma" icon="user"><input value={f.username} onChange={set('username')} required spellCheck={false} autoCapitalize="none" autoComplete="off" maxLength={128} /></Field>
          <Secret label="Senha do Sigma" value={f.password} onChange={set('password')} required={!useKept} placeholder={useKept ? 'Senha salva' : ''} maxLength={200} />
          <label className="sb-save"><input type="checkbox" checked={save} onChange={(e) => setSave(e.target.checked)} /> Salvar endereço, usuário e senha</label>
          {ask2fa && <Field label="Código em duas etapas" icon="shield-check"><input value={f.code} onChange={set('code')} required inputMode="numeric" autoComplete="one-time-code" maxLength={12} /></Field>}
          <div ref={capBox} className="sb-cap" aria-live="polite" />
        </>}
        {byToken && <>
          <Secret label="Token da API de Revenda" icon="key-round" value={f.token} onChange={set('token')} required maxLength={2000} />
          <ol className="sb-steps">
            <li>{origin ? <a href={origin} target="_blank" rel="noreferrer">Abra o seu Sigma</a> : 'Abra o seu Sigma'} e vá em <b>Integrações → API de Revenda</b>.</li>
            <li>Crie um token <b>sem restrição de IP</b> e marque: {SCOPES.map(([k, what], i) => <span key={k}>{i ? ', ' : ''}<code>{k}</code> ({what})</span>)}.</li>
          </ol></>}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="btn-row"><button className="btn primary" disabled={busy}>{busy ? 'Conectando…' : 'Conectar'}</button>
          {(capFailed || byToken) && <button type="button" className="btn ghost" disabled={busy} onClick={() => { setByToken(!byToken); setError(''); }}>{byToken ? 'Usar usuário e senha' : 'Conectar com token'}</button>}
          {kept && !byToken && <button type="button" className="btn ghost" disabled={busy} onClick={forget}>Apagar acesso salvo</button>}</div>
        <Callout icon="shield-check">{byToken ? 'O token fica guardado só neste navegador.' : 'O login é feito por este navegador. Se você salvar, o acesso fica cifrado no servidor do Revenda Pro e serve para qualquer aparelho seu. A sessão fica só aqui e termina depois de 15 minutos sem uso.'} Não use em computador de outras pessoas.</Callout>
      </form>
    </Card>
  );
}

/** Painel cadastrado: o acesso já está salvo, então é um toque. Uma tentativa por clique; código e verificação aparecem se o Sigma pedir. */
function Enter({ panel, queue, onDone, again }) {
  const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [ask, setAsk] = useState(false); const [code, setCode] = useState(''); const capBox = useRef(null);
  const go = async (e) => {
    e.preventDefault(); setBusy(true); setError('');
    try {
      const a = await rp(`/panels/integracao-sigma/paineis/${panel.id}/acesso`, { method: 'POST' });
      await connectDirect({ address: a.url, username: a.username, password: a.password, code: ask ? code : '', panelId: panel.id }, () => rp(`${AT}/codigo`, { method: 'POST' }), capBox.current);
      await onDone();
    } catch (ex) { setError(ex.message); if (ex.code2fa) setAsk(true); setBusy(false); }
  };
  return (
    <Card icon="monitor" title={again ? 'Entrar no Sigma de novo' : 'Entrar no Sigma'}>
      <form className="sb-form" onSubmit={go} autoComplete="off">
        <p>{panel.host} · <b className="mono">{panel.username}</b></p>
        {queue > 0 && <Callout icon="hourglass">{queue === 1 ? 'Há 1 cliente que pagou esperando' : `Há ${queue} clientes que pagaram esperando`} a renovação. Ao entrar, {queue === 1 ? 'ele é renovado' : 'eles são renovados'}.</Callout>}
        {ask && <Field label="Código em duas etapas" icon="shield-check"><input value={code} onChange={(e) => setCode(e.target.value)} required inputMode="numeric" autoComplete="one-time-code" maxLength={12} /></Field>}
        <div ref={capBox} className="sb-cap" aria-live="polite" />
        {error && <p className="error" role="alert">{error}</p>}
        <div className="btn-row"><button className="btn primary" disabled={busy}>{busy ? 'Entrando…' : queue > 0 ? 'Entrar e renovar quem pagou' : 'Entrar'}</button></div>
        <p className="muted">Usa a internet deste navegador, sem PC executor. A sessão dura enquanto o Revenda Pro estiver aberto.</p>
      </form>
    </Card>
  );
}

/** Acesso do teste ou cliente criado. A senha não fica guardada: some em 15 minutos. */
function Access({ op }) {
  const load = useLoad(() => rp(`${AT}/operacoes/${op.id}`), [op.id], { live: false });
  const t = load.data?.result?.trial || load.data?.result?.created;
  if (!t) return <LoadError load={load} />;
  return (
    <Box icon="user-plus" title={op.kind === 'criar' ? 'Cliente criado' : 'Teste criado'} extra={<CopyButton text={`Usuário: ${t.username}\nSenha: ${t.password}${t.until ? `\nVálido até: ${when(t.until)}` : ''}`} label="Copiar acesso" />}>
      <p>Usuário <b className="mono">{t.username}</b> · senha <b className="mono">{t.password}</b></p>
      <p className="muted">{t.package}{t.until ? ` · válido até ${when(t.until)}` : ''}. Copie agora: esta senha some daqui em 15 minutos.</p>
    </Box>
  );
}

/** `version`: última mudança concluída; a lista guardada no servidor já veio com ela. `renewed`: vencimentos novos, conferidos depois desta leitura. */
function Result({ op, version, renewed, onRenew, onEdit, onBlock, onDelete, busy }) {
  const load = useLoad(() => rp(`${AT}/operacoes/${op.id}`), [op.id, version], { live: false });
  const [q, setQ] = useState(''); const [due, setDue] = useState('all'); const [shown, setShown] = useState(PAGE);
  const all = (load.data?.result?.clients || []).map((c) => (renewed.has(c.username) ? { ...c, until: renewed.get(c.username) } : c));
  const rows = all.filter(DUE[due][1]).filter((c) => plain(`${c.name} ${c.username}`).includes(plain(q.trim()))).sort((a, b) => (a.until ?? Infinity) - (b.until ?? Infinity));
  if (load.data && !load.data.result) return <Callout>Esta lista não está mais guardada. Consulte de novo.</Callout>;
  return (
    <Box icon="users" title="Clientes do Sigma" extra={load.data && <small className="muted">Lido em {dateTime(load.data.result.readAt)}</small>}>
      {partial(load.data?.summary) && <Callout tone="danger" icon="circle-alert">Lista parcial: vieram {num(op.summary.read)} de {num(op.summary.total)} clientes. Quem não aparece aqui pode existir no Sigma.</Callout>}
      {load.data && op.summary.total == null && <Callout>O Sigma não informou o total, então não dá para garantir que a lista está completa.</Callout>}
      <div className="filters">
        <span className="control search"><Icon name="search" /><input value={q} onChange={(e) => { setQ(e.target.value); setShown(PAGE); }} placeholder="Nome ou usuário" aria-label="Buscar cliente" /></span>
        <select value={due} aria-label="Vencimento" onChange={(e) => { setDue(e.target.value); setShown(PAGE); }}>{Object.entries(DUE).map(([k, [label, f]]) => <option key={k} value={k}>{label} ({num(all.filter(f).length)})</option>)}</select>
        <span className="filters-total">{num(rows.length)} cliente{rows.length === 1 ? '' : 's'}</span>
      </div>
      <Table load={load} rows={rows.slice(0, shown).map((c) => ({ ...c, id: c.username }))} emptyTitle="Nenhum cliente encontrado" columns={[
        ['Cliente', (c) => <><b>{c.name || c.username}</b>{c.name && <small className="mono sb-sub">{c.username}</small>}</>],
        ['Vencimento', (c) => <span className="sb-due">{c.until ? dateTime(c.until * 1000) : '—'}{dueBadge(c)}</span>],
        ['Situação', (c) => <>{statusText(c.status)}{c.trial && <> · teste</>}</>],
        ['Pacote', (c) => <>{c.package || '—'}{c.server && <small className="sb-sub">{c.server}</small>}</>],
        ['Telas', (c) => c.screens || '—'],
        ['Ações', (c) => <div className="sb-acts">
          {!c.trial && c.until && <button type="button" className="btn small" disabled={busy} onClick={() => onRenew(c)}><Icon name="refresh-cw" className="icon--sm" />Renovar</button>}
          <button type="button" className="btn small" disabled={busy} onClick={() => onEdit(c)}><Icon name="pencil" className="icon--sm" />Editar</button>
          {['ACTIVE', 'INACTIVE'].includes(c.status) && <button type="button" className="btn small" disabled={busy} onClick={() => onBlock(c)}><Icon name={c.status === 'INACTIVE' ? 'lock-open' : 'lock'} className="icon--sm" />{c.status === 'INACTIVE' ? 'Liberar' : 'Bloquear'}</button>}
          <button type="button" className="btn small ghost" disabled={busy} onClick={() => onDelete(c)}><Icon name="trash-2" className="icon--sm" />Apagar</button>
        </div>],
      ]} />
      {rows.length > shown && <div className="btn-row"><button type="button" className="btn" onClick={() => setShown(shown + PAGE)}>Mostrar mais</button></div>}
    </Box>
  );
}

/** Ícone do painel: o primeiro que carregar; sem nenhum, o desenho padrão. */
function Mark({ icons }) {
  const [n, setN] = useState(0);
  return icons?.[n] ? <img className="sb-mark" src={icons[n]} alt="" referrerPolicy="no-referrer" onError={() => setN(n + 1)} /> : <Icon name="monitor" />;
}
/** Créditos, vencimento e clientes da conta. `version` muda depois de cada alteração: ela pode ter gastado crédito. */
function useAccount(token, version) {
  const [a, setA] = useState(null); const [busy, setBusy] = useState(false); const turn = useRef(0);
  const read = async () => { const mine = ++turn.current; setBusy(true); const got = await readAccount().catch(() => null); if (mine === turn.current) { if (got) setA(got); setBusy(false); } };
  useEffect(() => { setA(null); }, [token]);
  useEffect(() => { if (token) read(); }, [token, version]); // eslint-disable-line react-hooks/exhaustive-deps
  return { account: a, busy, read };
}

/** Sigma direto deste navegador: ligação, consultas, renovação, testes e histórico. Quem fala com o Sigma é a página (sigma-direct.js). */
export default function SigmaBrowser({ sub }) { // sub: painel cadastrado em Painéis; sem ele, ligação avulsa
  const hasPanels = useFeature('integracao-sigma'); const on = useFeature('sigma-navegador') || hasPanels;
  const { run, form, toast } = useUi();
  const load = useLoad(async () => {
    const [mineData, reg] = await Promise.all([rp(AT), sub && hasPanels ? rp('/panels/integracao-sigma') : null]);
    return { ...mineData, reg: reg && { panel: reg.panels.find((p) => p.id === sub) || null, paid: reg.renovacoes.filter((r) => r.panelId === sub) } };
  }, [on, sub, hasPanels], { live: false });
  const [asking, setAsking] = useState(false);
  const { reload } = load;
  // O estado e o histórico vêm do servidor: a tela acompanha enquanto está à vista.
  useEffect(() => { if (!on) return undefined; const t = setInterval(() => { if (!document.hidden) reload(); }, 3000); return () => clearInterval(t); }, [on, reload]);
  useEffect(() => { if (!on) return undefined; startDirect(); window.addEventListener('sigma-direct', reload); return () => window.removeEventListener('sigma-direct', reload); }, [on, reload]);
  const linked = savedLink(); const mine = sub && linked?.panelId !== sub ? null : linked; // cada painel mostra só a própria ligação
  const reg = load.data?.reg; const panel = reg?.panel; const paid = reg?.paid || []; const queue = paid.filter((r) => r.status === 'fila').length;
  const since = sub ? load.data?.browser?.pairedAt : ''; const ops = sub && !mine ? [] : (load.data?.operations || []).filter((o) => !since || o.createdAt >= since); // nada do painel que estava ligado antes
  const { account, busy: reading, read } = useAccount(on ? mine?.token || '' : '', ops.find((o) => !READS.includes(o.kind) && ['done', 'unsure'].includes(o.status))?.id);
  const renewPaid = async () => {
    setAsking(true); const r = await run(() => drainPaid()); setAsking(false); reload();
    if (r) toast(r.bad ? `${r.done} renovado(s). ${r.reason}` : r.done ? `${r.done === 1 ? '1 cliente renovado' : `${r.done} clientes renovados`}.` : 'Ninguém pago esperando.', r.bad ? 'bad' : 'ok');
  };
  const entered = async () => { await reload(); if (sub && queue > 0) await renewPaid(); };
  const back = <a className="btn" href="#/paineis"><Icon name="chevron-left" />Painéis</a>;
  if (!on) return <Page title="Sigma no navegador" actions={back}><Empty icon="lock" title="Ainda não liberado para a sua conta" text="Esta novidade está em teste com algumas contas." /></Page>;

  const out = !!mine?.login && !mine.token; const b = mine && !out ? load.data?.browser : null;
  const open = ops.find((o) => ['queued', 'running'].includes(o.status)); const ready = ops.find((o) => o.kind === 'clientes' && o.hasResult);
  const access = ops.find((o) => ['teste', 'criar'].includes(o.kind) && o.hasResult);
  const version = ops.find((o) => ['criar', 'editar', 'bloquear', 'apagar'].includes(o.kind) && o.status === 'done')?.id;
  const renewed = new Map(ops.filter((o) => ready && o.kind === 'renovar' && o.status === 'done' && o.createdAt > ready.createdAt).reverse().map((o) => [o.target, o.summary.until]));
  const send = async (body) => { await kick(); const op = await rp(`${AT}/operacoes`, { method: 'POST', body }); kick(); return op; }; // o sinal antes evita recusa por aba que ficou parada
  const consult = async () => {
    setAsking(true);
    await run(() => send({ id: crypto.randomUUID(), kind: 'clientes' }));
    await reload(); setAsking(false);
  };
  /** O id nasce com a janela: apertar de novo depois de uma queda de internet é o mesmo pedido, não outra renovação. */
  const renew = async (c, warning = '') => {
    const id = crypto.randomUUID(); let again = '';
    const ok = await form({ title: warning ? 'Renovar de novo?' : `Renovar ${c.name || c.username}?`, submit: warning ? 'Sim, renovar de novo' : 'Sim, renovar', cancel: 'Não', danger: !!warning, fields: [],
      text: `${warning ? `${warning} ` : ''}Usuário ${c.username}, vencimento ${when(c.until)}. O Sigma renova no pacote atual${c.package ? ` (${c.package})` : ''} e pode gastar crédito da sua conta.`,
      onSubmit: async () => { try { await send({ id, kind: 'renovar', username: c.username, confirm: true, again: !!warning }); } catch (e) { if (e.code !== 'SIGMA_RENEW_AGAIN') throw e; again = e.message; } } });
    if (ok && again) return renew(c, again);
    reload(); return undefined;
  };
  /** Lê uma lista curta do Sigma (testes ou pacotes) e espera a resposta. */
  const pick = async (kind, field) => {
    setAsking(true);
    const list = await run(async () => {
      let op = ops.find((o) => o.kind === kind && o.hasResult) || await send({ id: crypto.randomUUID(), kind });
      op = await rp(`${AT}/operacoes/${op.id}`); reload();
      while (['queued', 'running'].includes(op.status)) { await wait(1500); op = await rp(`${AT}/operacoes/${op.id}`); }
      if (!op.result?.[field]) throw new Error(op.reason || 'Não consegui ler o Sigma. Tente de novo.');
      return op.result[field];
    });
    setAsking(false); return list;
  };
  const newCustomer = async () => {
    const packs = await pick('pacotes', 'packages'); if (!packs) return;
    const id = crypto.randomUUID(); // o mesmo pedido enquanto a janela estiver aberta: apertar de novo não cria outro
    await form({ title: 'Novo cliente', submit: 'Criar cliente', text: 'Cliente definitivo, não é teste: pode gastar crédito da sua conta. A senha é gerada e aparece aqui quando o cadastro estiver conferido.',
      fields: [
        { name: 'packageId', label: 'Pacote', value: packs[0].id, options: packs.map((p) => [p.id, [p.name, p.server, p.screens ? `${p.screens} tela${p.screens === 1 ? '' : 's'}` : '', p.credits != null && p.screens <= 1 /* com mais telas o Sigma pode multiplicar */ ? `${num(p.credits)} crédito${p.credits === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · ')]) },
        { name: 'username', label: 'Usuário', hint: 'De 4 a 64 letras, números, ponto, hífen ou @, sem espaço.', value: `dtv${Array.from(crypto.getRandomValues(new Uint8Array(8)), (x) => x % 10).join('')}`, required: true, minLength: 4, maxLength: 64, pattern: '[A-Za-z0-9_.@\\-]+', spellCheck: false, autoCapitalize: 'none', autoComplete: 'off' },
        { name: 'name', label: 'Nome', value: '', required: true, maxLength: 120, autoComplete: 'off' },
        { name: 'phone', label: 'WhatsApp (opcional)', value: '', inputMode: 'tel', maxLength: 30, autoComplete: 'off' },
        { name: 'notes', label: 'Observação (opcional)', value: '', maxLength: 500, autoComplete: 'off' }],
      onSubmit: (v) => send({ id, kind: 'criar', username: v.username.trim(), packageId: v.packageId, data: { name: v.name.trim(), phone: v.phone.trim(), notes: v.notes.trim() }, confirm: true }) });
    reload();
  };
  /** A ficha vem do Sigma na hora; só o que mudou é enviado. */
  const edit = async (c) => {
    setAsking(true); const old = await run(() => readCustomer(c.username)); setAsking(false); if (!old) return;
    const id = crypto.randomUUID();
    await form({ title: `Cliente ${c.username}`, submit: 'Salvar', text: `${c.package || 'Sem pacote'}${c.server ? ` · ${c.server}` : ''} · vence em ${c.until ? when(c.until) : '—'}.`,
      fields: [{ name: 'name', label: 'Nome', value: old.name, maxLength: 120, autoComplete: 'off' }, { name: 'phone', label: 'WhatsApp', value: old.phone, inputMode: 'tel', maxLength: 30, autoComplete: 'off' }, { name: 'notes', label: 'Observação', value: old.notes, type: 'textarea', rows: 3, maxLength: 500 }],
      onSubmit: async (v) => { const patch = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x.trim()]).filter(([k, x]) => x !== old[k])); if (Object.keys(patch).length) await send({ id, kind: 'editar', username: c.username, data: { patch }, confirm: true }); } });
    reload();
  };
  const block = async (c) => {
    const id = crypto.randomUUID(); const on = c.status !== 'INACTIVE';
    await form({ title: `${on ? 'Bloquear' : 'Liberar'} ${c.name || c.username}?`, submit: on ? 'Sim, bloquear' : 'Sim, liberar', cancel: 'Não', danger: on, fields: [], text: `Usuário ${c.username}. ${on ? 'Ele para de assistir até você liberar. O vencimento não muda.' : 'Ele volta a assistir, se não estiver vencido.'}`,
      onSubmit: () => send({ id, kind: 'bloquear', username: c.username, data: { on }, confirm: true }) });
    reload();
  };
  const remove = async (c) => {
    const id = crypto.randomUUID();
    await form({ title: `Apagar ${c.name || c.username}?`, submit: 'Sim, apagar', cancel: 'Não', danger: true, fields: [], text: `O usuário ${c.username} é apagado do Sigma e para de assistir${c.until > now() ? `, mesmo com vencimento em ${when(c.until)}` : ''}. Não dá para desfazer por aqui.`,
      onSubmit: () => send({ id, kind: 'apagar', username: c.username, confirm: true }) });
    reload();
  };
  const newTrial = async () => {
    const tests = await pick('testes', 'tests');
    if (!tests) return;
    const id = crypto.randomUUID();
    await form({ title: 'Criar um teste', submit: 'Criar teste', text: 'O Sigma escolhe o usuário, a senha e a duração. O acesso aparece aqui quando estiver conferido.',
      fields: [{ name: 'packageId', label: 'Teste', value: tests[0].id, options: tests.map((t) => [t.id, `${t.name}${t.server ? ` · ${t.server}` : ''}`]) }],
      onSubmit: (v) => send({ id, kind: 'teste', packageId: v.packageId, label: tests.find((t) => t.id === v.packageId).name.slice(0, 128), confirm: true }) });
    reload();
  };
  const off = async () => {
    if (await form({ title: 'Desligar o Sigma?', submit: 'Sim, desligar', cancel: 'Não', danger: true, fields: [], text: sub ? 'A sessão é encerrada neste navegador. Nada muda nos seus clientes, e o painel continua cadastrado.' : 'A sessão é encerrada e apagada deste navegador. Nada muda nos seus clientes. O acesso salvo continua; para tirar, use “Apagar acesso salvo” na próxima tela.', onSubmit: () => rp(AT, { method: 'DELETE' }) })) { forgetDirect(); toast('Sigma desligado.'); reload(); }
  };
  const [label, tone] = STATE[b?.state] || STATE.desligado;
  return (
    <Page title={sub ? panel?.name || 'Sigma' : 'Sigma no navegador'} sub="Crie, consulte, edite, renove, bloqueie e apague clientes do seu Sigma, direto deste navegador." actions={back}>
      <LoadError load={load} />
      {sub && load.data && !panel && <Empty icon="monitor" title="Painel não encontrado" text="Ele pode ter sido removido. Volte para Painéis." />}
      {sub && panel && (!mine || out) && <Enter key={panel.id} panel={panel} queue={queue} again={!!mine} onDone={entered} />}
      {!sub && load.data && (!mine || out) && <Connect key={mine ? 'de-novo' : 'novo'} onDone={reload} saved={load.data.saved} other={mine ? null : load.data.browser?.computer} />}
      {b && (
        <Box title={<><Mark key={account?.icons.join() || ''} icons={account?.icons} />{b.host}</>} extra={<Badge tone={tone}>{label}</Badge>}>
          <p className="muted">Usa a internet deste navegador. Funciona enquanto o Revenda Pro estiver aberto aqui.{sub ? (panel?.autoRenovar ? ' Quem pagar é renovado sozinho.' : '') : mine.login ? ' Depois de 15 minutos sem uso, pede para conectar de novo.' : ''}</p>
          {account?.error && <p className="muted" role="status">{account.error}</p>}
          {account ? <PanelStats stats={account.stats} action={<button type="button" className="btn small ghost icon-only" onClick={read} disabled={reading} aria-label="Atualizar os números do Sigma" title="Atualizar"><Icon name="refresh-cw" className="icon--sm" /></button>} /> : <div className="ps ps-off" aria-busy={reading}><span>{reading ? 'Lendo a conta no Sigma…' : 'Não consegui ler os números da conta.'}</span></div>}
          <div className="btn-row sb-main">
            {queue > 0 && <button type="button" className="btn primary" disabled={b.state !== 'conectado' || asking || !!open} onClick={renewPaid}><Icon name="refresh-cw" />Renovar pagos agora ({queue})</button>}
            <button type="button" className="btn primary" disabled={b.state !== 'conectado' || asking || !!open} onClick={consult}><Icon name="refresh-cw" />{open?.kind === 'clientes' ? 'Consultando…' : 'Consultar clientes'}</button>
            <button type="button" className="btn" disabled={b.state !== 'conectado' || asking || !!open} onClick={newCustomer}><Icon name="user-plus" />Novo cliente</button>
            <button type="button" className="btn" disabled={b.state !== 'conectado' || asking || !!open} onClick={newTrial}><Icon name="plus" />Novo teste</button>
            <button type="button" className="btn ghost" onClick={off}>Desligar</button>
          </div>
          {open && <Callout icon="hourglass">{BUSY[open.kind]}{open.target ? ` ${open.target}.` : ''}{!READS.includes(open.kind) ? ' Não feche esta página até terminar.' : ''}</Callout>}
        </Box>
      )}
      {paid.length > 0 && <Box icon="wallet" title="Renovações pagas"><PaidQueue rows={paid} /></Box>}
      {access && <Access key={access.id} op={access} />}
      {ready && <Result key={ready.id} op={ready} version={version} renewed={renewed} onRenew={renew} onEdit={edit} onBlock={block} onDelete={remove} busy={b?.state !== 'conectado' || asking || !!open} />}
      {ops.length > 0 && (
        <Box icon="history" title="Histórico">
          <Table load={{ loading: false }} rows={ops} columns={[
            ['Quando', (o) => dateTime(o.createdAt)],
            ['Operação', (o) => <>{kindText(o)}{o.target && <small className="sb-sub">{o.target}</small>}</>],
            ['Quem pediu', (o) => o.by || '—'],
            ['Resultado', (o) => { const [text, t] = STATUS[o.status]; const part = o.status === 'done' && partial(o.summary); return <><Badge tone={part ? 'warn' : t}>{part ? 'Parcial' : text}</Badge>{o.status === 'done' && o.kind === 'renovar' && <small className="sb-sub">De {when(o.summary.before)} para {when(o.summary.until)}</small>}{o.status === 'done' && o.kind === 'teste' && <small className="sb-sub">Usuário {o.summary.username}</small>}{o.status === 'done' && o.kind === 'criar' && o.summary.until && <small className="sb-sub">Vence em {when(o.summary.until)}</small>}{(o.reason || o.summary?.read != null) && <small className="sb-sub">{o.reason || (['testes', 'pacotes'].includes(o.kind) ? `${num(o.summary.read)} disponíveis` : part ? `${num(o.summary.read)} de ${num(o.summary.total)} clientes` : `${num(o.summary.read)} cliente${o.summary.read === 1 ? '' : 's'}`)}</small>}</>; }],
          ]} />
        </Box>
      )}
    </Page>
  );
}
