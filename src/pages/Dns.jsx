import { Icon } from '../icons.jsx';
import { api } from '../lib/api.js';
import { Badge, Empty, LoadError, PageHead, RowActions, useLoad, useUi } from '../ui.jsx';
import { TableCard } from './Outras.jsx';

/** Servidores IPTV (DNS) do revendedor: cadastrar, editar, ativar/desativar e excluir. */
export default function Dns() {
  const d = useLoad(() => api('/partner/providers'));
  const { dialog, toast, act } = useUi();
  const rows = d.data?.data || [];
  const done = (msg) => { toast(msg); d.reload(); };

  const form = async (p) => {
    if (await dialog({ title: p ? 'Editar servidor' : 'Novo servidor', confirmLabel: 'Salvar', fields: [
      { name: 'name', label: 'Nome', value: p?.name, required: true, minLength: 2, maxLength: 120 },
      { name: 'baseUrl', label: 'Endereço (DNS)', value: p?.baseUrl, required: true, maxLength: 500, placeholder: 'http://servidor.com:8080' },
      { name: 'priority', label: 'Prioridade (0 é a primeira)', type: 'number', min: 0, max: 1000, value: p?.priority ?? 0, required: true },
      { name: 'status', label: 'Situação', type: 'select', value: p?.status || 'active', options: [['active', 'Ativo'], ['disabled', 'Desativado']] },
    ], onSubmit: (v) => api(p ? `/partner/providers/${p.id}` : '/partner/providers', { method: p ? 'PATCH' : 'POST',
      body: { name: v.name.trim(), baseUrl: v.baseUrl.trim(), priority: Number(v.priority), status: v.status } }) })) done('Servidor salvo.');
  };
  const del = async (p) => {
    const info = await act(() => api(`/partner/providers/${p.id}/deletion-preview`));
    if (!info) return;
    const others = info.alternatives || [];
    if (await dialog({ title: 'Excluir servidor', danger: true, confirmLabel: 'Excluir',
      body: `${info.liveActivations} TV(s) e ${info.codes} código(s) usam "${p.name}". ${info.warning || ''} Digite o nome do servidor para confirmar.`,
      fields: [
        { name: 'confirmation', label: 'Nome do servidor', required: true, placeholder: p.name },
        ...(others.length ? [{ name: 'replacement', label: 'Mover TVs e códigos para', type: 'select', value: others[0].id, options: [...others.map((o) => [o.id, o.name]), ['', 'Não mover (as TVs podem perder acesso)']] }] : []),
      ],
      onSubmit: (v) => api(`/partner/providers/${p.id}`, { method: 'DELETE', body: { confirmation: v.confirmation, replacementProviderId: v.replacement || null, force: !v.replacement } }) })) done('Servidor excluído.');
  };

  return (
    <section className="page">
      <PageHead title="DNS"><button className="btn primary" type="button" onClick={() => form()}><Icon name="plus" />Novo servidor</button></PageHead>
      <LoadError error={d.error} onRetry={d.reload} />
      <TableCard loading={d.loading} cols={5} head={<><th>Nome</th><th>Endereço</th><th>Prioridade</th><th>Status</th><th className="actions" /></>}
        empty={d.data && !rows.length && <Empty icon="server" title="Nenhum servidor cadastrado" text="Cadastre o DNS do seu servidor para criar códigos." />}>
        {rows.map((p) => (
          <tr key={p.id}><td><b>{p.name}</b></td><td className="mono">{p.baseUrl || '—'}</td><td>{p.priority ?? '—'}</td>
            <td><Badge status={p.status === 'disabled' ? 'disabled' : 'active'} label={p.status === 'disabled' ? 'Desativado' : 'Ativo'} /></td>
            <td className="actions"><RowActions items={[{ label: 'Editar', onClick: () => form(p) }, { label: 'Excluir', danger: true, onClick: () => del(p) }]} /></td></tr>
        ))}
      </TableCard>
    </section>
  );
}
