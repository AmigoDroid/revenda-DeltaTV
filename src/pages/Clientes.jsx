import { Icon } from '../icons.jsx';
import { api } from '../lib/api.js';
import { fmtDate, fmtDay, fmtMoney, whatsapp } from '../lib/format.js';
import { Badge, DueBadge, ListPage, RowActions, useList, useUi } from '../ui.jsx';

const BASE = { q: '', filter: 'all' };

export default function Clientes() {
  const list = useList('/partner/clients', BASE);
  const { dialog, confirm, act, toast } = useUi();

  const form = async (r = {}) => {
    const res = await dialog({ title: r.clientId ? 'Editar cliente' : 'Cadastrar cliente', confirmLabel: 'Salvar', fields: [
      { name: 'name', label: 'Nome', value: r.name, required: true, minLength: 2, maxLength: 160 },
      { name: 'mac', label: 'MAC', value: r.mac, required: true, maxLength: 17, placeholder: 'AA:BB:CC:DD:EE:FF' },
      { name: 'phone', label: 'Telefone / WhatsApp', value: r.phone, maxLength: 30 },
      { name: 'dueDate', label: 'Vencimento', type: 'date', value: r.dueDate?.slice(0, 10) },
      { name: 'value', label: 'Valor mensal (R$)', type: 'number', step: '0.01', min: '0', value: r.priceCents != null ? (r.priceCents / 100).toFixed(2) : '' },
      { name: 'address', label: 'Endereço', value: r.address, maxLength: 300 },
      { name: 'notes', label: 'Observações', value: r.notes, maxLength: 500 },
    ], onSubmit: async (v) => {
      const body = { name: v.name, mac: v.mac.trim(), phone: v.phone || null, dueDate: v.dueDate || null, address: v.address || null, notes: v.notes || null,
        priceCents: v.value === '' ? null : Math.round(Number(v.value) * 100) };
      await (r.clientId ? api(`/partner/clients/${r.clientId}`, { method: 'PATCH', body }) : api('/partner/clients', { method: 'POST', body }));
    } });
    if (res) { toast('Cliente salvo.'); list.reload(); }
  };
  const del = async (r) => {
    if (await confirm(`${r.name} · ${r.mac}. Só apaga o cadastro; a TV e a licença não são afetadas.`, { title: 'Excluir cliente', danger: true, confirmLabel: 'Excluir' })
      && await act(() => api(`/partner/clients/${r.clientId}`, { method: 'DELETE' }), 'Cliente excluído.')) list.reload();
  };
  const renew = async (r) => {
    const t = new Date().toISOString().slice(0, 10), base = r.dueDate && r.dueDate >= t ? r.dueDate : t;
    const [y, m, d] = base.split('-').map(Number), last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    const due = new Date(Date.UTC(y, m, Math.min(d, last))).toISOString().slice(0, 10);
    if (await act(() => api(`/partner/clients/${r.clientId}`, { method: 'PATCH', body: { dueDate: due } }), `Novo vencimento: ${fmtDay(due)}.`)) list.reload();
  };

  return (
    <ListPage title="Clientes" list={list} base={BASE} placeholder="Buscar por nome, MAC ou telefone"
      emptyTitle="Nenhum cliente por aqui" emptyText="Os clientes aparecem aqui quando você ativa uma TV ou cadastra um MAC."
      headExtra={<button className="btn primary" type="button" onClick={() => form()}><Icon name="user-plus" />Novo cliente</button>}
      filters={<select value={list.params.filter} onChange={(e) => list.setFilter({ filter: e.target.value })} aria-label="Situação">
        <option value="all">Todos</option><option value="overdue">Vencidos</option><option value="due_soon">Vencem em 7 dias</option><option value="no_due">Sem vencimento</option><option value="unregistered">TV ativa sem cadastro</option></select>}
      columns={<><th>Cliente</th><th>MAC</th><th>Vencimento</th><th>Valor</th><th>Aparelho</th><th className="actions" /></>}
      renderRow={(r) => {
        const wa = whatsapp(r.phone), d = r.device;
        const expired = d?.licenseExpiresAt && new Date(d.licenseExpiresAt) <= new Date();
        return (
          <tr key={r.mac}>
            <td><div className="cell-person">{r.clientId ? <b>{r.name}</b> : <span className="muted">Sem cadastro</span>}{r.phone && <small>{wa ? <a href={wa} target="_blank" rel="noopener noreferrer">{r.phone}</a> : r.phone}</small>}</div></td>
            <td className="mono">{r.mac}</td>
            <td>{r.dueDate ? <>{fmtDay(r.dueDate)}<div><DueBadge days={r.daysLeft} /></div></> : <span className="muted">—</span>}</td>
            <td>{r.priceCents != null ? fmtMoney(r.priceCents) : <span className="muted">—</span>}</td>
            <td>{d ? (expired || (d.licenseStatus && d.licenseStatus !== 'active') ? <Badge status="expired" label={expired ? 'Licença vencida' : 'Licença inativa'} /> : <Badge status={d.status} />) : <span className="muted">TV não ativada</span>}{d?.licenseExpiresAt && !expired && d.licenseStatus === 'active' && <div className="muted small">licença até {fmtDate(d.licenseExpiresAt)}</div>}</td>
            <td className="actions"><RowActions items={r.clientId
              ? [{ label: '+1 mês', onClick: () => renew(r) }, { label: 'Editar', onClick: () => form(r) }, { label: 'Excluir', danger: true, onClick: () => del(r) }]
              : [{ label: 'Cadastrar', onClick: () => form(r) }]} /></td>
          </tr>
        );
      }} />
  );
}
