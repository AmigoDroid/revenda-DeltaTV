import { useEffect, useId, useState } from 'react';
import { rp } from '../api.js';
import { useFeature } from '../features.jsx';
import { ago, dateTime } from '../format.js';
import { Icon } from '../icons.jsx';
import { Badge, Callout, Empty, Field, LoadError, Page, notifyChanged, useLoad, useUi } from '../ui.jsx';
import { ownCodes } from './MoreCodes.jsx';
import { removeDns } from './removeDns.js';

export const STATE = {
  healthy: ['Online', 'ok'], slow: ['Lento', 'warn'], down: ['Fora do ar', 'bad'],
  suspect: ['Instável', 'warn'], checking: ['Verificando', 'info'], unknown: ['Aguardando medição', 'muted'],
};
const EVENT = { healthy: 'Voltou ao normal', slow: 'Ficou lento', down: 'Caiu', suspect: 'Falhou uma vez', checking: 'Voltou a responder', unknown: 'Sem medição' };
export const stateOf = (p) => p.health?.state || 'unknown';
const pct = (r) => (r?.samples > 0 && r.percent != null ? `${Number(r.percent).toFixed(r.percent >= 99.95 ? 0 : 1).replace('.', ',')}%` : '—');
const ms = (v) => (v != null ? `${Math.round(v).toLocaleString('pt-BR')} ms` : '—');
function minutes(m) {
  if (!m) return '0 min';
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60), r = m % 60;
  if (h < 48) return r ? `${h} h ${r} min` : `${h} h`;
  return `${Math.round(h / 24)} dias`;
}
const hourLabel = (iso) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

/** Endereço separado em partes, para mostrar porta e protocolo. */
function address(url) {
  try { const u = new URL(url); return { host: u.hostname, port: u.port || (u.protocol === 'https:' ? '443' : '80'), https: u.protocol === 'https:' }; } catch { return null; }
}

/** O erro técnico do monitor em português simples: [o que aconteceu, o que fazer]. */
export function explain(error, url) {
  const e = String(error || '');
  const port = address(url)?.port;
  if (!e) return null;
  if (/ENOTFOUND|EAI_AGAIN|ENODATA/i.test(e)) return ['O domínio não foi encontrado na internet.', 'Confira se o endereço está certo e se o domínio não venceu.'];
  if (/ECONNREFUSED/i.test(e)) return [`O servidor recusou a conexão na porta ${port || 'usada'}.`, 'Confira a porta do endereço. Se estiver certa, o programa do painel pode estar parado.'];
  if (/timeout|ETIMEDOUT/i.test(e)) return ['O servidor não respondeu a tempo.', 'Ele pode estar desligado, sem internet ou sobrecarregado. Fale com quem cuida do servidor.'];
  if (/EHOSTUNREACH|ENETUNREACH/i.test(e)) return ['Não há caminho de rede até o servidor.', 'Ele pode estar desligado ou sem internet. Fale com quem cuida do servidor.'];
  if (/cert|SSL|TLS|EPROTO/i.test(e)) return ['O certificado de segurança (HTTPS) está vencido ou com erro.', 'Peça para renovar o certificado, ou confira se o endereço deveria ser http.'];
  if (/ECONNRESET|socket hang up|EPIPE/i.test(e)) return ['O servidor cortou a conexão no meio.', 'Pode ser bloqueio ou sobrecarga. Fale com quem cuida do servidor.'];
  const code = e.match(/^HTTP (\d{3})/)?.[1];
  if (code) return [code >= 500 ? `O servidor respondeu com defeito interno (erro ${code}).` : `O servidor respondeu, mas recusou o acesso (erro ${code}).`, 'Fale com quem cuida do servidor e informe esse número.'];
  return ['O monitor não conseguiu acessar o servidor.', 'Confira o endereço ou fale com quem cuida do servidor.'];
}

/** Frase simples do que está acontecendo, para quem não é técnico. */
function summary(p, slowMs) {
  const s = stateOf(p), tvs = p.tvs?.total || 0;
  const tvTxt = tvs ? ` ${tvs} TV${tvs > 1 ? 's' : ''} configurada${tvs > 1 ? 's' : ''} neste DNS.` : '';
  if (s === 'down') {
    const since = p.health?.lastGoodAt ? ` (última resposta ${ago(p.health.lastGoodAt)})` : '';
    return [`Não está respondendo${since}.${tvTxt}${p.divertedCodes ? ` ${p.divertedCodes} código(s) já foram desviados para outro DNS.` : ''}`, 'bad'];
  }
  if (s === 'slow') return [`Responde, mas acima de ${ms(slowMs || 1200)}. Os canais podem demorar a abrir.`, 'warn'];
  if (s === 'suspect') return ['Falhou na última medição. Se falhar de novo, será marcado como fora do ar.', 'warn'];
  if (s === 'checking') return ['Voltou a responder; confirmando se ficou estável.', 'info'];
  if (s === 'healthy') {
    const falls = p.outage24h?.falls || 0;
    return [falls ? `Funcionando agora, mas caiu ${falls}x nas últimas 24 h (${minutes(p.outage24h.downMinutes)} fora do ar).` : 'Funcionando normalmente.', falls ? 'warn' : 'ok'];
  }
  return ['Ainda sem medição. Aguarde alguns minutos.', 'muted'];
}

// Quem está com problema aparece primeiro.
const RANK = { down: 0, suspect: 1, slow: 2, checking: 3, unknown: 4, healthy: 5 };
const tvCount = (n) => `${n} TV${n === 1 ? '' : 's'}`;

/** Saúde dos DNS da conta, com o que fazer em cada um. Atualiza sozinho a cada 30 s. */
export default function DnsHealth() {
  const { openDrawer, form, run, toast } = useUi();
  const load = useLoad(() => rp('/dns-health'));
  useEffect(() => { const t = setInterval(load.reload, 30000); return () => clearInterval(t); }, [load.reload]);
  const data = load.data;
  // Códigos, painéis e testes de cada DNS. Se algum não carregar, o resto da tela continua.
  const sigma = useFeature('integracao-sigma');
  const more = useLoad(async () => {
    const [codes, panels, trials, sig] = await Promise.all(['/codes', '/panels', '/trial-generators', sigma ? '/panels/integracao-sigma' : ''].map((x) => (x ? rp(x).catch(() => null) : null)));
    return { codes: codes?.data?.filter((c) => c.status !== 'revoked' && !c.revokedAt), panels: panels && [...(panels.panels || []), ...(sig?.panels || [])], trials: trials?.generators };
  }, [sigma]);
  const panelsOf = (id) => more.data?.panels?.filter((x) => x.dns?.some((d) => d.id === id));
  const extraOf = (p) => ({
    codes: more.data?.codes && ownCodes(more.data.codes, p.id), panels: panelsOf(p.id),
    trial: more.data?.trials && (more.data.trials.find((g) => g.providerId === p.id && g.trialConfigured !== false) || null),
    // Outro DNS no ar do mesmo painel IPTV: as contas dos clientes já existem lá.
    spare: providers.find((x) => x.id !== p.id && x.status !== 'disabled' && stateOf(x) === 'healthy' && panelsOf(p.id)?.some((n) => n.dns.some((d) => d.id === x.id))),
  });
  const providers = [...(data?.providers || [])].sort((a, b) => RANK[stateOf(a)] - RANK[stateOf(b)]);
  const down = providers.filter((p) => stateOf(p) === 'down').length;
  const ok = providers.filter((p) => stateOf(p) === 'healthy').length;
  const waiting = providers.filter((p) => stateOf(p) === 'unknown').length;
  const other = providers.length - ok - down - waiting;
  const falls7d = providers.reduce((n, p) => n + (p.outage7d?.falls || 0), 0);
  const live = providers.filter((p) => p.health?.latencyMs != null && stateOf(p) !== 'down');
  const avgLat = live.length ? live.reduce((n, p) => n + p.health.latencyMs, 0) / live.length : null;
  const details = (p) => openDrawer({ kicker: 'Saúde do DNS', title: p.name, meta: p.baseUrl, body: () => <Detail provider={p} slowMs={data?.slowMs} /> });
  const migrate = (p) => openDrawer({ kicker: 'Migrar TVs', title: `Tirar TVs de “${p.name}”`, meta: p.baseUrl,
    body: ({ close }) => <Migrate from={p} providers={providers} close={close} onDone={load.reload} /> });
  const remove = async (p) => {
    const text = (id) => { const x = providers.find((o) => o.id === id); return x && STATE[stateOf(x)][0].toLowerCase(); };
    if (await removeDns({ form, run, toast }, p, text)) { load.reload(); notifyChanged(); }
  };
  const affected = providers.filter((p) => stateOf(p) === 'down').reduce((n, p) => n + (p.tvs?.total || 0), 0);
  const checked = providers.map((p) => p.health?.lastCheckedAt).filter(Boolean).sort().pop();
  const many = (n, one, more_) => `${n} ${n === 1 ? one : more_}`;
  const [tone, icon, headline, detail] = down
    ? ['bad', 'circle-alert', many(down, 'servidor fora do ar', 'servidores fora do ar'), affected ? `${many(affected, 'TV pode estar', 'TVs podem estar')} sem canais agora.` : 'Nenhuma TV depende dele no momento.']
    : other ? ['warn', 'circle-alert', many(other, 'servidor pede atenção', 'servidores pedem atenção'), 'Os outros estão funcionando normalmente.']
      : !ok ? ['info', 'activity', 'Aguardando a primeira medição', 'O resultado aparece aqui em alguns minutos.']
        : ['ok', 'circle-check', waiting ? `${many(ok, 'servidor', 'servidores')} no ar` : 'Todos os servidores no ar', waiting ? `${waiting} ainda sem medição.` : falls7d ? `Houve ${many(falls7d, 'queda', 'quedas')} nos últimos 7 dias.` : 'Nenhuma queda nos últimos 7 dias.'];

  return (
    <Page title="Saúde da DNS" sub="Acompanhe os seus servidores e resolva os problemas aqui mesmo."
      actions={<><span className="mon-live"><i aria-hidden="true" />{checked ? `Medido ${ago(checked)}` : 'Aguardando medição'}</span><button type="button" className="btn" onClick={load.reload}><Icon name="refresh-cw" />Atualizar</button></>}>
      <LoadError load={load} />
      {data && !data.monitorEnabled && <Callout tone="warn">O monitor automático está desligado neste servidor. Os dados abaixo podem estar desatualizados.</Callout>}
      {data?.alerts?.some((a) => !a.resolvedAt) && <Callout tone="danger" icon="circle-alert">Várias TVs relataram falhas em: {[...new Set(data.alerts.filter((a) => !a.resolvedAt).map((a) => a.name))].join(', ')}.</Callout>}
      {data && !providers.length && <div className="card"><Empty icon="server" title="Nenhum DNS cadastrado" text="Cadastre um DNS em “Servidores e códigos”." /></div>}
      {!data && !load.error && <p className="muted">Carregando…</p>}

      {providers.length > 0 && <div className="mon">
        <section className={`card mon-now is-${tone}`} aria-label="Situação geral">
          <div className="mon-now-t"><span><Icon name={icon} /></span><div><h2>{headline}</h2><p>{detail}</p></div></div>
          <dl>
            <Num label="Funcionando" value={`${ok} de ${providers.length}`} />
            <Num label="TVs ligadas" value={data.totals ? data.totals.online : '—'} hint={data.totals ? `de ${data.totals.tvs}` : ''} />
            <Num label="Resposta média" value={ms(avgLat)} />
            <Num label="Quedas em 7 dias" value={falls7d} />
          </dl>
        </section>

        {providers.filter((p) => stateOf(p) === 'down').map((p) => <Incident key={p.id} p={p} spare={extraOf(p).spare} onMigrate={() => migrate(p)} onDetails={() => details(p)} />)}

        <section className="card mon-list" aria-label="Servidores">
          <div className="mon-cols" aria-hidden="true"><span>Servidor</span><span>Últimas 24 horas</span><span>No ar</span><span>Resposta</span><span>TVs</span></div>
          {providers.map((p) => <Server key={p.id} p={p} extra={extraOf(p)} slowMs={data.slowMs} auto={data.autoPriority}
            onDetails={() => details(p)} onMigrate={() => migrate(p)} onRemove={() => remove(p)} />)}
        </section>
      </div>}
    </Page>
  );
}

const Num = ({ label, value, hint }) => <div><dt>{label}</dt><dd>{value}{hint && <small> {hint}</small>}</dd></div>;

/** Servidor fora do ar: há quanto tempo, por quê e o que fazer. */
function Incident({ p, spare, onMigrate, onDetails }) {
  const tvs = p.tvs?.total;
  const since = (p.outage7d?.downNow !== false && p.outage7d?.lastFallAt) || p.health?.lastGoodAt;
  const why = explain(p.health?.lastError, p.baseUrl);
  return (
    <section className="card mon-inc" aria-label={`Incidente em ${p.name}`}>
      <div className="mon-inc-t">
        <h3>{p.name} está fora do ar{since && <span>{ago(since)}</span>}</h3>
        {why && <p><b>{why[0]}</b> {why[1]}</p>}
        {p.divertedCodes > 0 && <p>{p.divertedCodes === 1 ? '1 código já foi desviado' : `${p.divertedCodes} códigos já foram desviados`} para outro DNS.</p>}
        {tvs > 0 && spare && <p className="mon-spare"><Icon name="circle-check" className="icon--sm" /><span><b>{spare.name}</b> é do mesmo painel e está no ar. Você pode migrar estas TVs para ele.</span></p>}
      </div>
      <div className="mon-inc-a">
        {tvs !== 0 && <button type="button" className="btn primary" onClick={onMigrate}><Icon name="arrow-right" />{tvs ? `Migrar ${tvCount(tvs)}` : 'Migrar TVs'}</button>}
        <button type="button" className="btn" onClick={onDetails}>Ver histórico</button>
      </div>
    </section>
  );
}

/** Uma linha por servidor; abre com o gráfico, as quedas e os detalhes. */
function Server({ p, extra, slowMs, auto, onDetails, onMigrate, onRemove }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const s = stateOf(p);
  const [label, tone] = STATE[s] || STATE.unknown;
  const [text, textTone] = summary(p, slowMs);
  const day = p.availability?.['24h'];
  const tvs = p.tvs?.total;
  const up = day?.percent;
  return (
    <article className={`mon-srv${open ? ' is-open' : ''}`} aria-label={p.name}>
      <div className="mon-row">
        <div className="mon-id">
          <span className={`dnsh-dot is-${s}`} aria-hidden="true" />
          <div><button type="button" className="mon-name" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>{p.name}</button>
            <span className="mon-state"><Badge tone={tone}>{label}</Badge>{p.status === 'disabled' && <Badge>Desativado</Badge>}</span></div>
        </div>
        <div className="mon-bars">{p.hours?.some(Boolean) ? <HourStrip hours={p.hours} from={p.hoursFrom} /> : <span>Aguardando as primeiras medições</span>}</div>
        <div className="mon-n"><span>No ar</span><b className={up == null || up >= 98 ? '' : up < 90 ? 'is-bad' : 'is-warn'}>{pct(day)}</b></div>
        <div className="mon-n"><span>Resposta</span><b className={s === 'down' ? 'is-bad' : p.health?.latencyMs > (slowMs || 1200) ? 'is-warn' : ''}>{s === 'down' ? 'Sem resposta' : ms(p.health?.latencyMs)}</b></div>
        <div className="mon-n"><span>TVs</span><b>{tvs ?? '—'}</b></div>
        <div className="mon-act">
          {tvs !== 0 && <button type="button" className="btn small" onClick={onMigrate}>Migrar</button>}
          <button type="button" className="btn small mon-del" onClick={onRemove}>Apagar</button>
          <button type="button" className="btn small ghost icon-only mon-chev" aria-label={open ? `Fechar detalhes de ${p.name}` : `Abrir detalhes de ${p.name}`} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}><Icon name="chevron-down" className="icon--sm" /></button>
        </div>
      </div>
      {s !== 'down' && textTone === 'warn' && <p className="mon-say">{text}</p>}
      <div id={id} className="mon-open" hidden={!open}>{open && <Inside p={p} extra={extra} auto={auto} onDetails={onDetails} />}</div>
    </article>
  );
}

function Inside({ p, extra, auto, onDetails }) {
  const load = useLoad(() => rp(`/dns-health/${p.id}/detail`), [p.id]);
  const d = load.data;
  return <>
    <div className="mon-two">
      <section>
        <h3>Tempo de resposta nas últimas 24 horas</h3>
        {load.error ? <LoadError load={load} /> : !d ? <div className="mon-chart"><span className="skeleton" /></div> : <Latency hours={d.hours || []} limit={d.slowMs || 1200} />}
      </section>
      <section>
        <h3>Últimas quedas</h3>
        {load.error ? <p className="muted">Não carregou.</p> : !d ? <p className="muted">Carregando…</p> : !d.incidents?.length ? <p className="mon-ok"><Icon name="circle-check" className="icon--sm" />Nenhuma queda em 30 dias.</p> : (
          <ul className="mon-falls">{d.incidents.slice(0, 3).map((x, i) => <li key={i}><i className={x.endedAt ? '' : 'is-now'} aria-hidden="true" /><div><b>{x.endedAt ? `${minutes(x.minutes)} fora do ar` : `Fora do ar há ${minutes(x.minutes)}`}</b><span>{x.beforeWindow ? 'Começou há mais de 30 dias' : dateTime(x.startedAt)}</span></div></li>)}</ul>
        )}
        <button type="button" className="cl-link" onClick={onDetails}>Ver histórico de 30 dias</button>
      </section>
    </div>
    <Facts p={p} extra={extra} auto={auto} />
  </>;
}

/** Linha do tempo de resposta, com leitura ao passar o dedo ou o mouse. */
function Latency({ hours, limit }) {
  const [at, setAt] = useState(null);
  const vals = hours.map((h) => h.avgLatencyMs).filter((v) => v != null);
  if (!vals.length) return <p className="muted">O gráfico aparece quando o monitor começar a medir.</p>;
  const top = Math.max(...vals) * 1.25 || 1;
  const n = hours.length;
  const x = (i) => ((i + 0.5) / n) * 100;
  const y = (v) => 100 - (v / top) * 100;
  const runs = [];
  hours.forEach((h, i) => { if (h.avgLatencyMs == null) return; if (i && hours[i - 1].avgLatencyMs != null) runs[runs.length - 1].push([x(i), y(h.avgLatencyMs)]); else runs.push([[x(i), y(h.avgLatencyMs)]]); });
  const line = (r) => (r.length > 1 ? r : [[r[0][0] - 1, r[0][1]], [r[0][0] + 1, r[0][1]]]).map((q) => q.join(',')).join(' L');
  const move = (e) => { const r = e.currentTarget.getBoundingClientRect(); setAt(Math.max(0, Math.min(n - 1, Math.floor(((e.clientX - r.left) / r.width) * n)))); };
  const h = at == null ? null : hours[at];
  const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
  return <>
    <p className="mon-read">{h ? <><b>{ms(h.avgLatencyMs)}</b> às {hourLabel(h.at)}{h.percent != null ? `, ${String(h.percent).replace('.', ',')}% no ar` : ', sem medição'}</> : <><b>{ms(avg)}</b> em média, de {ms(Math.min(...vals))} a {ms(Math.max(...vals))}</>}</p>
    <div className="mon-chart" onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label={`Resposta média de ${ms(avg)} nas últimas 24 horas`}>
        {[25, 50, 75].map((g) => <line key={g} className="grid" x1="0" x2="100" y1={g} y2={g} />)}
        {hours.map((q, i) => (q.percent != null && q.percent < 90 ? <rect key={i} className="fall" x={(i / n) * 100} y="0" width={100 / n} height="100" /> : null))}
        {runs.map((r, i) => <g key={i}><path className="area" d={`M${line(r)} L${r[r.length - 1][0]},100 L${r[0][0]},100 Z`} /><path className="line" d={`M${line(r)}`} /></g>)}
        {limit < top && <line className="limit" x1="0" x2="100" y1={y(limit)} y2={y(limit)} />}
        {at != null && <line className="cursor" x1={x(at)} x2={x(at)} y1="0" y2="100" />}
      </svg>
      {h?.avgLatencyMs != null && <i className="dot" style={{ left: `${x(at)}%`, top: `${y(h.avgLatencyMs)}%` }} />}
    </div>
    <div className="mon-axis" aria-hidden="true">{[0, 6, 12, 18, n - 1].map((i) => <span key={i}>{hours[i] ? hourLabel(hours[i].at) : ''}</span>)}</div>
    {limit < top && <p className="mon-lim"><i aria-hidden="true" />Acima de {ms(limit)} é considerado lento</p>}
  </>;
}

/** O resto do que se sabe do DNS: quem usa, estabilidade e conexão. */
function Facts({ p, extra, auto }) {
  const at = address(p.baseUrl);
  const s = stateOf(p);
  const { code, more = [] } = extra.codes || {};
  const g = extra.trial;
  const o = p.outage7d;
  const groups = [
    ['Quem usa', [
      ['Código', !extra.codes ? '—' : code ? [code, ...more].map((c) => `${c.code} (${tvCount(c.activationCount || 0)})`).join(', ') : 'Nenhum código criado'],
      ['Painel IPTV', !extra.panels ? '—' : extra.panels.map((x) => x.name).join(', ') || 'Nenhum painel ligado'],
      ['Teste grátis', extra.trial === undefined ? '—' : !g ? 'Não configurado' : g.lastError ? 'Com erro' : g.enabled ? `Ligado, ${g.hours} h` : 'Desligado'],
      ...(p.effectivePriority ? [['Ordem de uso pelas TVs', `${p.effectivePriority}º${auto ? ', automática' : ''}`]] : []),
      ['TVs desligadas agora', p.tvs ? Math.max(0, p.tvs.total - p.tvs.online) : '—'],
    ]],
    ['Estabilidade', [
      ['No ar em 30 dias', pct(p.availability?.['30d'])],
      ['Fora do ar em 7 dias', o ? minutes(o.downMinutes) : '—'],
      ['Queda mais longa em 7 dias', !o ? '—' : o.longestMinutes ? minutes(o.longestMinutes) : 'Nenhuma'],
      ['Última queda', !o ? '—' : o.lastFallAt ? ago(o.lastFallAt) : 'Nenhuma em 7 dias'],
    ]],
    ['Conexão', [
      ['Endereço', p.baseUrl],
      ['Porta', at?.port || '—'],
      ['Protocolo', at ? (at.https ? 'HTTPS, com criptografia' : 'HTTP, sem criptografia') : '—'],
      ['Ping médio', ms(p.live?.meanPingMs)],
      s === 'healthy' ? ['Resposta do servidor', p.live?.httpStatus ? `Código ${p.live.httpStatus}` : '—'] : ['Última resposta boa', p.health?.lastGoodAt ? ago(p.health.lastGoodAt) : 'Nunca respondeu'],
      ...(p.divertedCodes ? [['Códigos desviados', p.divertedCodes]] : []),
      ...(p.health?.lastError && s !== 'healthy' ? [['Erro técnico', p.health.lastError]] : []),
    ]],
  ];
  return <div className="mon-facts">{groups.map(([title, rows]) => <section key={title}><h3>{title}</h3><dl>{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></section>)}</div>;
}

/** 24 barrinhas, uma por hora: verde no ar, amarelo lento, vermelho com falhas, cinza sem medição. */
function HourStrip({ hours = [], from }) {
  if (!hours.length) return null;
  const start = from ? new Date(from).getTime() : Date.now() - 23 * 3600e3;
  return (
    <div className="dnsh-strip-wrap">
      <div className="dnsh-strip" role="img" aria-label="Disponibilidade hora a hora nas últimas 24 horas">
        {hours.map((h, i) => {
          const t = start + i * 3600e3;
          const cls = !h ? 'none' : h.p < 90 ? 'bad' : h.p < 99 ? 'warn' : h.s > 50 ? 'slow' : 'ok';
          const tip = `${hourLabel(t)}: ${h ? `${String(h.p).replace('.', ',')}% no ar${h.s ? ` · ${h.s}% lento` : ''}` : 'sem medição'}`;
          return <span key={i} className={`dnsh-bar is-${cls}`} title={tip} />;
        })}
      </div>
    </div>
  );
}

function Detail({ provider, slowMs }) {
  const load = useLoad(() => rp(`/dns-health/${provider.id}/detail`), [provider.id]);
  const [tab, setTab] = useState('24h');
  const d = load.data;
  if (load.error) return <LoadError load={load} />;
  if (!d) return <p className="muted">Carregando…</p>;
  const limit = d.slowMs || slowMs || 1200;
  return (
    <div className="dnsh-detail">
      <div className="dnsh-kv">
        <div><span>Resposta (24 h)</span><b>{d.latency24h ? ms(d.latency24h.avg) : '—'}</b><small>{d.latency24h ? `mín. ${ms(d.latency24h.min)} · máx. ${ms(d.latency24h.max)}` : ''}</small></div>
        <div><span>Quedas (30 dias)</span><b>{d.outage30d.falls}</b><small>{d.outage30d.falls ? `mais longa ${minutes(d.outage30d.longestMinutes)}` : 'nenhuma'}</small></div>
        <div><span>Fora do ar (30 dias)</span><b>{minutes(d.outage30d.downMinutes)}</b><small>24 h: {minutes(d.outage24h.downMinutes)}</small></div>
      </div>

      <div className="dnsh-seg" role="tablist">
        <button type="button" role="tab" aria-selected={tab === '24h'} onClick={() => setTab('24h')}>Últimas 24 h</button>
        <button type="button" role="tab" aria-selected={tab === '30d'} onClick={() => setTab('30d')}>Últimos 30 dias</button>
      </div>
      {tab === '24h'
        ? <Chart points={d.hours.map((h) => ({ ...h, label: hourLabel(h.at) }))} limit={limit} every={6} />
        : <Chart points={d.days.map((x) => ({ ...x, label: x.day.slice(8, 10) + '/' + x.day.slice(5, 7) }))} limit={limit} every={5} />}
      <p className="dnsh-legend"><span><i className="is-ok" />Sem falhas</span><span><i className="is-warn" />Algumas falhas</span><span><i className="is-bad" />Muitas falhas</span><span><i className="is-none" />Sem medição</span></p>

      <h3 className="dnsh-h3">Quedas</h3>
      {!d.incidents.length ? <p className="muted">Nenhuma queda nos últimos 30 dias.</p> : (
        <ul className="dnsh-incidents">
          {d.incidents.map((x, i) => (
            <li key={i}>
              <span className={`dnsh-dot ${x.endedAt ? 'is-healthy' : 'is-down'}`} />
              <div>
                <b>{x.endedAt ? `Ficou ${minutes(x.minutes)} fora do ar` : `Fora do ar há ${minutes(x.minutes)}`}</b>
                <small>{x.beforeWindow ? 'Antes de 30 dias' : dateTime(x.startedAt)}{x.endedAt ? ` → ${dateTime(x.endedAt)}` : ' → ainda fora'}</small>
              </div>
            </li>
          ))}
        </ul>
      )}

      <h3 className="dnsh-h3">Todas as mudanças</h3>
      {!d.events.length ? <p className="muted">Sem mudanças registradas.</p> : (
        <ul className="dnsh-events">
          {d.events.map((e, i) => {
            const [, tone] = STATE[e.state] || STATE.unknown;
            return <li key={i}><span className="muted">{dateTime(e.occurredAt)}</span><Badge tone={tone}>{EVENT[e.state] || e.state}</Badge><span className="muted">{e.latencyMs != null ? ms(e.latencyMs) : ''}</span></li>;
          })}
        </ul>
      )}
    </div>
  );
}

/** Em cima: % no ar por período (barras). Embaixo: tempo de resposta médio (linha), com o limite de lentidão tracejado. */
function Chart({ points, limit, every }) {
  if (!points.length || points.every((p) => !p.probes)) return <Empty icon="activity" title="Sem medições" text="O gráfico aparece quando o monitor começar a medir." />;
  const W = 440, L = 44, R = 6, plotW = W - L - R, bw = plotW / points.length;
  const A0 = 18, AH = 50;            // faixa "no ar"
  const T0 = A0 + AH + 30, TH = 96;  // faixa "tempo de resposta"
  const H = T0 + TH + 22;
  const maxLat = Math.max(limit * 1.2, ...points.map((p) => p.avgLatencyMs || 0));
  const ly = (v) => T0 + TH - (v / maxLat) * TH;
  const cx = (i) => L + i * bw + bw / 2;
  const segs = [];
  let cur = [];
  points.forEach((p, i) => { if (p.avgLatencyMs != null) cur.push([cx(i), ly(p.avgLatencyMs)]); else if (cur.length) { segs.push(cur); cur = []; } });
  if (cur.length) segs.push(cur);
  const anchor = (i) => (i === 0 ? 'start' : i >= points.length - every / 2 ? 'end' : 'middle');
  const tx = (i) => (i === 0 ? L : cx(i));
  return (
    <svg className="dnsh-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Disponibilidade e tempo de resposta">
      <text className="sec" x={0} y={12}>No ar</text>
      <text className="axis" x={L - 6} y={A0 + 8} textAnchor="end">100%</text>
      <text className="axis" x={L - 6} y={A0 + AH} textAnchor="end">0%</text>
      {points.map((p, i) => {
        const h = p.percent != null ? Math.max(2, (p.percent / 100) * AH) : AH;
        const cls = p.percent == null ? 'none' : p.percent < 90 ? 'bad' : p.percent < 99 ? 'warn' : 'ok';
        return (
          <rect key={i} className={`bar is-${cls}`} x={L + i * bw + 0.75} y={A0 + AH - h} width={Math.max(1, bw - 1.5)} height={h} rx="1.5">
            <title>{`${p.label}: ${p.percent != null ? `${String(p.percent).replace('.', ',')}% no ar` : 'sem medição'}`}</title>
          </rect>
        );
      })}
      <text className="sec" x={0} y={T0 - 12}>Tempo de resposta</text>
      <line className="grid" x1={L} x2={W - R} y1={T0 + TH} y2={T0 + TH} />
      <text className="axis" x={L - 6} y={T0 + 8} textAnchor="end">{Math.round(maxLat / 100) / 10}s</text>
      <text className="axis" x={L - 6} y={T0 + TH} textAnchor="end">0</text>
      <line className="limit" x1={L} x2={W - R} y1={ly(limit)} y2={ly(limit)} />
      <text className="limit-label" x={W - R} y={ly(limit) + 12} textAnchor="end">lento acima de {ms(limit)}</text>
      {segs.map((sg, i) => (sg.length > 1
        ? <polyline key={i} className="lat" points={sg.map((q) => q.join(',')).join(' ')} />
        : <circle key={i} className="lat-dot" cx={sg[0][0]} cy={sg[0][1]} r="2.5" />))}
      {points.map((p, i) => (p.avgLatencyMs != null ? (
        <rect key={`h${i}`} x={L + i * bw} y={T0} width={bw} height={TH} fill="transparent"><title>{`${p.label}: ${ms(p.avgLatencyMs)}`}</title></rect>
      ) : null))}
      {points.map((p, i) => (i % every === 0 ? <text key={`t${i}`} className="tick" x={tx(i)} y={H - 4} textAnchor={anchor(i)}>{p.label}</text> : null))}
    </svg>
  );
}

/* ---------------- Migrar TVs de um DNS para outro ---------------- */
const HEALTH_TXT = { healthy: 'Online', slow: 'Lento', down: 'Fora do ar', suspect: 'Instável', checking: 'Verificando', unknown: 'Sem medição' };

function Migrate({ from, providers, close, onDone }) {
  const { toast } = useUi();
  const targets = providers.filter((x) => x.id !== from.id && x.status !== 'disabled');
  const best = [...targets].sort((a, b) => (stateOf(a) === 'healthy' ? 0 : stateOf(a) === 'down' ? 2 : 1) - (stateOf(b) === 'healthy' ? 0 : stateOf(b) === 'down' ? 2 : 1))[0];
  const [toId, setToId] = useState(best?.id || '');
  const [mode, setMode] = useState('all');
  const [codes, setCodes] = useState([]);
  const [tvs, setTvs] = useState([]);
  const [preview, setPreview] = useState(null);
  const [checking, setChecking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [force, setForce] = useState(false);
  const [done, setDone] = useState(null);
  const to = targets.find((x) => x.id === toId);

  const body = () => ({ toId, ...(mode === 'codes' ? { codeIds: codes } : mode === 'tvs' ? { activationIds: tvs } : {}) });
  const ready = toId && (mode === 'all' || (mode === 'codes' ? codes.length : tvs.length));
  // Qualquer mudança invalida a verificação anterior.
  useEffect(() => { setPreview(null); setForce(false); }, [toId, mode, codes, tvs]);
  // A lista de códigos vem da prévia "tudo" (sem testar o que ainda não foi escolhido).
  const base = useLoad(() => (toId && mode === 'codes' ? rp(`/dns-health/${from.id}/migrate/preview`, { method: 'POST', body: { toId } }) : Promise.resolve(null)), [toId, mode === 'codes']);

  const check = async () => {
    setChecking(true);
    try { setPreview(await rp(`/dns-health/${from.id}/migrate/preview`, { method: 'POST', body: body() })); }
    catch (e) { toast(e.message, 'bad'); }
    finally { setChecking(false); }
  };
  const go = async () => {
    setBusy(true);
    try {
      const r = await rp(`/dns-health/${from.id}/migrate`, { method: 'POST', body: { ...body(), ...(force ? { force: true } : {}) } });
      setDone(r);
      toast(`${r.moved} TV(s) migrada(s) para ${r.to}.`);
      notifyChanged(); onDone?.();
    } catch (e) { toast(e.message, 'bad'); }
    finally { setBusy(false); }
  };
  const moveCodesOf = () => { const ids = [...new Set((preview?.selected?.blocked || []).map((b) => b.codeId).filter(Boolean))]; setCodes(ids); setMode('codes'); };

  if (!targets.length) return (
    <div className="mig">
      <div className="mig-done">
        <Icon name="server" className="icon--xl" />
        <h3>Falta um DNS para receber as TVs</h3>
        <p>Você não tem outro DNS ativo. Cadastre ou ative outro em “Servidores e códigos” e volte aqui para migrar.</p>
      </div>
      <a className="btn primary" href="#/codigos" onClick={close}>Ir para Servidores e códigos</a>
    </div>
  );

  if (done) {
    return (
      <div className="mig">
        <div className="mig-done">
          <Icon name="circle-check" className="icon--xl" />
          <h3>{done.moved} TV{done.moved === 1 ? '' : 's'} migrada{done.moved === 1 ? '' : 's'} para “{done.to}”</h3>
          {done.codes > 0 && <p>{done.codes} código{done.codes === 1 ? '' : 's'} também passa{done.codes === 1 ? '' : 'm'} a usar “{done.to}”: novas ativações já entram no DNS novo.</p>}
          <p className="muted">As TVs ligadas recebem o aviso agora e trocam sozinhas. As desligadas trocam na próxima vez que abrirem o app.</p>
          {done.skipped > 0 && <Callout tone="warn">{done.skipped} TV(s) não foram movidas porque o código delas não permite “{done.to}”.</Callout>}
        </div>
        <button type="button" className="btn primary" onClick={close}>Fechar</button>
      </div>
    );
  }

  const cred = preview?.credentials;
  const credState = !cred || !cred.tested ? null : cred.ok === cred.tested ? 'ok' : cred.ok > 0 ? 'warn' : 'bad';
  const blockedAll = mode === 'tvs' && preview?.selected && preview.selected.movable === 0;
  const count = !preview ? null : mode === 'all' ? preview.tvs : mode === 'codes' ? preview.selected?.tvs : preview.selected?.movable;
  const destDown = stateOf(to || {}) === 'down';
  const needForce = credState === 'bad';

  return (
    <div className="mig">
      <p className="muted mig-intro">As TVs continuam com a mesma conta (usuário e senha). Use para trocar para outro endereço do <b>mesmo painel</b>: um DNS reserva, um domínio novo, etc.</p>

      <Field label="Para qual DNS?">
        <select value={toId} onChange={(e) => setToId(e.target.value)}>
          {targets.map((x) => <option key={x.id} value={x.id}>{x.name} ({(HEALTH_TXT[stateOf(x)] || '').toLowerCase()}{x.health?.latencyMs != null && stateOf(x) !== 'down' ? `, ${ms(x.health.latencyMs)}` : ''})</option>)}
        </select>
      </Field>
      {destDown && <Callout tone="danger" icon="circle-alert">“{to?.name}” está fora do ar agora. Escolha outro DNS.</Callout>}

      <div className="mig-modes" role="radiogroup" aria-label="O que migrar">
        <Mode value="all" mode={mode} setMode={setMode} title={`Todas as TVs (${from.tvs?.total ?? 0})`}
          text="Move as TVs e também os códigos que usam este DNS. Recomendado quando o DNS acabou ou foi trocado." />
        <Mode value="codes" mode={mode} setMode={setMode} title="Escolher códigos" text="Move só as TVs ativadas pelos códigos escolhidos (e os próprios códigos)." />
        <Mode value="tvs" mode={mode} setMode={setMode} title="Escolher TVs" text="Move TVs específicas. Só funciona quando o código da TV permite o DNS de destino." />
      </div>

      {mode === 'codes' && (
        <div className="mig-pick">
          {base.error ? <LoadError load={base} /> : !base.data ? <p className="muted">Carregando códigos…</p> : !base.data.codeList.length ? <p className="muted">Nenhum código usa este DNS.</p> :
            base.data.codeList.map((c) => (
              <label key={c.id} className="mig-row">
                <input type="checkbox" checked={codes.includes(c.id)} onChange={(e) => setCodes((v) => (e.target.checked ? [...v, c.id] : v.filter((x) => x !== c.id)))} />
                <span><b className="mono">{c.code}</b>{c.label ? <span className="muted"> · {c.label}</span> : null}</span>
                <span className="muted">{c.tvs} TV{c.tvs === 1 ? '' : 's'}</span>
              </label>
            ))}
        </div>
      )}
      {mode === 'tvs' && <TvPicker fromId={from.id} value={tvs} onChange={setTvs} />}

      {preview && (
        <div className="mig-preview">
          <h4>Verificação</h4>
          <ul>
            <li className={`tone-${stateOf(to || {}) === 'healthy' ? 'ok' : destDown ? 'bad' : 'warn'}`}>
              <Icon name={destDown ? 'circle-alert' : 'server'} />
              <span>Destino “{preview.to.name}”: <b>{HEALTH_TXT[preview.targetHealth?.state] || 'sem medição'}</b>{preview.targetHealth?.latencyMs != null && preview.targetHealth.state !== 'down' ? ` (${ms(preview.targetHealth.latencyMs)})` : ''}</span>
            </li>
            {cred && (
              <li className={`tone-${credState || 'muted'}`}>
                <Icon name={credState === 'ok' ? 'circle-check' : credState === 'bad' ? 'circle-alert' : 'info'} />
                <span>{!cred.tested ? 'Nenhuma conta para testar.'
                  : credState === 'ok' ? <>Contas testadas no destino: <b>{cred.ok} de {cred.tested} funcionaram</b>.</>
                    : cred.ok > 0 ? <>Só <b>{cred.ok} de {cred.tested}</b> contas funcionaram no destino. Algumas TVs podem ficar sem sinal.</>
                      : cred.invalid ? <>Nenhuma das {cred.tested} contas testadas funcionou no destino. <b>Parece outro painel</b>: as TVs ficariam sem sinal.</>
                        : <>O destino não respondeu ao teste das contas ({cred.tested} testadas).</>}</span>
              </li>
            )}
            <li><Icon name="tv" /><span>Serão migradas <b>{count ?? 0} TV{count === 1 ? '' : 's'}</b>{mode !== 'tvs' && (mode === 'all' ? preview.codes : preview.selected?.codes) ? <> e <b>{mode === 'all' ? preview.codes : preview.selected.codes} código(s)</b></> : null}.</span></li>
          </ul>
          {mode === 'tvs' && preview.selected?.blockedTotal > 0 && (
            <Callout tone="warn">
              {preview.selected.blockedTotal} TV(s) usam um código que só permite este DNS ({[...new Set(preview.selected.blocked.map((b) => b.code).filter(Boolean))].join(', ')}). Se mudar só a TV, ela volta sozinha para o DNS antigo.
              {' '}<button type="button" className="link-btn" onClick={moveCodesOf}>Mover esses códigos inteiros</button>
            </Callout>
          )}
          {needForce && (
            <label className="mig-force"><input type="checkbox" checked={force} onChange={(e) => setForce(e.target.checked)} /> Migrar mesmo assim (eu sei que o destino é do mesmo painel)</label>
          )}
        </div>
      )}

      <div className="mig-actions">
        <button type="button" className="btn" onClick={close}>Cancelar</button>
        {!preview
          ? <button type="button" className="btn primary" disabled={!ready || destDown || checking} onClick={check}>{checking ? 'Verificando…' : 'Verificar antes de migrar'}</button>
          : <button type="button" className="btn primary" disabled={busy || destDown || blockedAll || !count || (needForce && !force)} onClick={go}>{busy ? 'Migrando…' : `Migrar ${count ?? 0} TV${count === 1 ? '' : 's'}`}</button>}
      </div>
    </div>
  );
}

const Mode = ({ value, mode, setMode, title, text }) => (
  <label className={`mig-mode ${mode === value ? 'on' : ''}`}>
    <input type="radio" name="mig-mode" value={value} checked={mode === value} onChange={() => setMode(value)} />
    <span><b>{title}</b><small>{text}</small></span>
  </label>
);

function TvPicker({ fromId, value, onChange }) {
  const [term, setTerm] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState([]);
  useEffect(() => { const t = setTimeout(() => { setQ(term.trim()); setPage(1); }, 350); return () => clearTimeout(t); }, [term]);
  const load = useLoad(() => rp(`/dns-health/${fromId}/migrate/tvs`, { query: { q, page } }), [fromId, q, page]);
  useEffect(() => { if (load.data) setRows((r) => (page === 1 ? load.data.data : [...r, ...load.data.data])); }, [load.data, page]);
  const meta = load.data?.meta;
  const toggle = (id, on) => onChange(on ? [...new Set([...value, id])] : value.filter((x) => x !== id));
  const allShown = rows.length > 0 && rows.every((r) => value.includes(r.id));
  return (
    <div className="mig-pick">
      <Field label="Procurar" icon="search"><input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="MAC, nome do cliente ou código" /></Field>
      <div className="mig-pick-head">
        <label className="mig-row mig-row--all"><input type="checkbox" checked={allShown} onChange={(e) => onChange(e.target.checked ? [...new Set([...value, ...rows.map((r) => r.id)])] : value.filter((x) => !rows.some((r) => r.id === x)))} /><span>Marcar as que aparecem</span></label>
        <span className="muted">{value.length} escolhida{value.length === 1 ? '' : 's'}</span>
      </div>
      {load.error ? <LoadError load={load} /> : !rows.length && !load.data ? <p className="muted">Carregando…</p> : !rows.length ? <p className="muted">Nenhuma TV encontrada.</p> : (
        <div className="mig-list">
          {rows.map((r) => {
            const online = r.lastSeenAt && Date.now() - new Date(r.lastSeenAt).getTime() < 5 * 60e3;
            return (
              <label key={r.id} className="mig-row">
                <input type="checkbox" checked={value.includes(r.id)} onChange={(e) => toggle(r.id, e.target.checked)} />
                <span><b>{r.clientName || 'Sem nome'}</b><small className="muted mono">{r.mac}{r.code ? ` · código ${r.code}` : ''}</small></span>
                <span className={`mig-online ${online ? 'on' : ''}`}>{online ? 'Online' : r.lastSeenAt ? ago(r.lastSeenAt) : 'Nunca'}</span>
              </label>
            );
          })}
        </div>
      )}
      {meta && meta.page < meta.totalPages && <button type="button" className="btn small" onClick={() => setPage((x) => x + 1)}>Carregar mais ({meta.total - rows.length})</button>}
    </div>
  );
}
