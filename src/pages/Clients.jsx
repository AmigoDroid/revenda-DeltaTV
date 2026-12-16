import { useState } from 'react';
import { rp } from '../api.js';
import { day, money, whatsapp } from '../format.js';
import { Badge, Page, Pager, Table, useLoad, useUi } from '../ui.jsx';

/** Mesmo dia no mês seguinte (31/jan → 28/fev), a partir do vencimento ou de hoje. */
function nextMonth(dueDate) {
  const today = new Date().toLocaleDateString('en-CA');
  const [y, m, d] = (dueDate && dueDate >= today ? dueDate : today).slice(0, 10).split('-').map(Number);
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(d, last))).toISOString().slice(0, 10);
}

export default function Clients({ reload }) {
  const { form, run } = useUi();
  const [filter, setFilter] = useState({ q: '', filter: 'all', page: 1 });
  const list = useLoad(() => rp('/clients', { query: { ...filter, pageSize: 25 } }), [filter]);
  const done = () => { list.reload(); reload(); };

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

  return (
    <Page title="Clientes" actions={<button type="button" className="btn primary" onClick={() => edit()}>Novo cliente</button>}>
      <div className="toolbar">
        <input placeholder="Buscar por nome, MAC ou telefone" aria-label="Buscar cliente" value={filter.q} maxLength={60} onChange={(e) => setFilter({ ...filter, q: e.target.value, page: 1 })} />
        <select aria-label="Situação" value={filter.filter} onChange={(e) => setFilter({ ...filter, filter: e.target.value, page: 1 })}>
          <option value="all">Todos</option><option value="overdue">Vencidos</option><option value="due_soon">Vencem em 7 dias</option>
          <option value="no_due">Sem vencimento</option><option value="unregistered">TV ativa sem cadastro</option>
        </select>
      </div>
      <Table load={list} rows={list.data?.data} empty="Nenhum cliente. Eles aparecem quando você ativa uma TV ou cadastra um MAC." columns={[
        ['Cliente', (c) => <>{c.clientId ? <b>{c.name}</b> : <span className="muted">Sem cadastro</span>}
          {c.phone && <div>{whatsapp(c.phone) ? <a href={whatsapp(c.phone)} target="_blank" rel="noopener noreferrer">{c.phone}</a> : c.phone}</div>}</>],
        ['MAC', (c) => <span className="mono">{c.mac}</span>],
        ['Vencimento', (c) => c.dueDate
          ? <>{day(c.dueDate)} {c.daysLeft < 0 ? <Badge tone="bad">Vencido</Badge> : c.daysLeft <= 7 && <Badge tone="warn">{c.daysLeft === 0 ? 'Hoje' : `${c.daysLeft} dia(s)`}</Badge>}</>
          : '—'],
        ['Valor', (c) => money(c.priceCents)],
        ['Aparelho', (c) => c.device ? <Badge tone={c.device.status === 'active' ? 'ok' : 'bad'}>{c.device.status === 'active' ? 'Ativo' : 'Bloqueado'}</Badge> : <span className="muted">Não ativado</span>],
        ['Ações', (c) => (
          <span className="actions">
            {c.clientId ? <>
              <button type="button" className="btn small" onClick={() => renew(c)}>+1 mês</button>
              <button type="button" className="btn small" onClick={() => edit(c)}>Editar</button>
              <button type="button" className="btn small danger" onClick={() => remove(c)}>Excluir</button>
            </> : <button type="button" className="btn small" onClick={() => edit(c)}>Cadastrar</button>}
          </span>
        )],
      ]} />
      <Pager meta={list.data?.meta} onPage={(page) => setFilter({ ...filter, page })} />
    </Page>
  );
}
