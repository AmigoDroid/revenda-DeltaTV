import { useState } from 'react';
import { rp } from '../api.js';
import { day, money, whatsapp } from '../format.js';
import { Icon } from '../icons.jsx';
import { PLATFORM } from '../config.js';
import { Badge, OnlineBadge, Page, Pager, RowActions, Table, useLoad, useUi } from '../ui.jsx';
import { useActivate } from './activate.jsx';
import { STATUS, useDeviceActions } from './Devices.jsx';

/** Mesmo dia no mês seguinte (31/jan → 28/fev), a partir do vencimento ou de hoje. */
export function nextMonth(dueDate) {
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

/** Clientes e TVs numa lista só: o cadastro do cliente e o aparelho (online, assistindo, ações) na mesma linha. */
export default function Clients({ reload }) {
  const [filter, setFilter] = useState({ q: '', filter: 'all', online: '', showRemoved: '', page: 1 });
  const list = useLoad(() => rp('/clients', { query: { ...filter, pageSize: 25 } }), [filter]);
  const done = () => { list.reload(); reload(); };
  const { edit } = useClientActions(done);
  const deviceActions = useDeviceActions(done);
  const activate = useActivate();
  const set = (patch) => setFilter({ ...filter, ...patch, page: 1 });

  const [sel, setSel] = useState(() => new Map());
  const { form, run, toast } = useUi();
  const rows = list.data?.data || [];
  const toggleSel = (c) => setSel((m) => { const n = new Map(m); if (n.has(c.mac)) n.delete(c.mac); else n.set(c.mac, c); return n; });
  const pageSelectable = rows.filter((c) => c.clientId);
  const allOnPage = pageSelectable.length > 0 && pageSelectable.every((c) => sel.has(c.mac));
  const togglePage = () => setSel((m) => { const n = new Map(m); pageSelectable.forEach((c) => (allOnPage ? n.delete(c.mac) : n.set(c.mac, c))); return n; });

  // Renovação em massa: +1 mês para cada cliente marcado (a partir do vencimento, ou de hoje se já venceu).
  const renewMany = async (targets) => {
    if (!targets.length) { toast('Marque ao menos um cliente.', 'bad'); return; }
    if (!await form({
      title: `Renovar ${targets.length} cliente(s)`, submit: 'Renovar +1 mês', text: 'Cada cliente ganha +1 mês a partir do vencimento atual (ou de hoje, se já venceu).', fields: [],
      onSubmit: async () => {
        let fail = 0;
        for (let i = 0; i < targets.length; i += 4) {
          const res = await Promise.allSettled(targets.slice(i, i + 4).map((c) => rp(`/clients/${c.clientId}`, { method: 'PATCH', body: { dueDate: nextMonth(c.dueDate) } })));
          fail += res.filter((r) => r.status === 'rejected').length;
        }
        if (fail) throw new Error(`${fail} cliente(s) não puderam ser renovados.`);
      },
    })) { done(); return; }
    toast(`${targets.length} cliente(s) renovados.`);
    setSel(new Map()); done();
  };
  const bulkItems = [
    { label: `Renovar marcados (${sel.size})`, onClick: () => renewMany([...sel.values()]) },
    { label: 'Renovar todos desta página', onClick: () => renewMany(pageSelectable) },
    { label: 'Renovar todos os vencidos da página', onClick: () => renewMany(pageSelectable.filter((c) => c.daysLeft != null && c.daysLeft < 0)) },
    sel.size > 0 && { label: 'Limpar seleção', onClick: () => setSel(new Map()) },
  ];

  // Excluir: apaga a TV (lista + vínculo) e o cadastro do cliente de uma vez.
  const removeBoth = async (c) => {
    const tv = c.device;
    const fields = tv ? [
      { name: 'confirmMac', label: `Digite o MAC para confirmar: ${c.mac}`, required: true },
      { name: 'reason', label: 'Motivo', required: true, minLength: 3, maxLength: 500 },
    ] : [];
    if (await form({
      title: 'Excluir', submit: 'Excluir', danger: true, fields,
      text: `${c.name || 'Sem cadastro'} · ${c.mac}. Apaga o cliente${tv ? ', a lista da TV e o aparelho' : ''}. Não dá para desfazer.`,
      onSubmit: async (v) => {
        if (tv) {
          if (tv.status !== 'revoked') { try { await rp(`/devices/${tv.id}/remove-list`, { method: 'POST', body: { reason: v.reason.trim() } }); } catch { /* lista já removida */ } }
          await rp(`/devices/${tv.id}`, { method: 'DELETE', body: { confirmMac: v.confirmMac.trim(), reason: v.reason.trim() } });
        }
        if (c.clientId) await rp(`/clients/${c.clientId}`, { method: 'DELETE' });
      },
    })) { setSel((m) => { const n = new Map(m); n.delete(c.mac); return n; }); done(); }
  };

  const items = (c) => {
    const tv = c.device ? { id: c.device.id, mac: c.mac, status: c.device.status, clientName: c.name, platform: c.device.platform } : null;
    const hide = new Set(['Desvincular', 'Excluir aparelho']);
    return [
      c.clientId ? { label: 'Editar cliente', onClick: () => edit(c) } : { label: 'Cadastrar cliente', onClick: () => edit(c) },
      !tv && { label: 'Ativar TV', onClick: () => activate(c.mac, c) },
      ...(tv ? deviceActions(tv).filter((i) => i && !hide.has(i.label)).map((i) => (i.label === 'Trocar acesso' || i.label === 'Ativar' ? { ...i, onClick: () => activate(c.mac, c) } : i)) : []),
      (c.clientId || tv) && { label: 'Excluir', danger: true, onClick: () => removeBoth(c) },
    ].filter(Boolean);
  };
  const tvState = (c) => {
    if (!c.device) return <span className="muted">Não ativada</span>;
    const [text, tone] = STATUS[c.device.status] || [c.device.status, 'muted'];
    return <div className="cell-person"><span><OnlineBadge online={c.device.online} /> <Badge tone={tone}>{text}</Badge></span>
      <small className="muted">{[PLATFORM[c.device.platform] || c.device.platform, c.device.playing && `assistindo: ${c.device.playing}`].filter(Boolean).join(' · ')}</small></div>;
  };

  return (
    <Page title="Clientes e TVs" sub="Cadastro do cliente, vencimento e a TV dele no mesmo lugar."
      actions={<button type="button" className="btn primary" onClick={() => activate()}><Icon name="plus" />Ativar TV e cadastrar cliente</button>}>
      <div className="filters">
        <label className="control search"><Icon name="search" /><input type="search" placeholder="Buscar por nome, MAC ou telefone" aria-label="Buscar cliente ou TV" value={filter.q} maxLength={60} onChange={(e) => set({ q: e.target.value })} /></label>
        <div className="filter-row">
          <select aria-label="Situação" value={filter.filter} onChange={(e) => set({ filter: e.target.value })}>
            <option value="all">Todos</option><option value="overdue">Vencidos</option><option value="due_soon">Vencem em 7 dias</option>
            <option value="no_due">Sem vencimento</option><option value="unregistered">TV ativa sem cadastro</option>
          </select>
          <select aria-label="Conexão" value={filter.online} onChange={(e) => set({ online: e.target.value })}>
            <option value="">Online e offline</option><option value="true">Só online</option><option value="false">Só offline</option>
          </select>
          <select aria-label="Removidos" value={filter.showRemoved} onChange={(e) => set({ showRemoved: e.target.value })}>
            <option value="">Sem TVs removidas</option><option value="true">Incluir TVs removidas</option>
          </select>
        </div>
        <RowActions label="Renovar +1 mês" icon="history" items={bulkItems} />
        <b className="filters-total">{list.data?.meta?.total != null ? `${list.data.meta.total} no total` : ''}</b>
      </div>
      <Table load={list} rows={list.data?.data} head={{ Marcar: <input type="checkbox" aria-label="Marcar todos da página" checked={allOnPage} onChange={togglePage} /> }} emptyIcon="users" emptyTitle="Nenhum cliente por aqui" emptyText='Use "Ativar TV e cadastrar cliente" para começar.' columns={[
        ['Marcar', (c) => c.clientId ? <input type="checkbox" aria-label={`Marcar ${c.name}`} checked={sel.has(c.mac)} onChange={() => toggleSel(c)} /> : null],
        ['Cliente', (c) => <div className="cell-person">{c.clientId ? <b>{c.name}</b> : <span className="muted">Sem cadastro</span>}
          {c.phone && <small>{whatsapp(c.phone) ? <a href={whatsapp(c.phone)} target="_blank" rel="noopener noreferrer">{c.phone}</a> : c.phone}</small>}</div>],
        ['MAC', (c) => <span className="mono">{c.mac}</span>],
        ['Vencimento', (c) => c.dueDate
          ? <>{day(c.dueDate)}<div>{c.daysLeft < 0 ? <Badge tone="alert">Vencido</Badge> : c.daysLeft <= 7 ? <Badge tone="warn">{c.daysLeft === 0 ? 'Vence hoje' : `${c.daysLeft} dia(s)`}</Badge> : <Badge tone="ok">Em {c.daysLeft} dias</Badge>}</div></>
          : <span className="muted">—</span>],
        ['Valor', (c) => money(c.priceCents)],
        ['TV', tvState],
        ['Ações', (c) => <RowActions items={items(c)} />],
      ]} />
      <Pager meta={list.data?.meta} onPage={(page) => setFilter({ ...filter, page })} />
    </Page>
  );
}
