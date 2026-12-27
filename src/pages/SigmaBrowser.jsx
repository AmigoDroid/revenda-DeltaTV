import { useEffect, useRef, useState } from 'react';
import { rp } from '../api.js';
import { connectDirect, forgetDirect, kick, originOf, savedLink, startDirect } from '../sigma-direct.js';
import { ago, dateTime } from '../format.js';
import { Icon } from '../icons.jsx';
import { Badge, Callout, Card, CopyButton, Empty, Field, LoadError, Page, Secret, Table, useLoad, useUi } from '../ui.jsx';
import { useFeature } from '../features.jsx';

const Box = ({ children, ...card }) => <Card {...card}><div className="card-body">{children}</div></Card>;

const AT = '/panels/navegador';
const STATE = { conectado: ['Conectado', 'ok'], login: ['Falta entrar no Sigma', 'warn'], abrindo: ['Abrindo', 'info'], parado: ['Parou', 'bad'], desligado: ['Conectando', 'info'] };
const STATUS = { queued: ['Na fila', 'info'], running: ['Em andamento', 'info'], done: ['Concluído', 'ok'], failed: ['Falhou', 'bad'], unsure: ['Confira no Sigma', 'alert'] };
const KIND = { clientes: 'Consultar clientes', testes: 'Ver testes disponíveis', renovar: 'Renovar', teste: 'Criar teste' };
const BUSY = { clientes: 'Consultando clientes…', testes: 'Buscando os testes…', renovar: 'Renovando no Sigma…', teste: 'Criando o teste…' };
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

const SCOPES = [['customers.read', 'ver clientes'], ['packages.read', 'ver pacotes'], ['customers.renew', 'renovar'], ['customers.create', 'criar testes']];
function Connect({ onDone, other }) {
  const old = savedLink(); // sessão vencida: já traz o endereço e o usuário
  const [f, setF] = useState({ url: old?.origin || '', username: old?.username || '', password: '', code: '', token: '' });
  const [ask2fa, setAsk2fa] = useState(false); const [byToken, setByToken] = useState(false); const [capFailed, setCapFailed] = useState(false);
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const capBox = useRef(null); const origin = originOf(f.url); const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const go = async (e) => {
    e.preventDefault(); setBusy(true); setError('');
    try { await connectDirect(byToken ? { address: f.url, token: f.token } : { address: f.url, username: f.username, password: f.password, code: ask2fa ? f.code : '' }, () => rp(`${AT}/codigo`, { method: 'POST' }), capBox.current); await onDone(); }
    catch (ex) { setError(ex.message); if (ex.code2fa) setAsk2fa(true); if (ex.cap) setCapFailed(true); setBusy(false); }
  };
  return (
    <Card icon="link" title={old ? 'Entrar no Sigma de novo' : 'Conectar o Sigma'}>
      <form className="sb-form" onSubmit={go} autoComplete="off">
        {other && <Callout icon="info">O Sigma está ligado em outro navegador ({other}). Conectar aqui desliga o de lá.</Callout>}
        <Field label="Endereço do Sigma" icon="link"><input value={f.url} onChange={set('url')} placeholder="https://seu-sigma.com" required spellCheck={false} autoCapitalize="none" maxLength={300} /></Field>
        {!byToken && <>
          <Field label="Usuário do Sigma" icon="user"><input value={f.username} onChange={set('username')} required spellCheck={false} autoCapitalize="none" autoComplete="off" maxLength={128} /></Field>
          <Secret label="Senha do Sigma" value={f.password} onChange={set('password')} required maxLength={200} />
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
          {(capFailed || byToken) && <button type="button" className="btn ghost" disabled={busy} onClick={() => { setByToken(!byToken); setError(''); }}>{byToken ? 'Usar usuário e senha' : 'Conectar com token'}</button>}</div>
        <Callout icon="shield-check">{byToken ? 'O token fica guardado só neste navegador.' : 'A senha vai direto para o Sigma e não fica guardada. A sessão fica só neste navegador.'} Não use em computador de outras pessoas.</Callout>
      </form>
    </Card>
  );
}

/** Acesso do teste criado. A senha não fica guardada: some em 15 minutos. */
function Trial({ op }) {
  const load = useLoad(() => rp(`${AT}/operacoes/${op.id}`), [op.id], { live: false });
  const t = load.data?.result?.trial;
  if (!t) return <LoadError load={load} />;
  return (
    <Box icon="user-plus" title="Teste criado" extra={<CopyButton text={`Usuário: ${t.username}\nSenha: ${t.password}${t.until ? `\nVálido até: ${when(t.until)}` : ''}`} label="Copiar acesso" />}>
      <p>Usuário <b className="mono">{t.username}</b> · senha <b className="mono">{t.password}</b></p>
      <p className="muted">{t.package}{t.until ? ` · válido até ${when(t.until)}` : ''}. Copie agora: esta senha some daqui em 15 minutos.</p>
    </Box>
  );
}

/** `renewed`: vencimentos novos, conferidos depois desta leitura. */
function Result({ op, renewed, onRenew, busy }) {
  const load = useLoad(() => rp(`${AT}/operacoes/${op.id}`), [op.id], { live: false });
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
        ['Ações', (c) => (c.trial || !c.until ? null : <button type="button" className="btn small" disabled={busy} onClick={() => onRenew(c)}><Icon name="refresh-cw" className="icon--sm" />Renovar</button>)],
      ]} />
      {rows.length > shown && <div className="btn-row"><button type="button" className="btn" onClick={() => setShown(shown + PAGE)}>Mostrar mais</button></div>}
    </Box>
  );
}

/** Sigma direto deste navegador: ligação, consultas, renovação, testes e histórico. Quem fala com o Sigma é a página (sigma-direct.js). */
export default function SigmaBrowser() {
  const on = useFeature('sigma-navegador');
  const { run, form, toast } = useUi();
  const load = useLoad(() => rp(AT), [on], { live: false });
  const [asking, setAsking] = useState(false);
  const { reload } = load;
  // O estado e o histórico vêm do servidor: a tela acompanha enquanto está à vista.
  useEffect(() => { if (!on) return undefined; const t = setInterval(() => { if (!document.hidden) reload(); }, 3000); return () => clearInterval(t); }, [on, reload]);
  useEffect(() => { if (!on) return undefined; startDirect(); window.addEventListener('sigma-direct', reload); return () => window.removeEventListener('sigma-direct', reload); }, [on, reload]);
  const back = <a className="btn" href="#/paineis"><Icon name="chevron-left" />Painéis</a>;
  if (!on) return <Page title="Sigma no navegador" actions={back}><Empty icon="lock" title="Ainda não liberado para a sua conta" text="Esta novidade está em teste com algumas contas." /></Page>;

  const mine = savedLink(); const out = !!mine?.login && !mine.token; const b = mine && !out ? load.data?.browser : null; const ops = load.data?.operations || [];
  const open = ops.find((o) => ['queued', 'running'].includes(o.status)); const ready = ops.find((o) => o.kind === 'clientes' && o.hasResult);
  const trial = ops.find((o) => o.kind === 'teste' && o.hasResult);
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
  const newTrial = async () => {
    setAsking(true);
    const tests = await run(async () => {
      let op = ops.find((o) => o.kind === 'testes' && o.hasResult) || await send({ id: crypto.randomUUID(), kind: 'testes' });
      op = await rp(`${AT}/operacoes/${op.id}`); reload();
      while (['queued', 'running'].includes(op.status)) { await wait(1500); op = await rp(`${AT}/operacoes/${op.id}`); }
      if (!op.result?.tests) throw new Error(op.reason || 'Não consegui ler os testes. Tente de novo.');
      return op.result.tests;
    });
    setAsking(false);
    if (!tests) return;
    const id = crypto.randomUUID();
    await form({ title: 'Criar um teste', submit: 'Criar teste', text: 'O Sigma escolhe o usuário, a senha e a duração. O acesso aparece aqui quando estiver conferido.',
      fields: [{ name: 'packageId', label: 'Teste', value: tests[0].id, options: tests.map((t) => [t.id, `${t.name}${t.server ? ` · ${t.server}` : ''}`]) }],
      onSubmit: (v) => send({ id, kind: 'teste', packageId: v.packageId, label: tests.find((t) => t.id === v.packageId).name.slice(0, 128), confirm: true }) });
    reload();
  };
  const off = async () => {
    if (await form({ title: 'Desligar o Sigma?', submit: 'Sim, desligar', cancel: 'Não', danger: true, fields: [], text: 'A sessão é encerrada e apagada deste navegador. Nada muda nos seus clientes. Para voltar, conecte de novo.', onSubmit: () => rp(AT, { method: 'DELETE' }) })) { forgetDirect(); toast('Sigma desligado.'); reload(); }
  };
  const [label, tone] = STATE[b?.state] || STATE.desligado;
  return (
    <Page title="Sigma no navegador" sub="Consulte, renove e crie testes no seu Sigma, direto deste navegador." actions={back}>
      <LoadError load={load} />
      {load.data && (!mine || out) && <Connect key={mine ? 'de-novo' : 'novo'} onDone={reload} other={mine ? null : load.data.browser?.computer} />}
      {b && (
        <Box icon="monitor" title={b.host} extra={<Badge tone={tone}>{label}</Badge>}>
          <p className="muted">Usa a internet deste navegador. Funciona enquanto o Revenda Pro estiver aberto aqui.</p>
          <div className="btn-row">
            <button type="button" className="btn primary" disabled={b.state !== 'conectado' || asking || !!open} onClick={consult}><Icon name="refresh-cw" />{open?.kind === 'clientes' ? 'Consultando…' : 'Consultar clientes'}</button>
            <button type="button" className="btn" disabled={b.state !== 'conectado' || asking || !!open} onClick={newTrial}><Icon name="plus" />Novo teste</button>
            <button type="button" className="btn ghost" onClick={off}>Desligar</button>
          </div>
          {open && <Callout icon="hourglass">{BUSY[open.kind]}{open.target ? ` ${open.target}.` : ''}{['renovar', 'teste'].includes(open.kind) ? ' Não feche esta página até terminar.' : ''}</Callout>}
        </Box>
      )}
      {trial && <Trial key={trial.id} op={trial} />}
      {ready && <Result key={ready.id} op={ready} renewed={renewed} onRenew={renew} busy={b?.state !== 'conectado' || asking || !!open} />}
      {ops.length > 0 && (
        <Box icon="history" title="Histórico">
          <Table load={{ loading: false }} rows={ops} columns={[
            ['Quando', (o) => dateTime(o.createdAt)],
            ['Operação', (o) => <>{KIND[o.kind] || o.kind}{o.target && <small className="sb-sub">{o.target}</small>}</>],
            ['Quem pediu', (o) => o.by || '—'],
            ['Resultado', (o) => { const [text, t] = STATUS[o.status]; const part = o.status === 'done' && partial(o.summary); return <><Badge tone={part ? 'warn' : t}>{part ? 'Parcial' : text}</Badge>{o.status === 'done' && o.kind === 'renovar' && <small className="sb-sub">De {when(o.summary.before)} para {when(o.summary.until)}</small>}{o.status === 'done' && o.kind === 'teste' && <small className="sb-sub">Usuário {o.summary.username}</small>}{(o.reason || o.summary?.read != null) && <small className="sb-sub">{o.reason || (o.kind === 'testes' ? `${num(o.summary.read)} disponíveis` : part ? `${num(o.summary.read)} de ${num(o.summary.total)} clientes` : `${num(o.summary.read)} cliente${o.summary.read === 1 ? '' : 's'}`)}</small>}</>; }],
          ]} />
        </Box>
      )}
    </Page>
  );
}
