import { useState } from 'react';
import { rp } from '../api.js';
import { day, money, whatsapp } from '../format.js';
import { Icon } from '../icons.jsx';
import { Badge, Page, Pager, RowActions, Table, useLoad, useUi } from '../ui.jsx';

/** Mesmo dia no mês seguinte (31/jan → 28/fev), a partir do vencimento ou de hoje. */
function nextMonth(dueDate) {
  const today = new Date().toLocaleDateString('en-CA');
  const [y, m, d] = (dueDate && dueDate >= today ? dueDate : today).slice(0, 10).split('-').map(Number);
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(d, last))).toISOString().slice(0, 10);
}

/** Editar, +1 mês e excluir: usado pela lista e pela tela do cliente. */
export function useClientActions(done) {
  const { form, run } = useUi();
  const edit = async (c = {}) => {
    if (await form({
      title: c.clientId ? 'Editar cliente' : 'Cadastrar cliente',
      fields: [
        { name: 'name', label: 'Nome', value: c.name || '', required: true, maxLength: 120 },
        { name: 'mac', label: 'MAC', value: c.mac || '', required: true, readOnly: !!c.mac },
        { name: 'phone', label: 'WhatsApp', type: 'tel', value: c.phone || '', maxLength: 30 },
        { name: 'dueDate', label: 'Vencimento', type: 'date', value: c.dueDate?.slice(0, 10) || '' },
        { name: 'price', label: 'Valor mensal (R$)', type: 'number', min: 0, step: '0.01', value: c.priceCents != null ? (c.priceCents / 100).toFixed(2) : '' },
      ],
      onSubmit: (v) => {
        const body = { name: v.name, phone: v.phone || null, dueDate: v.dueDate || null, priceCents: v.price === '' ? null : Math.round(Number(v.price) * 100) };
        return c.clientId ? rp(`/clients/${c.clientId}`, { method: 'PATCH', body }) : rp('/clients', { method: 'POST', body: { ...body, mac: v.mac } });
      },
    })) done();
  };
  const renew = async (c) => {
    const dueDate = nextMonth(c.dueDate);
    if (await run(() => rp(`/clients/${c.clientId}`, { method: 'PATCH', body: { dueDate } }), `Novo vencimento: ${day(dueDate)}.`)) done();
  };
  const remove = async (c) => {
    if (await form({
      title: 'Excluir cliente', submit: 'Excluir', danger: true, text: `${c.name} · ${c.mac}. Apaga só o cadastro; a TV continua ativada.`,
      onSubmit: () => rp(`/clients/${c.clientId}`, { method: 'DELETE' }),
    })) done();
  };
  return { edit, renew, remove };
}

export default function Clients({ reload }) {
  const [filter, setFilter] = useState({ q: '', filter: 'all', page: 1 });
  const list = useLoad(() => rp('/clients', { query: { ...filter, pageSize: 25 } }), [filter]);
  const done = () => { list.reload(); reload(); };

  const { edit, renew, remove } = useClientActions(done);

  return (
    <Page title="Clientes" actions={<button type="button" className="btn primary" onClick={() => edit()}><Icon name="user-plus" />Novo cliente</button>}>
      <div className="filters">
        <label className="control search"><Icon name="search" /><input type="search" placeholder="Buscar por nome, MAC ou telefone" aria-label="Buscar cliente" value={filter.q} maxLength={60} onChange={(e) => setFilter({ ...filter, q: e.target.value, page: 1 })} /></label>
        <div className="filter-row">
          <select aria-label="Situação" value={filter.filter} onChange={(e) => setFilter({ ...filter, filter: e.target.value, page: 1 })}>
            <option value="all">Todos</option><option value="overdue">Vencidos</option><option value="due_soon">Vencem em 7 dias</option>
            <option value="no_due">Sem vencimento</option><option value="unregistered">TV ativa sem cadastro</option>
          </select>
        </div>
        <b className="filters-total">{list.data?.meta?.total != null ? `${list.data.meta.total} no total` : ''}</b>
      </div>
      <Table load={list} rows={list.data?.data} emptyIcon="users" emptyTitle="Nenhum cliente por aqui" emptyText="Os clientes aparecem quando você ativa uma TV ou cadastra um MAC." columns={[
        ['Cliente', (c) => <div className="cell-person">{c.clientId ? <b>{c.name}</b> : <span className="muted">Sem cadastro</span>}
          {c.phone && <small>{whatsapp(c.phone) ? <a href={whatsapp(c.phone)} target="_blank" rel="noopener noreferrer">{c.phone}</a> : c.phone}</small>}</div>],
        ['MAC', (c) => <span className="mono">{c.mac}</span>],
        ['Vencimento', (c) => c.dueDate
          ? <>{day(c.dueDate)}<div>{c.daysLeft < 0 ? <Badge tone="alert">Vencido</Badge> : c.daysLeft <= 7 ? <Badge tone="warn">{c.daysLeft === 0 ? 'Vence hoje' : `${c.daysLeft} dia(s)`}</Badge> : <Badge tone="ok">Em {c.daysLeft} dias</Badge>}</div></>
          : <span className="muted">—</span>],
        ['Valor', (c) => money(c.priceCents)],
        ['Aparelho', (c) => c.device ? <Badge tone={c.device.status === 'active' ? 'ok' : 'bad'}>{c.device.status === 'active' ? 'Ativo' : 'Bloqueado'}</Badge> : <span className="muted">Não ativado</span>],
        ['Ações', (c) => <RowActions items={c.clientId
          ? [{ label: '+1 mês', onClick: () => renew(c) }, { label: 'Editar', onClick: () => edit(c) }, { label: 'Excluir', danger: true, onClick: () => remove(c) }]
          : [{ label: 'Cadastrar', onClick: () => edit(c) }]} />],
      ]} />
      <Pager meta={list.data?.meta} onPage={(page) => setFilter({ ...filter, page })} />
    </Page>
  );
}
