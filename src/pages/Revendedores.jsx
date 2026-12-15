import { useState } from 'react';
import { Icon } from '../icons.jsx';
import { api } from '../lib/api.js';
import { fmtDate, monthsLabel } from '../lib/format.js';
import { Badge, CopyButton, Empty, LoadError, PageHead, Pager, RowActions, Stat, useLoad, useUi } from '../ui.jsx';
import { TableCard } from './Outras.jsx';

const PENDING = 'Aguardando aprovação do cadastro';

/** Convites: link para uma nova revenda se cadastrar já vinculada a você. */
function Convites() {
  const d = useLoad(() => api('/partner/network/invites'));
  const { dialog, confirm, act } = useUi();
  const [url, setUrl] = useState('');
  const rows = d.data?.data || [];
  const create = async () => {
    await dialog({ title: 'Novo convite', confirmLabel: 'Gerar link', fields: [
      { name: 'maxUses', label: 'Quantos cadastros o link aceita (vazio = sem limite)', type: 'number', min: 1, value: 1 },
      { name: 'daysValid', label: 'Validade em dias (vazio = não vence)', type: 'number', min: 1, value: 7 },
    ], onSubmit: async (v) => {
      const r = await api('/partner/network/invites', { method: 'POST', body: { maxUses: v.maxUses ? Number(v.maxUses) : null, daysValid: v.daysValid ? Number(v.daysValid) : null } });
      setUrl(r.url); d.reload();
    } });
  };
  const revoke = async (i) => {
    if (await confirm('O link deixa de funcionar.', { title: 'Revogar convite', danger: true, confirmLabel: 'Revogar' })
      && await act(() => api(`/partner/network/invites/${i.id}/revoke`, { method: 'POST' }), 'Convite revogado.')) d.reload();
  };
  return (
    <div className="card">
      <div className="card-head"><h2 className="card-title">Convites</h2><button className="btn small primary" type="button" onClick={create}><Icon name="user-plus" className="icon--sm" />Novo convite</button></div>
      {url && <div className="pix-box"><b>Copie agora: o link não aparece de novo.</b><div className="pix-code">{url}</div><CopyButton text={url} label="Copiar link" done="Link copiado." small={false} className="primary" /></div>}
      <LoadError error={d.error} onRetry={d.reload} />
      <TableCard loading={d.loading} cols={5} head={<><th>Criado em</th><th>Usos</th><th>Vence em</th><th>Status</th><th className="actions" /></>}
        empty={d.data && !rows.length && <Empty icon="link" title="Nenhum convite" />}>
        {rows.map((i) => {
          const dead = i.revokedAt ? 'Revogado' : i.expiresAt && new Date(i.expiresAt) <= new Date() ? 'Vencido' : i.maxUses && i.uses >= i.maxUses ? 'Esgotado' : '';
          return <tr key={i.id}><td>{fmtDate(i.createdAt)}</td><td>{i.uses}{i.maxUses ? ` de ${i.maxUses}` : ''}</td><td>{i.expiresAt ? fmtDate(i.expiresAt) : 'Não vence'}</td>
            <td><Badge status={dead ? 'expired' : 'active'} label={dead || 'Válido'} /></td>
            <td className="actions"><RowActions items={[!dead && { label: 'Revogar', danger: true, onClick: () => revoke(i) }]} /></td></tr>;
        })}
      </TableCard>
    </div>
  );
}

/** Preço (em créditos) que as suas revendas pagam por licença. */
function Precos() {
  const d = useLoad(() => api('/partner/network/prices'));
  const { dialog, toast } = useUi();
  const rows = d.data?.data || [];
  const form = async (p) => {
    if (await dialog({ title: p ? `Preço de ${monthsLabel(p.months)}` : 'Novo preço', confirmLabel: 'Salvar', fields: [
      { name: 'months', label: 'Duração em meses', type: 'number', min: 1, max: 120, value: p?.months ?? 1, required: true, readOnly: !!p },
      { name: 'priceCredits', label: 'Preço em créditos', type: 'number', min: 1, value: p?.priceCredits, required: true },
      { name: 'active', label: 'À venda', type: 'select', value: String(p?.active ?? true), options: [['true', 'Sim'], ['false', 'Não']] },
    ], onSubmit: (v) => api('/partner/network/prices', { method: 'PUT', body: { months: Number(v.months), priceCredits: Number(v.priceCredits), active: v.active === 'true' } }) })) { toast('Preço salvo.'); d.reload(); }
  };
  return (
    <div className="card">
      <div className="card-head"><h2 className="card-title">Preços para suas revendas</h2><button className="btn small" type="button" onClick={() => form()}><Icon name="plus" className="icon--sm" />Novo preço</button></div>
      <LoadError error={d.error} onRetry={d.reload} />
      <TableCard loading={d.loading} cols={4} head={<><th>Duração</th><th>Créditos</th><th>Status</th><th className="actions" /></>}
        empty={d.data && !rows.length && <Empty icon="tag" title="Nenhum preço definido" />}>
        {rows.map((p) => <tr key={p.months}><td>{monthsLabel(p.months)}</td><td>{p.priceCredits}</td><td><Badge status={p.active ? 'active' : 'disabled'} label={p.active ? 'À venda' : 'Pausado'} /></td>
          <td className="actions"><RowActions items={[{ label: 'Editar', onClick: () => form(p) }]} /></td></tr>)}
      </TableCard>
    </div>
  );
}

export default function Revendedores() {
  const [page, setPage] = useState(1);
  const d = useLoad(() => api('/partner/network', { query: { page, pageSize: 50 } }), [page]);
  const { dialog, confirm, act, toast } = useUi();
  const n = d.data, rows = n?.children || [], canInvite = !!n?.policy?.canInvite, canSell = !!n?.policy?.canSell;
  const change = async (c, action, title, label) => {
    if (await confirm(c.name, { title, confirmLabel: label, danger: action !== 'approve' })
      && await act(() => api(`/partner/network/children/${c.id}/${action}`, { method: 'POST' }), 'Atualizado.')) d.reload();
  };
  const deliver = async (c) => {
    const options = (n.stock || []).filter((b) => b.quantity > 0).map((b) => [b.months, `${monthsLabel(b.months)} · ${b.quantity} disponível(is)`]);
    if (!options.length) return toast('Seu estoque está vazio.', 'error');
    const idempotencyKey = crypto.randomUUID(); // repetir o envio nesta janela não entrega duas vezes
    if (await dialog({ title: `Entregar licenças para ${c.name}`, body: 'Saem do seu estoque e entram no dela.', confirmLabel: 'Entregar', fields: [
      { name: 'months', label: 'Duração', type: 'select', options, value: options[0][0] },
      { name: 'quantity', label: 'Quantidade', type: 'number', min: 1, value: 1, required: true },
      { name: 'purpose', label: 'Tipo', type: 'select', value: 'external_payment', options: [['external_payment', 'Pago por fora'], ['complimentary', 'Cortesia']] },
      { name: 'note', label: 'Observação', maxLength: 200 },
    ], onSubmit: (v) => api('/partner/network/license-deliveries', { method: 'POST', body: { buyerPartnerId: c.id, months: Number(v.months), quantity: Number(v.quantity), purpose: v.purpose, note: v.note, idempotencyKey } }) })) { toast('Licenças entregues.'); d.reload(); }
  };
  return (
    <section className="page">
      <PageHead title="Minhas revendas" />
      <LoadError error={d.error} onRetry={d.reload} />
      <div className="stats stats--compact"><Stat label="Revendas diretas" value={n ? n.childrenTotal ?? rows.length : '—'} hint="Sob sua gestão" tone="accent" icon="users" /></div>
      {n && !canInvite && <p className="page-sub">Sua conta ainda não está habilitada como Master. Peça a liberação à DeltaTV para convidar revendas.</p>}
      <TableCard loading={d.loading && !n} cols={5} head={<><th>Revenda</th><th>Tipo</th><th>Equipe</th><th>Status</th><th className="actions" /></>}
        empty={n && !rows.length && <Empty icon="briefcase" title="Nenhuma revenda na sua rede" text="As revendas convidadas por você aparecem aqui." />}>
        {rows.map((c) => {
          const pending = c.status === 'suspended' && c.status_reason === PENDING;
          return (
            <tr key={c.id}><td><div className="cell-person"><b>{c.name || '—'}</b><small>{c.contact_email}</small></div></td>
              <td>{c.distribution_role === 'master' ? 'Submaster' : 'Revenda'}</td><td>{c.children_count || 0}</td>
              <td><Badge status={pending ? 'pending' : c.status} /></td>
              <td className="actions"><RowActions items={canInvite ? [
                pending && { label: 'Aprovar', onClick: () => change(c, 'approve', 'Aprovar revenda', 'Aprovar') },
                pending && { label: 'Recusar', danger: true, onClick: () => change(c, 'reject', 'Recusar cadastro', 'Recusar') },
                c.status === 'active' && canSell && { label: 'Entregar licenças', onClick: () => deliver(c) },
                c.status === 'active' && { label: 'Suspender', danger: true, onClick: () => change(c, 'suspend', 'Suspender revenda', 'Suspender') },
                c.status === 'suspended' && c.status_reason === 'Suspensa pelo Master' && { label: 'Reativar', onClick: () => change(c, 'approve', 'Reativar revenda', 'Reativar') },
              ] : []} /></td>
            </tr>
          );
        })}
      </TableCard>
      <Pager meta={{ page, totalPages: Math.ceil((n?.childrenTotal || 0) / (n?.childrenPageSize || 50)) }} onPage={setPage} />
      {canInvite && <Convites />}
      {canSell && <Precos />}
    </section>
  );
}
