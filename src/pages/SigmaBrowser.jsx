import { useEffect, useState } from 'react';
import { rp, serverUrl } from '../api.js';
import { ago, dateTime } from '../format.js';
import { Icon } from '../icons.jsx';
import { Badge, Callout, Card, CopyButton, Empty, LoadError, Page, Table, useLoad, useUi } from '../ui.jsx';
import { useFeature } from '../features.jsx';

const Box = ({ children, ...card }) => <Card {...card}><div className="card-body">{children}</div></Card>;

const AT = '/panels/navegador';
const STATE = { conectado: ['Conectado', 'ok'], login: ['Falta entrar no Sigma', 'warn'], abrindo: ['Abrindo', 'info'], parado: ['Parou', 'bad'], desligado: ['Programa fechado', 'bad'] };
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

function Connect({ onDone }) {
  const { run } = useUi();
  const [pair, setPair] = useState(null);
  const [url, setUrl] = useState('');
  const origin = (() => { try { const u = new URL(/^https?:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`); return u.hostname.includes('.') ? u.origin : ''; } catch { return ''; } })();
  const command = pair && origin ? `node index.js ${origin} --conectar ${serverUrl()}/${pair.code}` : '';
  const make = async () => { const r = await run(() => rp(`${AT}/codigo`, { method: 'POST' })); if (r) { setPair(r); onDone(); } };
  return (
    <Box icon="link" title="Ligar este painel ao seu computador">
      <ol className="sb-steps">
        <li>No computador, abra o terminal na pasta do programa <b>sigma-local</b>.</li>
        <li><label className="field"><span>Endereço do seu Sigma</span><span className="control"><input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://seu-sigma.com" spellCheck={false} autoCapitalize="none" maxLength={300} /></span></label></li>
        <li>{pair ? 'Copie o comando, cole no terminal e aperte Enter. Ele vale uma vez, por 10 minutos.' : 'Gere o comando que liga os dois.'}
          <div className="btn-row"><button type="button" className={`btn ${pair ? '' : 'primary'}`} disabled={!origin} onClick={make}>{pair ? 'Gerar outro' : 'Gerar comando'}</button></div>
          {command && <div className="sb-command"><code>{command}</code><CopyButton text={command} label="Copiar" /></div>}</li>
        <li>Entre no Sigma pela janela do Chrome que abrir. Esta tela muda sozinha.</li>
      </ol>
      <Callout icon="shield-check">A senha e a sessão do Sigma ficam só no seu computador. O Revenda Pro recebe apenas o resultado do que você pedir.</Callout>
    </Box>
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

/** Sigma aberto no Chrome do administrador: ligação, consultas e histórico. O servidor nunca entra no Sigma por aqui. */
export default function SigmaBrowser() {
  const on = useFeature('sigma-navegador');
  const { run, form, toast } = useUi();
  const load = useLoad(() => rp(AT), [on], { live: false });
  const [asking, setAsking] = useState(false);
  const { reload } = load;
  // O programa conta como está a cada poucos segundos; a tela acompanha enquanto está à vista.
  useEffect(() => { if (!on) return undefined; const t = setInterval(() => { if (!document.hidden) reload(); }, 3000); return () => clearInterval(t); }, [on, reload]);
  const back = <a className="btn" href="#/paineis"><Icon name="chevron-left" />Painéis</a>;
  if (!on) return <Page title="Sigma no navegador" actions={back}><Empty icon="lock" title="Ainda não liberado para a sua conta" text="Esta novidade está em teste com algumas contas." /></Page>;

  const b = load.data?.browser; const ops = load.data?.operations || [];
  const open = ops.find((o) => ['queued', 'running'].includes(o.status)); const ready = ops.find((o) => o.kind === 'clientes' && o.hasResult);
  const trial = ops.find((o) => o.kind === 'teste' && o.hasResult);
  const renewed = new Map(ops.filter((o) => ready && o.kind === 'renovar' && o.status === 'done' && o.createdAt > ready.createdAt).reverse().map((o) => [o.target, o.summary.until]));
  const send = (body) => rp(`${AT}/operacoes`, { method: 'POST', body });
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
    if (await form({ title: 'Desligar este computador?', submit: 'Sim, desligar', cancel: 'Não', danger: true, fields: [], text: 'O Revenda Pro para de receber dados do Sigma. Nada muda no Sigma. Para voltar, gere um comando novo.', onSubmit: () => rp(AT, { method: 'DELETE' }) })) { toast('Computador desligado.'); reload(); }
  };
  const [label, tone] = STATE[b?.state] || STATE.desligado;
  return (
    <Page title="Sigma no navegador" sub="Consulte, renove e crie testes no seu Sigma pelo Chrome do seu computador." actions={back}>
      <LoadError load={load} />
      {load.data && !b && <Connect onDone={reload} />}
      {b && (
        <Box icon="monitor" title={b.host} extra={<Badge tone={tone}>{label}</Badge>}>
          <p className="muted">Computador {b.computer || 'sem nome'} · último sinal {ago(b.lastSeenAt)}</p>
          {b.text && <Callout icon="info">{b.text}</Callout>}
          {b.state === 'desligado' && <Callout icon="info">Abra o programa no computador: <code>node index.js https://{b.host} --conectar</code></Callout>}
          <div className="btn-row">
            <button type="button" className="btn primary" disabled={b.state !== 'conectado' || asking || !!open} onClick={consult}><Icon name="refresh-cw" />{open?.kind === 'clientes' ? 'Consultando…' : 'Consultar clientes'}</button>
            <button type="button" className="btn" disabled={b.state !== 'conectado' || asking || !!open} onClick={newTrial}><Icon name="plus" />Novo teste</button>
            <button type="button" className="btn ghost" onClick={off}>Desligar computador</button>
          </div>
          {open && <Callout icon="hourglass">{BUSY[open.kind]}{open.target ? ` ${open.target}.` : ''}{['renovar', 'teste'].includes(open.kind) ? ' Não mexa na janela do Sigma até terminar.' : ''}</Callout>}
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
