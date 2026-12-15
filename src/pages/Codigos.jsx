import { Icon } from '../icons.jsx';
import { api } from '../lib/api.js';
import { fmtDate, monthsLabel } from '../lib/format.js';
import { Badge, CopyButton, Empty, LoadError, PageHead, RowActions, useLoad, useUi } from '../ui.jsx';
import { TableCard } from './Outras.jsx';

/** Códigos de ativação: o cliente digita na TV. Criar, editar, desativar e excluir. */
export default function Codigos({ me }) {
  const d = useLoad(async () => {
    const [codes, providers, stock] = await Promise.all([api('/partner/codes'),
      api('/partner/providers').catch(() => ({ data: [] })), api('/partner/stock', { query: { pageSize: 1 } }).catch(() => ({ balances: [] }))]);
    return { codes: codes.data || [], providers: providers.data || [], stock: stock.balances || [] };
  });
  const { dialog, confirm, act, toast } = useUi();
  const rows = d.data?.codes || [];
  const done = (msg) => { toast(msg); d.reload(); };

  const form = async (c) => {
    const months = [...new Set([...(d.data?.stock || []).filter((b) => b.quantity > 0).map((b) => b.months), ...(c?.licenseMonths ? [c.licenseMonths] : [])])].sort((a, b) => a - b);
    const needsMonths = me.kind === 'reseller';
    if (needsMonths && !months.length) return toast('Você precisa ter licenças em estoque para criar um código.', 'error');
    const servers = (d.data?.providers || []).filter((p) => p.status === 'active' || p.id === c?.providerId);
    if (await dialog({ title: c ? `Editar código ${c.code}` : 'Novo código', confirmLabel: 'Salvar', fields: [
      ...(c ? [] : [{ name: 'code', label: 'Código (deixe vazio para gerar)', minLength: 4, maxLength: 12 }]),
      { name: 'label', label: 'Identificação', value: c?.label, maxLength: 120 },
      { name: 'providerId', label: 'Servidor', type: 'select', value: c?.providerId || '', options: [['', 'Automático'], ...servers.map((p) => [p.id, p.name])] },
      ...(months.length ? [{ name: 'licenseMonths', label: 'Licença consumida por ativação', type: 'select', value: c?.licenseMonths ?? months[0],
        options: [...(needsMonths ? [] : [['', 'Nenhuma']]), ...months.map((m) => [m, monthsLabel(m)])] }] : []),
      { name: 'maxActivations', label: 'Limite de ativações (vazio = sem limite)', type: 'number', min: 1, value: c?.maxActivations ?? '' },
      { name: 'expiresAt', label: 'Válido até (vazio = sem prazo)', type: 'date', value: c?.expiresAt?.slice(0, 10) },
    ], onSubmit: (v) => {
      const body = { label: v.label.trim(), providerId: v.providerId || null, maxActivations: v.maxActivations ? Number(v.maxActivations) : null,
        // fim do dia no fuso do navegador; sem mudança na data, mantém o instante já salvo
        expiresAt: !v.expiresAt ? null : v.expiresAt === c?.expiresAt?.slice(0, 10) ? c.expiresAt : new Date(`${v.expiresAt}T23:59:59`).toISOString() };
      if (v.licenseMonths !== undefined) body.licenseMonths = v.licenseMonths ? Number(v.licenseMonths) : null;
      if (!c && v.code?.trim()) body.code = v.code.trim();
      // "Automático" num código novo: omitir deixa o servidor escolher.
      if (!c && !v.providerId) delete body.providerId;
      return api(c ? `/partner/codes/${c.id}` : '/partner/codes', { method: c ? 'PATCH' : 'POST', body });
    } })) done('Código salvo.');
  };
  const revoke = async (c) => {
    if (await confirm(`O código ${c.code} deixa de aceitar novas ativações.`, { title: 'Desativar código', danger: true, confirmLabel: 'Desativar' })
      && await act(() => api(`/partner/codes/${c.id}/revoke`, { method: 'POST' }))) done('Código desativado.');
  };
  const del = async (c) => {
    const info = await act(() => api(`/partner/codes/${c.id}/deletion-preview`));
    if (!info) return;
    if (await dialog({ title: 'Excluir código', danger: true, confirmLabel: 'Excluir',
      body: `${info.liveActivations} TV(s) ativas usam o código ${c.code}. ${info.warning || ''} Digite o código para confirmar.`,
      fields: [{ name: 'confirmation', label: 'Código', required: true, placeholder: c.code }],
      onSubmit: (v) => api(`/partner/codes/${c.id}`, { method: 'DELETE', body: { confirmation: v.confirmation } }) })) done('Código excluído.');
  };

  return (
    <section className="page">
      <PageHead title="Códigos"><button className="btn primary" type="button" disabled={!d.data} onClick={() => form()}><Icon name="plus" />Novo código</button></PageHead>
      <LoadError error={d.error} onRetry={d.reload} />
      <TableCard loading={d.loading} cols={7} head={<><th>Código</th><th>Identificação</th><th>Servidor</th><th>Licença</th><th>Ativações</th><th>Status</th><th className="actions" /></>}
        empty={d.data && !rows.length && <Empty icon="qr-code" title="Nenhum código criado" text="Crie um código para o cliente digitar na TV." />}>
        {rows.map((c) => (
          <tr key={c.id}>
            <td><b className="mono">{c.code}</b> <CopyButton text={c.code} label="" aria={`Copiar código ${c.code}`} className="ghost" /></td>
            <td>{c.label || '—'}{c.expiresAt && <div className="muted small">até {fmtDate(c.expiresAt)}</div>}</td>
            <td>{d.data.providers.find((p) => p.id === c.providerId)?.name || 'Automático'}</td>
            <td>{c.licenseMonths ? <>{monthsLabel(c.licenseMonths)}<div className="muted small">{c.stockAvailable ?? 0} em estoque</div></> : '—'}</td>
            <td>{c.activationCount}{c.maxActivations ? ` de ${c.maxActivations}` : ''}</td>
            <td><Badge status={c.status === 'active' ? 'active' : 'blocked'} label={c.status === 'active' ? 'Ativo' : 'Desativado'} /></td>
            <td className="actions"><RowActions items={[
              c.status === 'active' && { label: 'Editar', onClick: () => form(c) },
              c.status === 'active' && { label: 'Desativar', onClick: () => revoke(c) },
              { label: 'Excluir', danger: true, onClick: () => del(c) },
            ]} /></td>
          </tr>
        ))}
      </TableCard>
    </section>
  );
}
