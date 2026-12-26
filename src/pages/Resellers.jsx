import { useEffect, useState } from 'react';
import { openChatDock } from '../chatDock.js';
import { rp } from '../api.js';
import { date, dateTime, STATE, whatsapp } from '../format.js';
import { Icon } from '../icons.jsx';
import { Badge, Callout, Card, CopyButton, Page, Pager, RowActions, Stat, Table, useLoad, useUi } from '../ui.jsx';

const months = (min = 1, value = 1) => ({ name: 'months', label: min ? 'Meses' : 'Meses (0 = teste grátis)', type: 'number', min, max: 36, step: 1, value, required: true });

/** Renovar e repassar créditos: usado pela lista e pela tela da revenda. */
export function useResellerActions(me, done) {
  const { form, run, openDrawer } = useUi();
  const renew = async (c) => {
    const idempotencyKey = crypto.randomUUID(); // repetir o envio não cobra duas vezes
    if (await form({ title: `Renovar ${c.name}`, submit: 'Renovar', text: me.canRenewResellers === false ? 'Para renovar uma revenda, primeiro pague o seu painel e compre créditos, em Créditos no menu.' : `Gasta 1 crédito por mês. Seu saldo: ${me.credits}.`, fields: [months()],
      onSubmit: (v) => rp(`/resellers/${c.id}/renew`, { method: 'POST', body: { months: Number(v.months), idempotencyKey } }) })) done();
  };
  const transfer = async (c) => {
    const idempotencyKey = crypto.randomUUID();
    const min = me.minCredits || 1;
    if (await form({ title: `Repassar créditos para ${c.name}`, submit: 'Repassar', text: `Seu saldo: ${me.credits}.${min > 1 ? ` Mínimo por repasse: ${min}.` : ''}`,
      fields: [{ name: 'quantity', label: 'Créditos', type: 'number', min, step: 1, value: min, required: true }],
      onSubmit: (v) => rp(`/resellers/${c.id}/transfer-credits`, { method: 'POST', body: { quantity: Number(v.quantity), idempotencyKey } }) })) done();
  };
  const edit = async (c) => {
    if (await form({ title: `Editar ${c.name}`, submit: 'Salvar',
      text: 'A anotação é só sua: a revenda não vê.',
      fields: [
        { name: 'name', label: 'Nome', value: c.name, required: true, minLength: 2, maxLength: 160 },
        { name: 'phone', label: 'WhatsApp', type: 'tel', value: c.phone || '', maxLength: 40 },
        { name: 'note', label: 'Anotação (opcional)', type: 'textarea', rows: 3, value: c.note || '', maxLength: 1000 },
      ],
      onSubmit: (v) => rp(`/resellers/${c.id}`, { method: 'PATCH', body: { name: v.name.trim(), phone: v.phone.trim(), note: v.note.trim() } }) })) done();
  };
  const suspend = async (c) => {
    if (await form({ title: `Suspender ${c.name}`, submit: 'Suspender', danger: true,
      text: 'A revenda perde o acesso ao painel e os clientes dela ficam sem acesso à TV até você reativar. Use para inadimplência.',
      fields: [{ name: 'reason', label: 'Motivo', required: true, minLength: 3, maxLength: 300 }],
      onSubmit: (v) => rp(`/resellers/${c.id}/suspend`, { method: 'POST', body: { reason: v.reason.trim() } }) })) done();
  };
  const reactivate = async (c) => {
    if (await form({ title: `Reativar ${c.name}`, submit: 'Reativar', text: 'O acesso da revenda e dos clientes dela volta na hora.', fields: [],
      onSubmit: () => rp(`/resellers/${c.id}/reactivate`, { method: 'POST', body: {} }) })) done();
  };
  const password = async (c) => {
    if (await form({ title: `Nova senha para ${c.name}`, submit: 'Trocar senha', danger: true,
      text: 'A revenda é desconectada de todos os aparelhos e entra com a senha nova. Combine a senha por uma conversa segura.',
      fields: [{ name: 'password', label: 'Senha nova (mínimo 8)', type: 'password', required: true, minLength: 8, maxLength: 128, autoComplete: 'new-password' }],
      onSubmit: (v) => rp(`/resellers/${c.id}/password`, { method: 'POST', body: { password: v.password } }) })) done();
  };
  const chat = (c) => openChatDock({
    id: `child:${c.id}`, title: `Conversa · ${c.name}`,
    getUrl: async () => (await run(() => rp(`/resellers/${c.id}/chat`, { method: 'POST', body: {} })))?.url,
  });
  const details = (c) => openDrawer({ kicker: 'Revenda', title: c.name, meta: c.email, body: () => <Details id={c.id} /> });
  // Revenda EM TESTE (link de convite): apaga a conta e os clientes/TVs dela, para o painel e o servidor ficarem limpos.
  const remove = async (c) => {
    const what = [c.clients && `${c.clients} cliente(s)`, c.devices && `${c.devices} aparelho(s)`].filter(Boolean).join(' e ');
    if (await form({ title: 'Apagar revenda?', submit: 'Sim, apagar', cancel: 'Não', danger: true,
      text: `Vai apagar a revenda em teste ${c.name}. Ela sai da sua rede e não consegue mais entrar.${what ? ` ${what} dela também serão apagados.` : ''} Não dá para desfazer.`,
      onSubmit: () => rp(`/resellers/${c.id}/delete`, { method: 'POST', body: { confirmation: c.name } }) })) done();
  };
  const hello = (c) => { const w = whatsapp(c.phone); return w && `${w}?text=${encodeURIComponent(`Olá, ${c.name}! Aqui é ${me.name}, da rede DeltaTV.`)}`; };
  return (c) => [
    { label: 'Ver detalhes', onClick: () => details(c) },
    { label: 'Conversar no chat', onClick: () => chat(c) },
    hello(c) && { label: 'Chamar no WhatsApp', onClick: () => window.open(hello(c), '_blank', 'noopener') },
    { label: 'Editar dados e anotação', onClick: () => edit(c) },
    { label: 'Renovar', onClick: () => renew(c) },
    c.role === 'master' && c.plan === 'paid' && { label: 'Repassar créditos', onClick: () => transfer(c) },
    { label: 'Redefinir senha', onClick: () => password(c) },
    c.suspended ? { label: 'Reativar', onClick: () => reactivate(c) } : { label: 'Suspender', danger: true, onClick: () => suspend(c) },
    c.plan === 'trial' && !c.resellers && { label: 'Apagar revenda em teste', danger: true, onClick: () => remove(c) },
  ];
}

function Details({ id }) {
  const load = useLoad(() => rp(`/resellers/${id}`), [id]);
  const d = load.data;
  if (load.error) return <p className="error">{load.error}</p>;
  if (!d) return <p className="muted">Carregando…</p>;
  const rows = [['E-mail', d.email], ['WhatsApp', d.phone || '—'], ['Situação', STATE[d.state]?.[0]], ['Vence em', date(d.endsAt)], ['Cadastro', dateTime(d.createdAt)],
    ['Saldo de créditos', d.credits], ['Clientes', d.clients], ['Aparelhos', d.devices], ['Revendas abaixo', d.resellers]];
  return (
    <section className="detail-block">
      <dl className="kv">{rows.map(([k, v]) => <div key={k} style={{ display: 'contents' }}><dt>{k}</dt><dd>{v ?? '—'}</dd></div>)}</dl>
      {d.note && <p className="muted" style={{ whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}><b>Anotação:</b> {d.note}</p>}
    </section>
  );
}

export default function Resellers({ me, reload }) {
  if (!me.canCreateResellers) return (
    <Page title="Minhas revendas">
      <Callout>Renove o seu painel para criar revendas e ter o seu link de convite. <a href="#/creditos"><b>Renovar</b></a></Callout>
    </Page>
  );
  return <Network me={me} reload={reload} />;
}

function Network({ me, reload }) {
  const { form, toast } = useUi();
  const [page, setPage] = useState(1);
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const [state, setState] = useState('');
  useEffect(() => { const t = setTimeout(() => { setQ(text.trim()); setPage(1); }, 300); return () => clearTimeout(t); }, [text]);
  const list = useLoad(() => rp('/resellers', { query: { page, pageSize: 25, q, state } }), [page, q, state]);
  const invite = useLoad(() => rp('/invite'));
  const done = () => { list.reload(); reload(); };

  // Apaga de uma vez as revendas em teste que já venceram (sem revendas abaixo delas).
  const cleanTrials = async () => {
    let out = null;
    if (await form({ title: 'Apagar testes vencidos?', submit: 'Sim, apagar', cancel: 'Não', danger: true,
      text: 'Vai apagar todas as revendas em teste da sua rede que já venceram, junto com os clientes e aparelhos delas. Revendas pagas ou ainda no teste não são tocadas. Não dá para desfazer.',
      onSubmit: async () => { out = await rp('/resellers/delete-expired-trials', { method: 'POST', body: { confirm: 'APAGAR' } }); } })) {
      toast(out?.deleted ? `${out.deleted} revenda(s) em teste apagada(s).${out.more ? ' Ainda há mais: clique de novo.' : ''}` : 'Nenhuma revenda em teste vencida.');
      done();
    }
  };
  const rotate = async () => {
    if (await form({ title: 'Gerar novo link', submit: 'Gerar novo', danger: true, text: 'O link atual para de funcionar. Quem já criou conta continua na sua rede.',
      onSubmit: () => rp('/invite/rotate', { method: 'POST' }) })) invite.reload();
  };
  const free = me.canRenewResellers === false; // em teste: convida e cadastra de graça; renovar só com o painel pago e créditos
  const create = async () => {
    if (await form({
      title: 'Cadastrar revenda', submit: 'Cadastrar', text: free ? 'A revenda começa em teste grátis. Não gasta crédito.' : `Seu saldo: ${me.credits} crédito(s). Cada mês liberado gasta 1.`,
      fields: [
        { name: 'name', label: 'Nome', required: true, minLength: 2, maxLength: 160 },
        { name: 'email', label: 'E-mail', type: 'email', required: true },
        { name: 'phone', label: 'WhatsApp (opcional)', type: 'tel', minLength: 8, maxLength: 40 },
        { name: 'password', label: 'Senha provisória (mínimo 8)', type: 'password', required: true, minLength: 8, maxLength: 128, autoComplete: 'new-password' },
        ...(free ? [] : [months(0, 0)]),
      ],
      onSubmit: (v) => rp('/resellers', { method: 'POST', body: {
        name: v.name.trim(), email: v.email.trim(), password: v.password, months: free ? 0 : Number(v.months), ...(v.phone.trim() ? { phone: v.phone.trim() } : {}),
      } }),
    })) done();
  };
  const actions = useResellerActions(me, done);

  const url = invite.data?.url;
  return (
    <Page title="Minhas revendas" actions={<button type="button" className="btn primary" onClick={create}><Icon name="user-plus" />Cadastrar revenda</button>}>
      <div className="stats stats--compact">
        <Stat label="Revendas diretas" value={list.data?.meta?.total ?? list.data?.data?.length} hint="sob sua gestão" />
        <Stat label="Seu saldo" value={me.credits} hint="créditos" href="#/creditos" />
      </div>
      {free && <Callout icon="info">Você já pode convidar revendas, de graça. Só para <b>renovar</b> uma delas depois do teste é que você precisa pagar o seu painel e comprar créditos. <a href="#/creditos"><b>Ver como</b></a></Callout>}
      <Card icon="link" title="Seu link de convite">
        <div className="card-body">
          <p className="muted">Quem abrir este link cria a conta já na sua rede, em teste grátis, e também pode convidar outras. Não gasta crédito: ele só é usado quando você renova uma revenda.</p>
          {invite.error && <p className="error">{invite.error}</p>}
          {url && <>
            <p className="link-box">{url}</p>
            <div className="btn-row">
              <CopyButton text={url} label="Copiar link" className="primary" />
              <a className="btn" href={`https://wa.me/?text=${encodeURIComponent(`Crie sua revenda: ${url}`)}`} target="_blank" rel="noopener noreferrer"><Icon name="message-circle" className="icon--sm" />Enviar no WhatsApp</a>
              <button type="button" className="btn ghost" onClick={rotate}><Icon name="refresh-cw" className="icon--sm" />Gerar novo link</button>
            </div>
          </>}
        </div>
      </Card>
      <div className="filters">
        <label className="control search"><Icon name="search" /><input type="search" placeholder="Buscar por nome, e-mail ou WhatsApp" aria-label="Buscar revenda" value={text} maxLength={80} onChange={(e) => setText(e.target.value)} /></label>
        <div className="filter-row">
          <select aria-label="Situação" value={state} onChange={(e) => { setState(e.target.value); setPage(1); }}>
            <option value="">Todas as situações</option><option value="active">Ativas</option><option value="trial">Em teste</option>
            <option value="grace">Vencidas (carência)</option><option value="disabled">Desativadas</option><option value="suspended">Suspensas</option>
          </select>
        </div>
        <button type="button" className="btn small ghost" onClick={cleanTrials}><Icon name="trash-2" className="icon--sm" />Limpar testes vencidos</button>
        <b className="filters-total">{list.data?.meta?.total != null ? `${list.data.meta.total} no total` : ''}</b>
      </div>
      <Table load={list} rows={list.data?.data} emptyIcon="briefcase" emptyTitle={q || state ? 'Nenhuma revenda encontrada' : 'Nenhuma revenda na sua rede'} emptyText={q || state ? 'Tente outro nome ou limpe o filtro.' : 'Cadastre uma revenda ou envie o seu link de convite.'} columns={[
        ['Revenda', (c) => <div className="cell-person"><b>{c.name}</b><small>{c.email}</small>{c.note && <small className="muted" title={c.note}>📝 {c.note.slice(0, 40)}{c.note.length > 40 ? '…' : ''}</small>}{whatsapp(c.phone) && <small><a href={whatsapp(c.phone)} target="_blank" rel="noopener noreferrer">WhatsApp</a></small>}</div>],
        ['Criar revendas', (c) => (c.role !== 'master' ? <Badge tone="bad">Bloqueado</Badge> : 'Liberado')],
        ['Vence em', (c) => date(c.endsAt)],
        ['Situação', (c) => <Badge tone={STATE[c.state]?.[1]}>{STATE[c.state]?.[0]}</Badge>],
        ['Clientes', (c) => c.clients],
        ['Aparelhos', (c) => c.devices],
        ['Revendas', (c) => c.resellers],
        ['Ações', (c) => <RowActions items={actions(c)} />],
      ]} />
      <Pager meta={list.data?.meta} onPage={setPage} />
    </Page>
  );
}
