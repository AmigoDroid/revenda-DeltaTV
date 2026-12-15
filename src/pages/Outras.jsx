import { useState } from 'react';
import { api } from '../lib/api.js';
import { fmtDateTime, fmtDay, fmtMoney, monthsLabel } from '../lib/format.js';
import { Badge, Empty, ListItem, LoadError, PageHead, Pager, Skeleton, Stat, useLoad } from '../ui.jsx';

const TableCard = ({ head, children, empty, loading, cols }) => (
  <div className="table-wrap">
    <table className="table"><thead><tr>{head}</tr></thead><tbody>{loading ? <Skeleton rows={5} cols={cols} /> : children}</tbody></table>
    {empty}
  </div>
);

export function Revendedores() {
  const [page, setPage] = useState(1);
  const d = useLoad(() => api('/partner/network', { query: { page, pageSize: 50 } }), [page]);
  const n = d.data, rows = n?.children || [];
  return (
    <section className="page">
      <PageHead title="Minhas revendas" />
      <LoadError error={d.error} onRetry={d.reload} />
      <div className="stats stats--compact"><Stat label="Revendas diretas" value={n ? n.childrenTotal ?? rows.length : '—'} hint="Sob sua gestão" tone="accent" icon="users" /></div>
      <TableCard loading={d.loading} cols={4} head={<><th>Revenda</th><th>Tipo</th><th>Equipe</th><th>Status</th></>}
        empty={n && !rows.length && <Empty icon="briefcase" title="Nenhuma revenda na sua rede" text="As revendas convidadas por você aparecem aqui." />}>
        {rows.map((c) => (
          <tr key={c.id}><td><div className="cell-person"><b>{c.name || '—'}</b><small>{c.email}</small></div></td>
            <td>{c.distribution_role === 'master' ? 'Submaster' : 'Revenda'}</td><td>{c.children_count || 0}</td><td><Badge status={c.effectiveStatus || c.status} /></td></tr>
        ))}
      </TableCard>
      <Pager meta={{ page, totalPages: Math.ceil((n?.childrenTotal || 0) / (n?.childrenPageSize || 50)) }} onPage={setPage} />
    </section>
  );
}

export function Dns() {
  const d = useLoad(() => api('/partner/providers'));
  const rows = d.data?.data || [];
  return (
    <section className="page">
      <PageHead title="DNS" />
      <LoadError error={d.error} onRetry={d.reload} />
      <TableCard loading={d.loading} cols={4} head={<><th>Nome</th><th>Endereço</th><th>Prioridade</th><th>Status</th></>}
        empty={d.data && !rows.length && <Empty icon="server" title="Nenhum servidor cadastrado" text="Os servidores (DNS) da sua conta aparecem aqui." />}>
        {rows.map((p) => (
          <tr key={p.id}><td><b>{p.name}</b></td><td className="mono">{p.baseUrl || '—'}</td><td>{p.priority ?? '—'}</td>
            <td><Badge status={p.status === 'disabled' ? 'blocked' : 'active'} label={p.status === 'disabled' ? 'Desativado' : 'Ativo'} /></td></tr>
        ))}
      </TableCard>
    </section>
  );
}

const KIND = { grant: 'Entrada', adjust: 'Ajuste', transfer_in: 'Recebida de', transfer_out: 'Enviada para', consume: 'Aplicada em cliente' };
export function Creditos() {
  const [page, setPage] = useState(1);
  const d = useLoad(() => api('/partner/stock', { query: { page, pageSize: 20 } }), [page]);
  const bal = d.data?.balances || [], led = d.data?.ledger?.data || [];
  return (
    <section className="page">
      <PageHead title="Créditos" />
      <LoadError error={d.error} onRetry={d.reload} />
      <div className="stats stats--compact">
        {bal.length ? bal.map((b) => <Stat key={b.months} label={monthsLabel(b.months)} value={b.quantity} hint="licença(s)" tone="accent" icon="ticket" />) : <Stat label="Estoque" value={d.data ? 0 : '—'} hint="vazio" icon="ticket" />}
      </div>
      <div className="card">
        <div className="card-head"><h2 className="card-title">Movimentações do estoque</h2></div>
        <TableCard loading={d.loading} cols={6} head={<><th>Quando</th><th>Movimento</th><th>Duração</th><th>Qtd.</th><th>Saldo</th><th>Detalhe</th></>}
          empty={d.data && !led.length && <Empty icon="layers" title="Sem movimentações" />}>
          {led.map((r) => (
            <tr key={r.id}><td>{fmtDateTime(r.at)}</td><td>{KIND[r.kind] || r.kind}{r.counterparty ? ` ${r.counterparty.name}` : ''}</td><td>{monthsLabel(r.months)}</td>
              <td style={r.delta > 0 ? { color: 'var(--ok)' } : undefined}>{r.delta > 0 ? `+${r.delta}` : r.delta}</td><td>{r.balanceAfter}</td>
              <td>{[r.unitPriceCents != null ? `${fmtMoney(r.unitPriceCents)} cada` : null, r.note].filter(Boolean).join(' · ') || '—'}</td></tr>
          ))}
        </TableCard>
        <Pager meta={d.data?.ledger?.meta} onPage={setPage} />
      </div>
    </section>
  );
}

export function Tutoriais() {
  const d = useLoad(() => api('/partner/help'));
  const rows = d.data?.data || d.data?.articles || [];
  return (
    <section className="page">
      <PageHead title="Tutoriais" />
      <LoadError error={d.error} onRetry={d.reload} />
      <div className="list">{rows.map((a) => <ListItem key={a.id} left={<><b>{a.title}</b>{a.summary && <><br /><small className="muted">{a.summary}</small></>}</>} />)}</div>
      {d.data && !rows.length && <Empty icon="list-video" title="Nenhum tutorial publicado" />}
    </section>
  );
}

export function Faturamento() {
  const [page, setPage] = useState(1);
  const d = useLoad(() => api('/partner/invoices', { query: { page } }), [page]);
  const rows = d.data?.data || [];
  return (
    <section className="page">
      <PageHead title="Faturamento" />
      <LoadError error={d.error} onRetry={d.reload} />
      <TableCard loading={d.loading} cols={5} head={<><th>Competência</th><th>Vencimento</th><th>Valor</th><th>Pago</th><th>Status</th></>}
        empty={d.data && !rows.length && <Empty icon="wallet" title="Nenhuma fatura" text="As faturas da sua parceria aparecem aqui." />}>
        {rows.map((i) => <tr key={i.id}><td>{i.competence || '—'}</td><td>{fmtDay(i.dueDate)}</td><td>{fmtMoney(i.amountCents)}</td><td>{fmtMoney(i.paidCents)}</td><td><Badge status={i.status} /></td></tr>)}
      </TableCard>
      <Pager meta={d.data?.meta} onPage={setPage} />
    </section>
  );
}

export const Soon = ({ title }) => (
  <section className="page"><PageHead title={title} />
    <div className="card"><Empty icon="hourglass" title="Em breve" text="Esta tela ainda não tem ligação com o backend." /></div></section>
);
