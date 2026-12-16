import { useState } from 'react';
import { Icon } from '../icons.jsx';
import { api, notifyChanged } from '../lib/api.js';
import { fmtDate, fmtDay } from '../lib/format.js';
import { Badge, CopyButton, DataTable, Empty, LoadError, PageHead, Pager, RowActions, Stat, Tabs, useLoad, useUi } from '../ui.jsx';

const isPending = (c) => (c.effectiveStatus || c.status) === 'pending';
const isActive = (c) => (c.effectiveStatus || c.status) === 'active';

function Convites() {
  const d = useLoad(() => api('/partner/network/invites'));
  const rows = d.data?.data || [];
  const { dialog, confirm, act } = useUi();
  const create = async () => {
    const r = await dialog({ title: 'Novo convite', confirmLabel: 'Gerar link', fields: [
      { name: 'maxUses', label: 'Quantas revendas podem usar (vazio = sem limite)', type: 'number', min: 1, step: 1 },
      { name: 'daysValid', label: 'Validade em dias (vazio = não vence)', type: 'number', min: 1, step: 1 },
    ] });
    if (!r) return;
    const res = await act(() => api('/partner/network/invites', { method: 'POST', body: { maxUses: r.maxUses ? Number(r.maxUses) : null, daysValid: r.daysValid ? Number(r.daysValid) : null } }));
    if (!res || res === true) return;
    notifyChanged();
    await dialog({ title: 'Convite criado', hideCancel: true, confirmLabel: 'Fechar',
      body: <><p className="modal-text">Envie este link para a nova revenda. Ele só aparece agora.</p><p className="mono wrap link-box">{res.url}</p><CopyButton text={res.url} label="Copiar link" done="Link copiado." small={false} /></> });
  };
  const revoke = async (i) => {
    if (await confirm('Quem ainda não usou este link não consegue mais se cadastrar.', { title: 'Revogar convite', danger: true, confirmLabel: 'Revogar' })
      && await act(() => api(`/partner/network/invites/${i.id}/revoke`, { method: 'POST' }), 'Convite revogado.')) notifyChanged();
  };
  return (
    <>
      <div className="section-head"><span className="muted">Links para novas revendas se cadastrarem na sua rede.</span><button className="btn primary" type="button" onClick={create}><Icon name="plus" />Novo convite</button></div>
      <LoadError error={d.error} onRetry={d.reload} />
      <DataTable loading={d.loading} cols={5} head={<><th>Criado em</th><th>Usos</th><th>Validade</th><th>Status</th><th className="actions" /></>}
        empty={d.data && !rows.length && <Empty icon="user-plus" title="Nenhum convite" text='Use "Novo convite" para gerar um link de cadastro.' />}>
        {rows.map((i) => {
          const off = !!i.revokedAt, old = i.expiresAt && Date.parse(i.expiresAt) < Date.now(), full = i.maxUses && i.uses >= i.maxUses;
          return (
            <tr key={i.id}>
              <td>{fmtDate(i.createdAt)}</td><td>{i.uses ?? 0}{i.maxUses ? ` / ${i.maxUses}` : ''}</td>
              <td>{i.expiresAt ? fmtDay(i.expiresAt) : <span className="muted">Não vence</span>}</td>
              <td><Badge status={off || old || full ? 'blocked' : 'active'} label={off ? 'Revogado' : old ? 'Vencido' : full ? 'Esgotado' : 'Válido'} /></td>
              <td className="actions">{!off && <RowActions items={[{ label: 'Revogar', danger: true, onClick: () => revoke(i) }]} />}</td>
            </tr>
          );
        })}
      </DataTable>
    </>
  );
}

function Filhas() {
  const { dialog, confirm, act } = useUi();
  const [page, setPage] = useState(1);
  const d = useLoad(() => api('/partner/network', { query: { page, pageSize: 50 } }), [page]);
  const n = d.data, rows = n?.children || [];
  const done = () => { notifyChanged(); d.reload(); };
  const renew = async (c) => {
    const r = await dialog({ title: `Renovar painel de ${c.name}`, body: `Gasta 1 crédito por mês do seu saldo. Vence hoje em ${fmtDay(c.ends_at)}.`, confirmLabel: 'Renovar',
      fields: [{ name: 'months', label: 'Meses', type: 'number', value: 1, min: 1, max: 36, step: 1, required: true }] });
    if (!r) return;
    const months = Math.max(1, Math.min(36, Math.floor(Number(r.months) || 1)));
    if (await act(() => api(`/partner/network/children/${c.id}/renew`, { method: 'POST', body: { months, idempotencyKey: crypto.randomUUID() } }), 'Painel renovado.')) done();
  };
  const addManual = async () => {
    const r = await dialog({ title: 'Cadastrar revenda', confirmLabel: 'Cadastrar', body: 'A revenda entra na sua rede já ativa e faz login com o e-mail e a senha abaixo.', fields: [
      { name: 'contactName', label: 'Nome', required: true, minLength: 2, maxLength: 160 },
      { name: 'email', label: 'E-mail', type: 'email', required: true, maxLength: 200 },
      { name: 'phone', label: 'WhatsApp / telefone (opcional)', type: 'tel', minLength: 8, maxLength: 40, inputMode: 'tel' },
      { name: 'password', label: 'Senha provisória', type: 'password', required: true, minLength: 12, maxLength: 128, hint: 'Mínimo de 12 caracteres. Repasse à revenda e peça para trocar depois.' },
    ] });
    if (!r) return;
    if (r.password.length < 12) { await dialog({ title: 'Senha curta', body: 'A senha precisa ter pelo menos 12 caracteres.', hideCancel: true, confirmLabel: 'Entendi' }); return; }
    const body = { contactName: r.contactName.trim(), email: r.email.trim(), password: r.password, ...(r.phone?.trim() ? { phone: r.phone.trim() } : {}) };
    if (await act(() => api('/partner/network/children', { method: 'POST', body }), 'Revenda cadastrada. Ela já pode entrar.')) done();
  };
  const decide = async (c, action) => {
    const T = { approve: ['Aprovar revenda', 'Aprovar', 'Revenda aprovada.', false], suspend: ['Suspender revenda', 'Suspender', 'Revenda suspensa.', true], reject: ['Recusar cadastro', 'Recusar', 'Cadastro recusado.', true] }[action];
    if (await confirm(`${c.name} · ${c.email || c.contact_email || ''}`, { title: T[0], confirmLabel: T[1], danger: T[3] })
      && await act(() => api(`/partner/network/children/${c.id}/${action}`, { method: 'POST' }), T[2])) done();
  };
  return (
    <>
      <div className="section-head"><span className="muted">Cadastre uma revenda agora ou envie um link na aba Convites.</span><button className="btn primary" type="button" onClick={addManual}><Icon name="plus" />Cadastrar revenda</button></div>
      <LoadError error={d.error} onRetry={d.reload} />
      <div className="stats stats--compact"><Stat label="Revendas diretas" value={n ? n.childrenTotal ?? rows.length : '—'} hint="Sob sua gestão" tone="accent" icon="users" /></div>
      <DataTable loading={d.loading} cols={6} head={<><th>Revenda</th><th>Tipo</th><th>Equipe</th><th>Painel vence em</th><th>Status</th><th className="actions" /></>}
        empty={n && !rows.length && <Empty icon="briefcase" title="Nenhuma revenda na sua rede" text="As revendas convidadas por você aparecem aqui." />}>
        {rows.map((c) => (
          <tr key={c.id}>
            <td><div className="cell-person"><b>{c.name || '—'}</b><small>{c.email || c.contact_email}</small></div></td>
            <td>{c.distribution_role === 'master' ? 'Submaster' : 'Revenda'}</td><td>{c.children_count || 0}</td><td>{fmtDay(c.ends_at)}</td>
            <td><Badge status={c.effectiveStatus || c.status} /></td>
            <td className="actions"><RowActions items={[
              isPending(c) && { label: 'Aprovar', onClick: () => decide(c, 'approve') },
              isPending(c) && { label: 'Recusar', danger: true, onClick: () => decide(c, 'reject') },
              !isPending(c) && { label: 'Renovar', onClick: () => renew(c) },
              isActive(c) && { label: 'Suspender', danger: true, onClick: () => decide(c, 'suspend') },
              (c.effectiveStatus || c.status) === 'suspended' && { label: 'Reativar', onClick: () => decide(c, 'approve') },
            ]} /></td>
          </tr>
        ))}
      </DataTable>
      <Pager meta={{ page, totalPages: Math.ceil((n?.childrenTotal || 0) / (n?.childrenPageSize || 50)) }} onPage={setPage} />
    </>
  );
}

export default function Revendas() {
  const [tab, setTab] = useState('revendas');
  return (
    <section className="page">
      <PageHead title="Minhas revendas" />
      <Tabs tabs={[['revendas', 'Revendas'], ['convites', 'Convites']]} value={tab} onChange={setTab} />
      {tab === 'revendas' ? <Filhas /> : <Convites />}
    </section>
  );
}
