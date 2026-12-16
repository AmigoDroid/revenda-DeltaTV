import { Icon } from '../icons.jsx';
import { api, notifyChanged } from '../lib/api.js';
import { Badge, CopyButton, LoadError, PageHead, useLoad, useUi } from '../ui.jsx';

const B = '/partner/network/master-pix';
const secret = (name, label, extra = {}) => ({ name, label, type: 'password', required: true, ...extra });
const confirmPassword = { name: 'currentPassword', label: 'Sua senha (para confirmar a alteração)', type: 'password', required: true, minLength: 8, maxLength: 128 };

/**
 * Meios de pagamento da PRÓPRIA rede da revenda (Master): é onde as revendas da rede pagam os créditos.
 * Mercado Pago (token + segredo do webhook) e InfinitePay (InfiniteTag). Cada revenda recebe na sua conta.
 */
export default function Pagamentos() {
  const d = useLoad(() => api(`${B}/gateways`));
  const list = d.data?.data || [];
  const { dialog, act, toast } = useUi();
  const done = () => { notifyChanged(); d.reload(); };
  const by = (p) => list.find((g) => g.provider === p);

  const blocked = (g) => g.pendingPayments > 0 && 'Há cobranças pendentes neste meio. Conclua ou aguarde expirar antes de trocar os dados.';

  const saveMp = async (g) => {
    if (blocked(g)) { toast(blocked(g), 'error'); return; }
    const r = await dialog({ title: g.configured ? 'Alterar Mercado Pago' : 'Configurar Mercado Pago', confirmLabel: 'Salvar',
      body: <p className="modal-text">Use o <b>Access Token de produção</b> da sua aplicação e a <b>assinatura secreta</b> do webhook, ambos em <i>Suas integrações</i> no Mercado Pago. Os valores ficam criptografados e nunca aparecem aqui de novo.</p>,
      fields: [secret('accessToken', 'Access Token (produção)', { minLength: 30, maxLength: 4096, placeholder: 'APP_USR-…' }), secret('webhookSecret', 'Assinatura secreta do webhook', { minLength: 16, maxLength: 512 }), confirmPassword, { name: 'active', label: 'Começar a vender com este meio', type: 'checkbox', value: g.configured ? g.enabled : true }] });
    if (r && await act(() => api(`${B}/settings`, { method: 'PUT', body: { accessToken: r.accessToken.trim(), webhookSecret: r.webhookSecret.trim(), currentPassword: r.currentPassword, active: r.active === 'on' } }), 'Mercado Pago salvo.')) done();
  };
  const saveIp = async (g) => {
    if (blocked(g)) { toast(blocked(g), 'error'); return; }
    const r = await dialog({ title: g.configured ? 'Alterar InfinitePay' : 'Configurar InfinitePay', confirmLabel: 'Salvar',
      body: <p className="modal-text">Informe a sua <b>InfiniteTag</b> (o nome de usuário da conta InfinitePay, sem o $). A chave de API é opcional.</p>,
      fields: [{ name: 'handle', label: 'InfiniteTag', value: g.accountRef || '', required: true, minLength: 2, maxLength: 41, placeholder: 'minha-tag', hint: 'Sem o símbolo $.' },
        { name: 'apiKey', label: g.hasApiKey ? 'Chave de API (deixe vazio para manter a atual)' : 'Chave de API (opcional)', type: 'password', placeholder: 'inchk_…', maxLength: 256 },
        confirmPassword, { name: 'active', label: 'Começar a vender com este meio', type: 'checkbox', value: g.configured ? g.enabled : true }] });
    if (!r) return;
    const body = { handle: r.handle.trim().replace(/^\$/, ''), currentPassword: r.currentPassword, active: r.active === 'on', ...(r.apiKey?.trim() ? { apiKey: r.apiKey.trim() } : {}) };
    if (await act(() => api(`${B}/gateways/infinitepay`, { method: 'PUT', body }), 'InfinitePay salva.')) done();
  };
  const toggle = async (g) => {
    if (await act(() => api(`${B}/gateways/${g.provider}`, { method: 'PATCH', body: { active: !g.enabled } }), g.enabled ? 'Vendas pausadas neste meio.' : 'Vendas ativadas neste meio.')) done();
  };

  const mp = by('mercadopago'), ip = by('infinitepay');
  const card = (g, { icon, title, info, onSave, webhook }) => !g ? null : (
    <article className="card pay-card" key={g.provider}>
      <header className="pay-head"><span className="pay-icon"><Icon name={icon} /></span><div><h2>{title}</h2><small className="muted">{info}</small></div>
        {g.configured ? <Badge status={g.enabled ? 'active' : 'blocked'} label={g.enabled ? 'Ativo' : 'Desativado'} /> : <span className="badge">Não configurado</span>}</header>
      {g.configured && <dl className="kv">
        <dt>{g.provider === 'infinitepay' ? 'InfiniteTag' : 'Conta (ID)'}</dt><dd className="mono-ok">{g.provider === 'infinitepay' ? `$${g.accountRef}` : g.accountRef}</dd>
        {g.provider === 'infinitepay' && <><dt>Chave de API</dt><dd>{g.hasApiKey ? 'Cadastrada' : 'Não informada'}</dd></>}
        <dt>Cobranças pendentes</dt><dd>{g.pendingPayments || 0}</dd>
      </dl>}
      {g.webhookUrl && <div className="pay-webhook"><b>URL do webhook</b><p className="mono link-box wrap">{g.webhookUrl}</p>
        <div className="row-actions"><CopyButton text={g.webhookUrl} label="Copiar URL" done="URL copiada." className="ghost" /></div><p className="muted pay-note">{webhook}</p></div>}
      <div className="pay-actions"><button type="button" className="btn primary" onClick={() => onSave(g)}>{g.configured ? 'Alterar dados' : 'Configurar'}</button>
        {g.configured && <button type="button" className="btn" onClick={() => toggle(g)}>{g.enabled ? 'Pausar vendas' : 'Ativar vendas'}</button>}</div>
    </article>
  );

  return (
    <section className="page">
      <PageHead title="Pagamentos da rede" />
      <p className="muted">Defina como a <b>sua rede</b> paga os créditos. O dinheiro cai direto na sua conta, no Mercado Pago ou na InfinitePay (pela sua tag). Você pode deixar os dois ativos.</p>
      <LoadError error={d.error} onRetry={d.reload} />
      <div className="pay-grid">
        {card(mp, { icon: 'wallet', title: 'Mercado Pago', info: 'Pix com confirmação automática', onSave: saveMp,
          webhook: 'No Mercado Pago, em Suas integrações > Webhooks, cadastre esta URL (modo produção, evento "Pagamentos") e copie a assinatura secreta para cá. Sem isso o pagamento não é confirmado sozinho.' })}
        {card(ip, { icon: 'link', title: 'InfinitePay', info: 'Link de pagamento pela InfiniteTag', onSave: saveIp,
          webhook: 'Não precisa cadastrar nada na InfinitePay: o aviso de pagamento vai junto de cada cobrança. O sistema só confirma depois de consultar a InfinitePay.' })}
      </div>
    </section>
  );
}
