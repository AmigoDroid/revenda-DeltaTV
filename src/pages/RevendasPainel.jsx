import { useState } from 'react';
import { Icon } from '../icons.jsx';
import { api, notifyChanged } from '../lib/api.js';
import { fmtDay, whatsapp } from '../lib/format.js';
import { Badge, CopyButton, DataTable, Empty, LoadError, PageHead, Pager, RowActions, useLoad, useUi } from '../ui.jsx';

const STATE = { trial: ['pending', 'Em teste'], active: ['active', 'Ativa'], grace: ['pending', 'Vencida (carência)'], disabled: ['expired', 'Desativada'] };

/** Link de convite da Revenda Master: quem abrir cria a conta já nesta rede, em teste grátis. */
function LinkDeConvite() {
  const d = useLoad(() => api('/partner/invite'));
  const { confirm, act } = useUi();
  const url = d.data?.url;
  const rotate = async () => {
    if (await confirm('O link atual para de funcionar. Quem já criou conta continua na sua rede.', { title: 'Gerar novo link', danger: true, confirmLabel: 'Gerar novo' })
      && await act(() => api('/partner/invite/rotate', { method: 'POST' }), 'Novo link gerado.')) d.reload();
  };
  return (
    <div className="card">
      <div className="card-head"><h2 className="card-title"><Icon name="link" />Seu link de convite</h2></div>
      <div style={{ display: 'grid', gap: 12, padding: '0 20px 20px' }}>
      <p className="muted">Quem abrir este link cria a conta já na sua rede, como revenda em teste grátis. Não gasta crédito.</p>
      <LoadError error={d.error} onRetry={d.reload} />
      {url && <>
        <p className="mono wrap link-box">{url}</p>
        <span className="row-actions">
          <CopyButton text={url} label="Copiar link" done="Link copiado." small={false} className="primary" />
          <a className="btn" href={`https://wa.me/?text=${encodeURIComponent(`Crie sua revenda DeltaTV: ${url}`)}`} target="_blank" rel="noopener noreferrer"><Icon name="message-circle" className="icon--sm" />Enviar no WhatsApp</a>
          <button type="button" className="btn ghost" onClick={rotate}><Icon name="refresh-cw" className="icon--sm" />Gerar novo link</button>
        </span>
      </>}
      </div>
    </div>
  );
}

const askMonths = (value = 1, min = 1) => ({ name: 'months', label: min ? 'Meses' : 'Meses (0 = teste grátis)', type: 'number', value, min, max: 36, step: 1, required: true });

function Rede({ me }) {
  const { dialog, confirm, act } = useUi();
  const [page, setPage] = useState(1);
  const d = useLoad(() => api('/partner/resellers', { query: { page, pageSize: 50 } }), [page]);
  const rows = d.data?.data || [];
  const done = () => { notifyChanged(); d.reload(); };
  const renew = async (c) => {
    const r = await dialog({ title: `Renovar painel de ${c.name}`, body: `Gasta 1 crédito por mês. Seu saldo: ${me.credits}.`, confirmLabel: 'Renovar', fields: [askMonths()] });
    if (r && await act(() => api(`/partner/resellers/${c.id}/renew`, { method: 'POST', body: { months: Number(r.months), idempotencyKey: crypto.randomUUID() } }), 'Painel renovado.')) done();
  };
  const transfer = async (c) => {
    const r = await dialog({ title: `Repassar créditos para ${c.name}`, body: `Seu saldo: ${me.credits}.`, confirmLabel: 'Repassar', fields: [{ name: 'quantity', label: 'Créditos', type: 'number', value: 1, min: 1, step: 1, required: true }] });
    if (r && await act(() => api(`/partner/resellers/${c.id}/transfer-credits`, { method: 'POST', body: { quantity: Number(r.quantity), idempotencyKey: crypto.randomUUID() } }), 'Créditos repassados.')) done();
  };
  const promote = async (c) => {
    if (await confirm(`${c.name} passa a comprar créditos, criar revendas e ter o próprio link de convite.`, { title: 'Tornar Revenda Master', confirmLabel: 'Tornar Master' })
      && await act(() => api(`/partner/resellers/${c.id}/make-master`, { method: 'POST' }), 'Agora é Revenda Master.')) done();
  };
  const add = async () => {
    const r = await dialog({ title: 'Cadastrar revenda', confirmLabel: 'Cadastrar', fields: [
      { name: 'name', label: 'Nome', required: true, minLength: 2, maxLength: 160 },
      { name: 'email', label: 'E-mail', type: 'email', required: true, maxLength: 200 },
      { name: 'phone', label: 'WhatsApp (opcional)', type: 'tel', minLength: 8, maxLength: 40, inputMode: 'tel' },
      { name: 'password', label: 'Senha provisória (mínimo 12)', type: 'password', required: true, minLength: 12, maxLength: 128 },
      { name: 'role', label: 'Tipo', type: 'select', value: 'reseller', options: [['reseller', 'Revenda'], ['master', 'Revenda Master']] },
      askMonths(0, 0),
    ] });
    if (!r) return;
    const body = { name: r.name.trim(), email: r.email.trim(), password: r.password, role: r.role, months: Number(r.months) || 0, ...(r.phone?.trim() ? { phone: r.phone.trim() } : {}) };
    if (await act(() => api('/partner/resellers', { method: 'POST', body }), 'Revenda cadastrada. Ela já pode entrar.')) done();
  };
  return (
    <>
      <div className="section-head"><span className="muted">Cadastre aqui ou envie o seu link de convite.</span><button className="btn primary" type="button" onClick={add}><Icon name="plus" />Cadastrar revenda</button></div>
      <LoadError error={d.error} onRetry={d.reload} />
      <DataTable loading={d.loading} cols={5} head={<><th>Revenda</th><th>Tipo</th><th>Vence em</th><th>Situação</th><th className="actions" /></>}
        empty={d.data && !rows.length && <Empty icon="briefcase" title="Nenhuma revenda na sua rede" text="As revendas criadas por você ou pelo seu link aparecem aqui." />}>
        {rows.map((c) => {
          const wa = whatsapp(c.phone), master = c.role === 'master';
          return (
            <tr key={c.id}>
              <td><div className="cell-person"><b>{c.name}</b><small>{c.email}{wa && <> · <a href={wa} target="_blank" rel="noopener noreferrer">WhatsApp</a></>}</small></div></td>
              <td>{master ? 'Master' : 'Revenda'}</td><td>{fmtDay(c.endsAt)}</td>
              <td><Badge status={STATE[c.state]?.[0]} label={STATE[c.state]?.[1] || c.state} /></td>
              <td className="actions"><RowActions items={[
                { label: 'Renovar', onClick: () => renew(c) },
                master && { label: 'Repassar créditos', onClick: () => transfer(c) },
                !master && { label: 'Tornar Master', onClick: () => promote(c) },
              ]} /></td>
            </tr>
          );
        })}
      </DataTable>
      <Pager meta={d.data?.meta} onPage={setPage} />
    </>
  );
}

export default function RevendasPainel({ me }) {
  return (
    <section className="page">
      <PageHead title="Minhas revendas" />
      {me.canCreateResellers
        ? <><LinkDeConvite /><Rede me={me} /></>
        : <div className="card card--pad"><p>Revenda em teste não cria outras revendas. Renove o painel para liberar o seu link de convite.</p><a className="btn primary" href="#/comprar">Renovar meu painel</a></div>}
    </section>
  );
}
