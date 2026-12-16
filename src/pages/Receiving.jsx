import { useState } from 'react';
import { rp } from '../api.js';
import { dateTime, money } from '../format.js';
import { Callout, Card, Field, LoadError, Page, Pager, RowActions, Table, useLoad, useUi } from '../ui.jsx';

const KEY = [['cpf_cnpj', 'CPF ou CNPJ'], ['email', 'E-mail'], ['phone', 'Celular'], ['random', 'Chave aleatória']];
const METHOD = { pix_key: 'Chave Pix', mercadopago: 'Mercado Pago', infinitepay: 'InfinitePay' };
const STATUS = { pending: 'Aguardando', claimed: 'Disse que pagou', waiting: 'Pago, falta crédito', paid: 'Liberado', rejected: 'Recusado', cancelled: 'Cancelado', expired: 'Expirado' };
const amountText = (o) => (o.kind === 'renewal' ? `${o.credits} mês(es) de painel` : `${o.credits} crédito(s)`);

/** A Master escolhe como recebe e confirma o que a rede dela pagou. */
export default function Receiving({ me, reload }) {
  const config = useLoad(() => rp('/receiving'), []);
  const [page, setPage] = useState(1);
  const sales = useLoad(() => rp('/sales', { query: { page, pageSize: 20 } }), [page]);
  const { form, run } = useUi();
  const done = () => { sales.reload(); reload(); };

  const confirm = async (o) => {
    if (await form({ title: 'Confirmar pagamento', submit: o.status === 'waiting' ? 'Liberar' : 'Recebi o pagamento',
      text: `${o.status === 'waiting' ? '' : `Confira na sua conta se entraram ${money(o.amountCents)} de ${o.partnerName}. `}${amountText(o)}: sai ${o.credits} crédito(s) do seu saldo (${me.credits}).`,
      onSubmit: () => rp(`/sales/${o.id}/confirm`, { method: 'POST', body: {} }) })) done();
  };
  const reject = async (o) => {
    if (await form({ title: 'Recusar pedido', submit: 'Recusar', danger: true, text: `O pedido de ${o.partnerName} não libera nada.`,
      fields: [{ name: 'reason', label: 'Motivo', required: true, minLength: 3, maxLength: 300 }],
      onSubmit: (v) => rp(`/sales/${o.id}/reject`, { method: 'POST', body: { reason: v.reason } }) })) done();
  };

  return (
    <Page title="Recebimentos">
      <Callout>Quem está abaixo de você paga para você. O dinheiro cai na sua conta e o crédito correspondente sai do seu saldo ({me.credits}); por isso mantenha créditos comprados.</Callout>
      <LoadError load={config} />
      {config.data && <ConfigForm key={config.data.method || 'none'} initial={config.data} run={run} reload={config.reload} />}
      <h2 className="card-title">Pagamentos da minha rede{sales.data?.meta?.waiting > 0 && ` (${sales.data.meta.waiting} para resolver)`}</h2>
      <Table load={sales} rows={sales.data?.data} emptyIcon="wallet" emptyTitle="Nenhum pedido ainda" columns={[
        ['Quando', (o) => dateTime(o.createdAt)],
        ['Quem', (o) => <div className="cell-person"><b>{o.partnerName}</b><small>{o.partnerEmail}</small></div>],
        ['Pedido', (o) => <>{amountText(o)}<div className="muted">{money(o.amountCents)} · {METHOD[o.method]}</div></>],
        ['Situação', (o) => <>{STATUS[o.status] || o.status}{o.note && <div className="muted">{o.note}</div>}</>],
        ['Ações', (o) => {
          const open = ['pending', 'claimed'].includes(o.status) && o.method !== 'mercadopago';
          return <RowActions items={[
            (o.status === 'waiting' || open) && { label: o.status === 'waiting' ? 'Liberar' : 'Confirmar', onClick: () => confirm(o) },
            open && { label: 'Recusar', danger: true, onClick: () => reject(o) },
          ]} />;
        }],
      ]} />
      <Pager meta={sales.data?.meta} onPage={setPage} />
    </Page>
  );
}

function ConfigForm({ initial, run, reload }) {
  const [v, setV] = useState({
    method: initial.method || 'pix_key', pixKeyType: initial.pixKeyType, pixKey: initial.pixKey, pixName: initial.pixName,
    pixCity: initial.pixCity, accessToken: '', handle: initial.infinitePayHandle, apiKey: '', contact: initial.contact,
  });
  const [busy, setBusy] = useState(false);
  const bind = (name) => ({ value: v[name], onChange: (e) => setV((s) => ({ ...s, [name]: e.target.value })) });
  const save = async (e) => {
    e.preventDefault();
    const body = { method: v.method, contact: v.contact.trim() };
    if (v.method === 'pix_key') Object.assign(body, { pixKeyType: v.pixKeyType, pixKey: v.pixKey.trim(), pixName: v.pixName.trim(), pixCity: v.pixCity.trim() });
    if (v.method === 'mercadopago' && v.accessToken.trim()) body.accessToken = v.accessToken.trim();
    if (v.method === 'infinitepay') Object.assign(body, { handle: v.handle.trim(), ...(v.apiKey.trim() ? { apiKey: v.apiKey.trim() } : {}) });
    setBusy(true);
    if (await run(() => rp('/receiving', { method: 'PUT', body }), 'Recebimento salvo.')) reload();
    setBusy(false);
  };
  return (
    <Card icon="wallet" title="Como eu recebo">
      <form className="buy-form" onSubmit={save} style={{ maxWidth: 560 }}>
        {!initial.ready && <Callout tone="danger" icon="circle-alert">Ainda não configurado: sua rede não consegue pagar pelo painel.</Callout>}
        <Field label="Forma de recebimento">
          <select {...bind('method')}>
            <option value="pix_key">Minha chave Pix (eu confirmo)</option>
            <option value="mercadopago">Mercado Pago (confirma sozinho)</option>
            <option value="infinitepay">InfinitePay (Pix ou cartão)</option>
          </select>
        </Field>
        {v.method === 'pix_key' && <>
          <Field label="Tipo de chave"><select {...bind('pixKeyType')}>{KEY.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Field>
          <Field label="Chave Pix" icon="key-round"><input required minLength={5} maxLength={120} {...bind('pixKey')} /></Field>
          <Field label="Nome do recebedor" icon="user"><input required minLength={2} maxLength={60} {...bind('pixName')} /></Field>
          <Field label="Cidade"><input required minLength={2} maxLength={40} {...bind('pixCity')} /></Field>
        </>}
        {v.method === 'mercadopago' && (
          <Field label="Access Token de produção" icon="lock" hint={initial.mercadoPagoConfigured ? 'Já salvo. Preencha só para trocar.' : 'Mercado Pago › Seu negócio › Configurações › Credenciais.'}>
            <input type="password" autoComplete="off" required={!initial.mercadoPagoConfigured} maxLength={600} {...bind('accessToken')} />
          </Field>
        )}
        {v.method === 'infinitepay' && <>
          <Field label="InfiniteTag (handle)" hint="Seu usuário na InfinitePay, sem o $. Ative o Checkout Integrado na conta."><input required maxLength={41} {...bind('handle')} /></Field>
          <Field label="API Key (opcional)" icon="lock" hint={initial.infinitePayKeyConfigured ? 'Já salva. Preencha só para trocar.' : 'Só se a sua conta fornecer uma.'}>
            <input type="password" autoComplete="off" maxLength={600} {...bind('apiKey')} />
          </Field>
        </>}
        <Field label="Contato para a sua rede (opcional)" icon="message-circle" hint="Aparece na ajuda do painel de quem está abaixo de você."><input maxLength={200} {...bind('contact')} /></Field>
        <button className="btn primary" disabled={busy}>{busy ? 'Salvando…' : 'Salvar recebimento'}</button>
      </form>
    </Card>
  );
}
