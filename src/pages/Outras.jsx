import { useState } from 'react';
import { api } from '../lib/api.js';
import { fmtDay, fmtMoney } from '../lib/format.js';
import { Badge, Empty, ListItem, LoadError, PageHead, Pager, Skeleton, useLoad } from '../ui.jsx';

export const TableCard = ({ head, children, empty, loading, cols }) => (
  <div className="table-wrap">
    <table className="table"><thead><tr>{head}</tr></thead><tbody>{loading ? <Skeleton rows={5} cols={cols} /> : children}</tbody></table>
    {empty}
  </div>
);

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
