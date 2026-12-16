import { useState } from 'react';
import { fmtDay, fmtMoney } from '../lib/format.js';
import { api, notifyChanged } from '../lib/api.js';
import { Badge, Empty, ListItem, LoadError, PageHead, Pager, RowActions, Skeleton, Stat, useLoad, useUi } from '../ui.jsx';

export const TableCard = ({ head, children, empty, loading, cols }) => (
  <div className="table-wrap">
    <table className="table"><thead><tr>{head}</tr></thead><tbody>{loading ? <Skeleton rows={5} cols={cols} /> : children}</tbody></table>
    {empty}
  </div>
);

export function Revendedores() {
  const { dialog, act } = useUi();
  const [page, setPage] = useState(1);
  const d = useLoad(() => api('/partner/network', { query: { page, pageSize: 50 } }), [page]);
  const n = d.data, rows = n?.children || [];
  // Prestação de contas: renova o painel da revenda de baixo com os SEUS créditos (1 crédito = 1 mês).
  const renew = async (c) => {
    const r = await dialog({ title: `Renovar painel de ${c.name}`, body: `Gasta ${'1 crédito por mês'} do seu saldo. Vence hoje em ${fmtDay(c.ends_at)}.`, confirmLabel: 'Renovar',
      fields: [{ name: 'months', label: 'Meses', type: 'number', value: 1, min: 1, step: 1, required: true }] });
    if (!r) return;
    const months = Math.max(1, Math.min(36, Math.floor(Number(r.months) || 1)));
    if (await act(() => api(`/partner/network/children/${c.id}/renew`, { method: 'POST', body: { months, idempotencyKey: crypto.randomUUID() } }), 'Painel renovado.')) { notifyChanged(); d.reload(); }
  };
  return (
    <section className="page">
      <PageHead title="Minhas revendas" />
      <LoadError error={d.error} onRetry={d.reload} />
      <div className="stats stats--compact"><Stat label="Revendas diretas" value={n ? n.childrenTotal ?? rows.length : '—'} hint="Sob sua gestão" tone="accent" icon="users" /></div>
      <TableCard loading={d.loading} cols={6} head={<><th>Revenda</th><th>Tipo</th><th>Equipe</th><th>Painel vence em</th><th>Status</th><th className="actions" /></>}
        empty={n && !rows.length && <Empty icon="briefcase" title="Nenhuma revenda na sua rede" text="As revendas convidadas por você aparecem aqui." />}>
        {rows.map((c) => (
          <tr key={c.id}><td><div className="cell-person"><b>{c.name || '—'}</b><small>{c.email || c.contact_email}</small></div></td>
            <td>{c.distribution_role === 'master' ? 'Submaster' : 'Revenda'}</td><td>{c.children_count || 0}</td><td>{fmtDay(c.ends_at)}</td>
            <td><Badge status={c.effectiveStatus || c.status} /></td>
            <td className="actions"><RowActions items={[{ label: 'Renovar', onClick: () => renew(c) }]} /></td></tr>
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
