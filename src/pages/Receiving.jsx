import { useState } from 'react';
import { rp } from '../api.js';
import { dateTime, money } from '../format.js';
import { Icon } from '../icons.jsx';
import { Badge, Callout, Field, LoadError, Page, Pager, RowActions, Secret, Table, useLoad, useUi } from '../ui.jsx';

const KEY = [['cpf_cnpj', 'CPF ou CNPJ'], ['email', 'E-mail'], ['phone', 'Celular'], ['random', 'Chave aleatória']];
const METHOD = { pix_key: 'Chave Pix', mercadopago: 'Mercado Pago', infinitepay: 'InfinitePay' };
const STATUS = { pending: 'Aguardando', claimed: 'Disse que pagou', waiting: 'Pago, falta crédito', paid: 'Liberado', rejected: 'Recusado', cancelled: 'Cancelado', expired: 'Expirado' };
const amountText = (o) => (o.kind === 'renewal' ? `${o.credits} mês(es) de painel` : `${o.credits} crédito(s)`);
const TOKEN_HINT = 'Mercado Pago → Seu negócio → Configurações → Credenciais de produção. Começa com APP_USR-. Fica guardado criptografado.';

/** O único lugar do painel que diz onde o dinheiro cai: clientes (toda revenda) e rede (Master). */
export default function Receiving({ me, reload }) {
  const load = useLoad(() => rp('/receiving/account'), []);
  const d = load.data;
  const [shared, setShared] = useState(null); // escolha ainda não salva; null = como está gravado
  const house = Boolean(d?.network?.house); // "Minha conta" do dono da rede: quem está abaixo paga direto à rede
  const joined = shared ?? Boolean(d?.network && (d.network.same || !d.network.ready));
  const done = () => { setShared(null); load.reload(); };

  return (
    <Page title="Recebimentos" sub="Um lugar só para o painel todo: escolha a conta e o dinheiro cai direto nela.">
      <LoadError load={load} />
      {d && <Account key={`${d.provider}${d.ipHandle}${d.hasMpToken}`} d={d} shared={joined} setShared={setShared} onDone={done} />}
      {house && <HouseNetwork n={d.network} />}
      {d?.network && !house && !joined && <Network key={`n${d.network.method}${d.network.ready}`} n={d.network} onDone={done} />}
      {d?.network && !house && joined && d.network.same && <Contact n={d.network} onDone={load.reload} />}
      {me.canBuyCredits && !house && <Sales me={me} reload={reload} />}
    </Page>
  );
}

/* ------------------------------------------------------------------ peças */

const Options = ({ name, value, onChange, items, label }) => (
  <div className="wa-prov rec-prov" role="radiogroup" aria-label={label}>
    {items.map(([v, title, sub]) => (
      <label key={v} className={`wa-prov-opt ${value === v ? 'on' : ''}`}>
        <input type="radio" name={name} value={v} checked={value === v} onChange={() => onChange(v)} />
        <b>{title}</b><small className="muted">{sub}</small>
      </label>
    ))}
  </div>
);

const Status = ({ ok, title, text, children }) => (
  <div className={`wa-mp ${ok ? 'ok' : ''}`}><Icon name={ok ? 'circle-check' : 'circle-alert'} />
    <div><b>{title}</b><small className="muted">{text}</small></div>{children}</div>
);

/** Campos da InfinitePay, iguais para os clientes e para a rede. */
const InfiniteFields = ({ handle, apiKey, hasKey, onHandle, onKey }) => (<>
  <Field label="Sua InfiniteTag" hint="O seu nome de usuário no app InfinitePay (sem o $).">
    <input required autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={41} placeholder="minhaloja" value={handle} onChange={onHandle} />
  </Field>
  <Secret label={hasKey ? 'Trocar API Key (opcional)' : 'API Key do Checkout (opcional)'} hint="Com ela, cada link aceita um pagamento só e vence em 24 h. Começa com inchk_." placeholder="inchk_…" maxLength={200} value={apiKey} onChange={onKey} />
  <Callout icon="info">No app da InfinitePay, em <b>Checkout → Configurações</b>, ligue <b>“Habilitar checkout integrado”</b>. Sem isso a InfinitePay recusa o link.</Callout>
</>);

/* ------------------------------------------------------------------ conta principal */

function Account({ d, shared, setShared, onDone }) {
  const { toast, form, run } = useUi();
  const n = d.network;
  const [f, setF] = useState({ provider: d.provider, token: '', handle: d.ipHandle || '', apiKey: '' });
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const mp = f.provider === 'mercadopago';
  const current = d.ready && d.provider === f.provider;
  const name = d.provider === 'infinitepay' ? `InfinitePay ($${d.ipHandle})` : 'Mercado Pago';
  const house = Boolean(n?.house);
  const other = n?.ready && !n.same; // a rede já paga em outra conta
  const usable = house ? !n.same && n.copyable : !d.ready && other && ['mercadopago', 'infinitepay'].includes(n.method);

  const save = async (e) => {
    e.preventDefault(); setBusy(true);
    const body = { provider: f.provider, ...(n && !house ? { shared } : {}) };
    if (mp && f.token.trim()) body.mpToken = f.token.trim();
    if (!mp) Object.assign(body, { ipHandle: f.handle.trim(), ...(f.apiKey.trim() ? { ipKey: f.apiKey.trim() } : {}) });
    try {
      const out = await rp('/receiving/account', { method: 'PUT', body });
      toast(out.account ? `Mercado Pago conectado (${out.account}).` : 'Recebimento salvo.');
      setF((x) => ({ ...x, token: '', apiKey: '' })); onDone();
    } catch (ex) { toast(ex.message, 'bad'); } finally { setBusy(false); }
  };
  const copy = async () => {
    setBusy(true);
    if (await run(() => rp('/receiving/account', { method: 'PUT', body: { fromNetwork: true } }), house ? `Pronto: os seus clientes pagam na conta de ${n.name}.` : 'Pronto: clientes e rede na mesma conta.')) onDone();
    setBusy(false);
  };
  const disconnect = async () => {
    if (await form({ title: `Desconectar ${name}?`, submit: 'Desconectar', danger: true,
      text: `Seus clientes${n?.same && !house ? ' e a sua rede' : ''} deixam de pagar por aqui até você conectar outra conta. Pix de cliente que já foi gerado e ainda não foi pago não é mais confirmado sozinho.`,
      onSubmit: () => rp('/receiving/account', { method: 'DELETE' }) })) { toast('Conta desconectada.'); onDone(); }
  };

  const uses = [['refresh-cw', 'Renovação pelo WhatsApp', 'O bot manda o Pix ou o link para o cliente.'], ['tv', 'Cobrar na TV e renovação pelo app', 'O QR aparece na tela do cliente.'],
    ...(house ? [['briefcase', 'Painel e créditos de quem está abaixo', `Já caem direto no recebimento de ${n.name}.`, !n.same]] : n ? [['briefcase', 'Painel e créditos da minha rede', shared ? 'Suas revendas pagam nesta mesma conta.' : 'Paga em outra conta, configurada abaixo.', !shared]] : [])];

  return (
    <form className="card wa-renew" onSubmit={save}>
      <div className="card-head"><h2 className="card-title"><Icon name="wallet" />Onde o pagamento cai</h2>
        {d.ready ? <Badge tone="ok">Conectado</Badge> : <Badge tone="warn">Falta conectar</Badge>}</div>
      <div className="wa-renew-body">
        <div className="wa-renew-grid">
          <div className="wa-col">
            <span className="wa-renew-label">Escolha a conta</span>
            <Options name="provider" label="Onde o pagamento cai" value={f.provider} onChange={(provider) => setF((x) => ({ ...x, provider }))}
              items={[['mercadopago', 'Mercado Pago', 'Pix copia e cola'], ['infinitepay', 'InfinitePay', 'Link com Pix ou cartão']]} />
            {current
              ? <Status ok title={mp ? 'Conectado' : `Recebendo em $${d.ipHandle}`} text="Os pagamentos caem na sua conta e a renovação sai sozinha.">
                  <button type="button" className="btn small ghost" disabled={busy} onClick={disconnect}>Desconectar</button></Status>
              : <Status title={d.ready ? `Hoje você recebe em ${name}` : 'Não conectado'} text={d.ready ? 'Preencha e salve para trocar.' : 'Sem conta conectada, o cliente não consegue pagar sozinho.'}>
                  {usable && <button type="button" className="btn small primary" disabled={busy} onClick={copy}>{house ? `Usar a conta de ${n.name}` : 'Usar a da minha rede'}</button>}</Status>}
            {mp
              ? <Secret label={d.hasMpToken ? 'Trocar Access Token' : 'Access Token de produção'} hint={d.hasMpToken ? 'Já está salvo. Preencha só para trocar de conta.' : TOKEN_HINT} placeholder="APP_USR-…" maxLength={200} required={!d.hasMpToken} value={f.token} onChange={set('token')} />
              : <InfiniteFields handle={f.handle} apiKey={f.apiKey} hasKey={d.hasIpKey} onHandle={set('handle')} onKey={set('apiKey')} />}
          </div>
          <div className="wa-col">
            <span className="wa-renew-label">O que cai nesta conta</span>
            <ul className="wa-list rec-uses">
              {uses.map(([icon, title, text, off]) => (
                <li key={title} className={off ? 'off' : ''}><Icon name={icon} /><div><b>{title}</b><small className="muted">{text}</small></div>
                  <Icon name={off ? 'x' : 'check'} className="icon--sm" /></li>
              ))}
            </ul>
            {n && !house && (
              <label className="wa-switch rec-share"><input type="checkbox" checked={shared} onChange={(e) => setShared(e.target.checked)} />
                <span>Minha rede também paga nesta conta<small className="muted">Desmarque para receber da rede em outra conta ou na sua chave Pix.</small></span></label>
            )}
            {n && !house && shared && other && <Callout icon="info">Hoje sua rede paga por <b>{METHOD[n.method]}</b>. Ao salvar, ela passa a pagar nesta conta.</Callout>}
            <div className="wa-renew-stats rec-stats">
              <div><b>{money(d.month.cents)}</b><small className="muted">recebido dos clientes no mês</small></div>
              <div><b>{d.month.paid}</b><small className="muted">renovações pagas no mês</small></div>
            </div>
            <p className="muted rec-tip">Os preços de cada período ficam em <a href="#/whatsapp">WhatsApp</a>.</p>
          </div>
        </div>
      </div>
      <div className="drawer-foot rec-foot"><button className="btn primary" disabled={busy}>{busy ? 'Salvando…' : 'Salvar recebimento'}</button></div>
    </form>
  );
}

/* ------------------------------------------------------------------ rede da Master em outra conta */

function Network({ n, onDone }) {
  const { run } = useUi();
  const [f, setF] = useState({ method: n.method || 'pix_key', pixKeyType: n.pixKeyType, pixKey: n.pixKey, pixName: n.pixName, pixCity: n.pixCity,
    accessToken: '', handle: n.infinitePayHandle, apiKey: '', contact: n.contact });
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const current = n.ready && n.method === f.method;
  const save = async (e) => {
    e.preventDefault(); setBusy(true);
    const body = { method: f.method, contact: f.contact.trim() };
    if (f.method === 'pix_key') Object.assign(body, { pixKeyType: f.pixKeyType, pixKey: f.pixKey.trim(), pixName: f.pixName.trim(), pixCity: f.pixCity.trim() });
    if (f.method === 'mercadopago' && f.accessToken.trim()) body.accessToken = f.accessToken.trim();
    if (f.method === 'infinitepay') Object.assign(body, { handle: f.handle.trim(), ...(f.apiKey.trim() ? { apiKey: f.apiKey.trim() } : {}) });
    if (await run(() => rp('/receiving', { method: 'PUT', body }), 'Recebimento da rede salvo.')) { setF((x) => ({ ...x, accessToken: '', apiKey: '' })); onDone(); }
    setBusy(false);
  };
  return (
    <form className="card wa-renew" onSubmit={save}>
      <div className="card-head"><h2 className="card-title"><Icon name="briefcase" />Onde a minha rede paga</h2>
        {n.ready ? <Badge tone="ok">{METHOD[n.method]}</Badge> : <Badge tone="warn">Falta configurar</Badge>}</div>
      <div className="wa-renew-body">
        <Options name="method" label="Onde a minha rede paga" value={f.method} onChange={(method) => setF((x) => ({ ...x, method }))}
          items={[['pix_key', 'Minha chave Pix', 'Você confirma cada pagamento'], ['mercadopago', 'Mercado Pago', 'Confirma sozinho'], ['infinitepay', 'InfinitePay', 'Pix ou cartão, confirma sozinho']]} />
        <div className="wa-renew-grid">
          <div className="wa-col">
            {current
              ? <Status ok title={f.method === 'infinitepay' ? `Recebendo em $${n.infinitePayHandle}` : f.method === 'pix_key' ? 'Chave Pix em uso' : 'Conectado'} text="É aqui que a sua rede paga hoje." />
              : <Status title={n.ready ? `Hoje sua rede paga por ${METHOD[n.method]}` : 'Ainda não configurado'} text={n.ready ? 'Preencha e salve para trocar.' : 'Sua rede não consegue pagar pelo painel.'} />}
            {f.method === 'pix_key' && <>
              <Field label="Tipo de chave"><select value={f.pixKeyType} onChange={set('pixKeyType')}>{KEY.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Field>
              <Field label="Chave Pix"><input required minLength={5} maxLength={120} value={f.pixKey} onChange={set('pixKey')} /></Field>
            </>}
            {f.method === 'mercadopago' && <Secret label={n.mercadoPagoConfigured ? 'Trocar Access Token' : 'Access Token de produção'} hint={n.mercadoPagoConfigured ? 'Já está salvo. Preencha só para trocar de conta.' : TOKEN_HINT}
              placeholder="APP_USR-…" maxLength={600} required={!n.mercadoPagoConfigured} value={f.accessToken} onChange={set('accessToken')} />}
            {f.method === 'infinitepay' && <InfiniteFields handle={f.handle} apiKey={f.apiKey} hasKey={n.infinitePayKeyConfigured} onHandle={set('handle')} onKey={set('apiKey')} />}
          </div>
          <div className="wa-col">
            {f.method === 'pix_key' && <>
              <Field label="Nome do recebedor"><input required minLength={2} maxLength={60} value={f.pixName} onChange={set('pixName')} /></Field>
              <Field label="Cidade"><input required minLength={2} maxLength={40} value={f.pixCity} onChange={set('pixCity')} /></Field>
            </>}
            <Field label="Contato para a sua rede (opcional)" hint="Aparece na ajuda do painel de quem está abaixo de você."><input maxLength={200} value={f.contact} onChange={set('contact')} /></Field>
          </div>
        </div>
      </div>
      <div className="drawer-foot rec-foot"><button className="btn primary" disabled={busy}>{busy ? 'Salvando…' : 'Salvar conta da rede'}</button></div>
    </form>
  );
}

/** Conta própria do dono da rede: nada a configurar para a rede, só mostra para onde ela paga. */
const HouseNetwork = ({ n }) => (
  <section className="card wa-renew">
    <div className="card-head"><h2 className="card-title"><Icon name="briefcase" />Onde a minha rede paga</h2>{n.ready ? <Badge tone="ok">Conectado</Badge> : <Badge tone="warn">Falta configurar</Badge>}</div>
    <div className="wa-renew-body">
      <Status ok={n.ready} title={n.ready ? `No recebimento de ${n.name}` : `${n.name} ainda não configurou o recebimento`}
        text={n.ready ? 'Quem está abaixo desta conta paga painel e créditos direto lá. Não precisa configurar nada aqui.' : 'Configure no painel do admin, em Revenda Pro > Convite e recebimento.'} />
    </div>
  </section>
);

/** Rede na mesma conta: só falta o contato que aparece para ela. */
function Contact({ n, onDone }) {
  const { run } = useUi();
  const [contact, setContact] = useState(n.contact);
  const [busy, setBusy] = useState(false);
  const save = async (e) => {
    e.preventDefault(); setBusy(true);
    const body = { method: n.method, contact: contact.trim(), ...(n.method === 'infinitepay' ? { handle: n.infinitePayHandle } : {}) };
    if (await run(() => rp('/receiving', { method: 'PUT', body }), 'Contato salvo.')) onDone();
    setBusy(false);
  };
  return (
    <form className="card wa-renew rec-contact" onSubmit={save}>
      <Field label="Contato para a sua rede (opcional)" hint="Aparece na ajuda do painel de quem está abaixo de você."><input maxLength={200} value={contact} onChange={(e) => setContact(e.target.value)} /></Field>
      <button className="btn" disabled={busy || contact.trim() === n.contact}>{busy ? 'Salvando…' : 'Salvar contato'}</button>
    </form>
  );
}

/* ------------------------------------------------------------------ o que a rede pagou */

function Sales({ me, reload }) {
  const [page, setPage] = useState(1);
  const sales = useLoad(() => rp('/sales', { query: { page, pageSize: 20 } }), [page]);
  const { form } = useUi();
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

  return (<>
    <h2 className="card-title">Pagamentos da minha rede{sales.data?.meta?.waiting > 0 && ` (${sales.data.meta.waiting} para resolver)`}</h2>
    <p className="muted rec-note">O que a sua rede paga sai do seu saldo de créditos ({me.credits}); por isso mantenha créditos comprados.</p>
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
  </>);
}
