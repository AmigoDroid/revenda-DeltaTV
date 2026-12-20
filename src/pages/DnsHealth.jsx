import { useEffect, useState } from 'react';
import { rp } from '../api.js';
import { ago, dateTime } from '../format.js';
import { Icon } from '../icons.jsx';
import { Badge, Callout, Empty, LoadError, Page, Stat, useLoad, useUi } from '../ui.jsx';

const STATE = {
  healthy: ['Online', 'ok'], slow: ['Lento', 'warn'], down: ['Fora do ar', 'bad'],
  suspect: ['Instável', 'warn'], checking: ['Verificando', 'info'], unknown: ['Aguardando medição', 'muted'],
};
const EVENT = { healthy: 'Voltou ao normal', slow: 'Ficou lento', down: 'Caiu', suspect: 'Falhou uma vez', checking: 'Voltou a responder', unknown: 'Sem medição' };
const stateOf = (p) => p.health?.state || 'unknown';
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

/** Saúde dos DNS da conta. Atualiza sozinho a cada 30 s. */
export default function DnsHealth() {
  const { openDrawer } = useUi();
  const load = useLoad(() => rp('/dns-health'));
  useEffect(() => { const t = setInterval(load.reload, 30000); return () => clearInterval(t); }, [load.reload]);
  const data = load.data;
  const providers = data?.providers || [];
  const counts = providers.reduce((a, p) => { const s = stateOf(p); a[s === 'healthy' ? 'ok' : s === 'down' ? 'down' : 'other'] += 1; return a; }, { ok: 0, down: 0, other: 0 });
  const falls7d = providers.reduce((n, p) => n + (p.outage7d?.falls || 0), 0);
  const live = providers.filter((p) => p.health?.latencyMs != null && stateOf(p) !== 'down');
  const avgLat = live.length ? live.reduce((n, p) => n + p.health.latencyMs, 0) / live.length : null;
  const details = (p) => openDrawer({ kicker: 'Saúde do DNS', title: p.name, meta: p.baseUrl, body: () => <Detail provider={p} slowMs={data?.slowMs} /> });

  return (
    <Page title="Saúde da DNS" sub="Como estão os seus servidores agora e nos últimos dias: quedas, lentidão, tempo fora do ar e quantas TVs dependem de cada um."
      actions={<button type="button" className="btn" onClick={load.reload}><Icon name="refresh-cw" />Atualizar</button>}>
      <LoadError load={load} />
      {data && !data.monitorEnabled && <Callout tone="warn">O monitor automático está desligado neste servidor. Os dados abaixo podem estar desatualizados.</Callout>}
      {data?.alerts?.some((a) => !a.resolvedAt) && <Callout tone="danger" icon="circle-alert">Várias TVs relataram falhas em: {[...new Set(data.alerts.filter((a) => !a.resolvedAt).map((a) => a.name))].join(', ')}.</Callout>}

      {providers.length > 0 && (
        <div className="stats stats--4 dnsh-stats">
          <Stat label="DNS funcionando" value={`${counts.ok} de ${providers.length}`} hint={counts.down ? `${counts.down} fora do ar${counts.other ? ` · ${counts.other} com atenção` : ''}` : counts.other ? `${counts.other} com atenção` : 'Todos no ar'} tone={counts.down ? 'danger' : counts.other ? 'neutral' : 'ok'} />
          <Stat label="TVs usando seus DNS" value={data?.totals?.tvs ?? '—'} hint={data?.totals ? `${data.totals.online} online agora` : ''} />
          <Stat label="Quedas em 7 dias" value={falls7d} hint={falls7d ? `Somando ${minutes(providers.reduce((n, p) => n + (p.outage7d?.downMinutes || 0), 0))} fora do ar` : 'Nenhuma queda'} tone={falls7d ? 'danger' : 'ok'} />
          <Stat label="Resposta média" value={avgLat != null ? ms(avgLat) : '—'} hint={data?.slowMs ? `Lento acima de ${ms(data.slowMs)}` : ''} />
        </div>
      )}

      {data && !providers.length && <div className="card"><Empty icon="server" title="Nenhum DNS cadastrado" text="Cadastre um DNS em “DNS e códigos”." /></div>}
      {!data && !load.error && <p className="muted">Carregando…</p>}

      <div className="dnsh-list">
        {providers.map((p) => <ServerCard key={p.id} p={p} slowMs={data?.slowMs} auto={data?.autoPriority} onDetails={() => details(p)} />)}
      </div>
    </Page>
  );
}

function ServerCard({ p, slowMs, auto, onDetails }) {
  const s = stateOf(p);
  const [label, tone] = STATE[s] || STATE.unknown;
  const [text, textTone] = summary(p, slowMs);
  const a = p.availability || {};
  return (
    <article className={`card dnsh-card is-${s}`}>
      <header className="dnsh-head">
        <div className="dnsh-title">
          <span className={`dnsh-dot is-${s}`} aria-hidden="true" />
          <div><h2>{p.name}</h2><span className="muted mono">{p.baseUrl}</span></div>
        </div>
        <div className="dnsh-badges">
          {p.effectivePriority && <span className="dnsh-order" title={auto ? 'Ordem automática: o mais rápido e estável vem primeiro' : 'Ordem em que as TVs tentam os DNS'}>{p.effectivePriority}º na fila</span>}
          <Badge tone={tone}>{label}</Badge>
        </div>
      </header>
      <p className={`dnsh-say tone-${textTone}`}>{text}</p>

      <div className="dnsh-metrics">
        <Metric label="Resposta agora" value={s === 'down' ? '—' : ms(p.health?.latencyMs)}
          hint={p.live?.pingMs != null ? `Ping ${ms(p.live.pingMs)}` : p.health?.lastCheckedAt ? `Medido ${ago(p.health.lastCheckedAt)}` : ''}
          tone={s === 'down' ? 'bad' : p.health?.latencyMs > (slowMs || 1200) ? 'warn' : ''} />
        <Metric label="No ar (24 h)" value={pct(a['24h'])} hint={`7 dias ${pct(a['7d'])} · 30 dias ${pct(a['30d'])}`}
          tone={a['24h']?.percent != null && a['24h'].percent < 98 ? (a['24h'].percent < 90 ? 'bad' : 'warn') : ''} />
        <Metric label="Quedas" value={`${p.outage24h?.falls ?? 0} hoje`} hint={`${p.outage7d?.falls ?? 0} em 7 dias${p.outage7d?.lastFallAt ? ` · última ${ago(p.outage7d.lastFallAt)}` : ''}`}
          tone={p.outage24h?.falls ? 'bad' : ''} />
        <Metric label="Fora do ar" value={minutes(p.outage24h?.downMinutes)} hint={`${minutes(p.outage7d?.downMinutes)} em 7 dias`} tone={p.outage24h?.downMinutes ? 'bad' : ''} />
        <Metric label="TVs neste DNS" value={p.tvs?.total ?? 0} hint={`${p.tvs?.online ?? 0} online agora`} />
      </div>

      <HourStrip hours={p.hours} from={p.hoursFrom} />

      {(p.health?.lastError || (s === 'down' && p.health?.lastGoodAt)) && (
        <div className="dnsh-error">
          <Icon name="circle-alert" />
          <span>{p.health?.lastError ? <>Último erro: <b>{p.health.lastError}</b></> : null}{p.health?.lastGoodAt && s !== 'healthy' ? ` · Funcionou pela última vez ${ago(p.health.lastGoodAt)}` : ''}</span>
        </div>
      )}
      <footer className="dnsh-foot">
        <span className="muted">{p.health?.lastCheckedAt ? `Última medição ${ago(p.health.lastCheckedAt)}` : 'Sem medição ainda'}</span>
        <button type="button" className="btn" onClick={onDetails}><Icon name="activity" />Ver gráfico e histórico</button>
      </footer>
    </article>
  );
}

const Metric = ({ label, value, hint, tone }) => (
  <div className={`dnsh-metric ${tone ? `tone-${tone}` : ''}`}><span>{label}</span><b>{value}</b>{hint && <small>{hint}</small>}</div>
);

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
      <div className="dnsh-strip-legend"><span>24 h atrás</span><span>agora</span></div>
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
