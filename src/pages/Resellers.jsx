import { useState } from 'react';
import { rp } from '../api.js';
import { date, STATE, whatsapp } from '../format.js';
import { Badge, CopyButton, Page, Pager, Table, useLoad, useUi } from '../ui.jsx';

const months = (min = 1, value = 1) => ({ name: 'months', label: min ? 'Meses' : 'Meses (0 = teste grátis)', type: 'number', min, max: 36, step: 1, value, required: true });

export default function Resellers({ me, reload }) {
  if (!me.canCreateResellers) return (
    <Page title="Minhas revendas">
      <p className="card">{me.plan === 'trial' ? 'Revenda em teste não cria outras revendas. ' : ''}Renove o seu painel para criar revendas e ter o seu link de convite. <a href="#/creditos">Renovar</a></p>
    </Page>
  );
  return <Network me={me} reload={reload} />;
}

function Network({ me, reload }) {
  const { form } = useUi();
  const [page, setPage] = useState(1);
  const list = useLoad(() => rp('/resellers', { query: { page, pageSize: 25 } }), [page]);
  const invite = useLoad(() => rp('/invite'));
  const done = () => { list.reload(); reload(); };

  const rotate = async () => {
    if (await form({ title: 'Gerar novo link', submit: 'Gerar novo', danger: true, text: 'O link atual para de funcionar. Quem já criou conta continua na sua rede.',
      onSubmit: () => rp('/invite/rotate', { method: 'POST' }) })) invite.reload();
  };
  const create = async () => {
    if (await form({
      title: 'Cadastrar revenda', submit: 'Cadastrar', text: `Seu saldo: ${me.credits} crédito(s). Cada mês liberado gasta 1.`,
      fields: [
        { name: 'name', label: 'Nome', required: true, minLength: 2, maxLength: 160 },
        { name: 'email', label: 'E-mail', type: 'email', required: true },
        { name: 'phone', label: 'WhatsApp (opcional)', type: 'tel', minLength: 8, maxLength: 40 },
        { name: 'password', label: 'Senha provisória (mínimo 12)', type: 'password', required: true, minLength: 12, maxLength: 128, autoComplete: 'new-password' },
        { name: 'role', label: 'Tipo', value: 'reseller', options: [['reseller', 'Revenda'], ['master', 'Revenda Master']] },
        months(0, 0),
      ],
      onSubmit: (v) => rp('/resellers', { method: 'POST', body: {
        name: v.name.trim(), email: v.email.trim(), password: v.password, role: v.role, months: Number(v.months), ...(v.phone.trim() ? { phone: v.phone.trim() } : {}),
      } }),
    })) done();
  };
  const renew = async (c) => {
    const idempotencyKey = crypto.randomUUID(); // repetir o envio não cobra duas vezes
    if (await form({ title: `Renovar ${c.name}`, submit: 'Renovar', text: `Gasta 1 crédito por mês. Seu saldo: ${me.credits}.`, fields: [months()],
      onSubmit: (v) => rp(`/resellers/${c.id}/renew`, { method: 'POST', body: { months: Number(v.months), idempotencyKey } }) })) done();
  };
  const transfer = async (c) => {
    const idempotencyKey = crypto.randomUUID();
    if (await form({ title: `Repassar créditos para ${c.name}`, submit: 'Repassar', text: `Seu saldo: ${me.credits}.`,
      fields: [{ name: 'quantity', label: 'Créditos', type: 'number', min: 1, step: 1, value: 1, required: true }],
      onSubmit: (v) => rp(`/resellers/${c.id}/transfer-credits`, { method: 'POST', body: { quantity: Number(v.quantity), idempotencyKey } }) })) done();
  };
  const promote = async (c) => {
    if (await form({ title: 'Tornar Revenda Master', submit: 'Tornar Master', text: `${c.name} passa a comprar créditos, criar revendas e ter o próprio link de convite.`,
      onSubmit: () => rp(`/resellers/${c.id}/make-master`, { method: 'POST' }) })) done();
  };

  const url = invite.data?.url;
  return (
    <Page title="Minhas revendas" actions={<button type="button" className="btn primary" onClick={create}>Cadastrar revenda</button>}>
      <div className="card">
        <h2>Seu link de convite</h2>
        <p className="muted">Quem abrir este link cria a conta já na sua rede, em teste grátis. Não gasta crédito.</p>
        {invite.error && <p className="error">{invite.error}</p>}
        {url && <>
          <p className="link-box mono">{url}</p>
          <div className="actions">
            <CopyButton text={url} label="Copiar link" />
            <a className="btn small" href={`https://wa.me/?text=${encodeURIComponent(`Crie sua revenda: ${url}`)}`} target="_blank" rel="noopener noreferrer">Enviar no WhatsApp</a>
            <button type="button" className="btn small" onClick={rotate}>Gerar novo link</button>
          </div>
        </>}
      </div>
      <Table load={list} rows={list.data?.data} empty="Nenhuma revenda na sua rede ainda." columns={[
        ['Revenda', (c) => <><b>{c.name}</b><div className="muted">{c.email}</div>{whatsapp(c.phone) && <a href={whatsapp(c.phone)} target="_blank" rel="noopener noreferrer">WhatsApp</a>}</>],
        ['Tipo', (c) => (c.role === 'master' ? 'Master' : 'Revenda')],
        ['Vence em', (c) => date(c.endsAt)],
        ['Situação', (c) => <Badge tone={STATE[c.state]?.[1]}>{STATE[c.state]?.[0]}</Badge>],
        ['Clientes', (c) => c.clients],
        ['Ações', (c) => (
          <span className="actions">
            <button type="button" className="btn small primary" onClick={() => renew(c)}>Renovar</button>
            {c.role === 'master'
              ? <button type="button" className="btn small" onClick={() => transfer(c)}>Repassar créditos</button>
              : <button type="button" className="btn small" onClick={() => promote(c)}>Tornar Master</button>}
          </span>
        )],
      ]} />
      <Pager meta={list.data?.meta} onPage={setPage} />
    </Page>
  );
}
