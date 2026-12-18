import { useEffect } from 'react';
import { rp } from '../api.js';
import { ago, dateTime } from '../format.js';
import { Badge, Callout, Page, RowActions, Table, useLoad, useUi } from '../ui.jsx';

const STATE = { healthy: ['Online', 'ok'], slow: ['Lento', 'warn'], down: ['Fora do ar', 'bad'], unknown: ['Aguardando medição', 'muted'] };
const EVENT = { healthy: 'voltou ao normal', slow: 'ficou lento', down: 'caiu', unknown: 'sem medição' };

/** Saúde dos DNS da conta (mesmos dados do painel Parceiro). Atualiza sozinho a cada 30 s. */
export default function DnsHealth() {
  const { openDrawer } = useUi();
  const load = useLoad(() => rp('/dns-health'));
  useEffect(() => { const t = setInterval(load.reload, 30000); return () => clearInterval(t); }, [load.reload]);
  const data = load.data;

  const history = (p) => openDrawer({ kicker: 'Histórico', title: p.name, meta: p.baseUrl, body: () => <History id={p.id} /> });

  return (
    <Page title="Saúde da DNS" sub="Situação dos seus servidores: online, lento ou fora do ar, e a latência medida pelo monitor da DeltaTV."
      actions={<button type="button" className="btn" onClick={load.reload}>Atualizar</button>}>
      {data && !data.monitorEnabled && <Callout tone="warn">O monitor automático está desligado neste servidor. Os dados abaixo podem estar desatualizados.</Callout>}
      {data?.alerts?.length > 0 && <Callout tone="warn">{data.alerts.length} alerta(s) de qualidade: várias TVs relataram falhas em um dos servidores.</Callout>}
      <Table load={load} rows={data?.providers || []} emptyIcon="server" emptyTitle="Nenhum DNS cadastrado" emptyText="Cadastre um DNS em “DNS e códigos”." columns={[
        ['Servidor', (p) => <div className="cell-person"><b>{p.name}</b><span className="muted mono">{p.baseUrl}</span></div>],
        ['Situação', (p) => { const [t, tone] = STATE[p.health?.state || 'unknown'] || STATE.unknown; return <Badge tone={tone}>{t}</Badge>; }],
        ['Latência', (p) => (p.health?.latencyMs != null ? `${Math.round(p.health.latencyMs)} ms` : '—')],
        ['Disponibilidade', (p) => {
          const pct = (r) => (r?.samples > 0 && r.percent != null ? `${Number(r.percent).toFixed(1)}%` : '—');
          const a = p.availability;
          return a ? <div className="cell-person"><b>{pct(a['24h'])}</b><span className="muted">24 h · 7 d {pct(a['7d'])} · 30 d {pct(a['30d'])}</span></div> : '—';
        }],
        ['Última medição', (p) => ago(p.health?.lastCheckedAt)],
        ['Último erro', (p) => p.health?.lastError ? <span className="muted">{p.health.lastError}</span> : <span className="muted">Nenhum</span>],
        ['Ações', (p) => <RowActions items={[{ label: 'Histórico', onClick: () => history(p) }]} />],
      ]} />
    </Page>
  );
}

function History({ id }) {
  const load = useLoad(() => rp(`/dns-health/${id}/history`));
  const rows = load.data?.data || [];
  return (
    <Table load={load} rows={rows} emptyIcon="activity" emptyTitle="Sem ocorrências" emptyText="Quedas e recuperações aparecem aqui." columns={[
      ['Quando', (e) => dateTime(e.occurredAt)],
      ['Evento', (e) => { const [t, tone] = STATE[e.state] || STATE.unknown; return <Badge tone={tone}>{EVENT[e.state] || t}</Badge>; }],
      ['Latência', (e) => (e.latencyMs != null ? `${Math.round(e.latencyMs)} ms` : '—')],
    ]} />
  );
}
