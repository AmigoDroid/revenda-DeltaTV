import { Icon } from '../icons.jsx';
import { date, money, STATE, levelName } from '../format.js';
import { api, rp } from '../api.js';
import { Card, Page, useLoad, useUi } from '../ui.jsx';

export default function Account({ me }) {
  const { form, toast } = useUi();
  const changePassword = async () => {
    if (await form({
      title: 'Trocar senha', text: 'Depois de salvar, entre de novo com a senha nova.',
      fields: [
        { name: 'currentPassword', label: 'Senha atual', type: 'password', required: true, autoComplete: 'current-password' },
        { name: 'newPassword', label: 'Nova senha (mínimo 8)', type: 'password', required: true, minLength: 8, maxLength: 128, autoComplete: 'new-password' },
      ],
      onSubmit: (v) => api('/auth/change-password', { method: 'POST', body: v }),
    })) toast('Senha alterada.');
  };
  const contacts = useLoad(() => (me.canCreateResellers ? rp('/support/contacts') : Promise.resolve(null)));
  const editContacts = async () => {
    const c = contacts.data || {};
    if (await form({
      title: 'Contatos de suporte', submit: 'Salvar',
      text: 'As revendas abaixo de você veem os botões "Chamar no WhatsApp" e "Chamar no Telegram" no Suporte. O número e o usuário não aparecem para elas: o botão só abre a conversa. Deixe vazio para desligar o canal.',
      fields: [
        { name: 'whatsapp', label: 'WhatsApp (com DDD)', type: 'tel', value: c.whatsapp ? `+${c.whatsapp}` : '', maxLength: 40 },
        { name: 'telegram', label: 'Usuário do Telegram (ex.: @minhaloja)', value: c.telegram ? `@${c.telegram}` : '', maxLength: 80 },
      ],
      onSubmit: (v) => rp('/support/contacts', { method: 'PUT', body: { whatsapp: v.whatsapp.trim(), telegram: v.telegram.trim() } }),
    })) { contacts.reload(); toast('Contatos salvos.'); }
  };
  const kv = [['Nome', me.name], ['E-mail', me.email], ['Tipo', levelName(me.level)],
    ['Situação', STATE[me.state]?.[0]], ['Vigência até', me.houseAccount ? 'Sem vencimento' : date(me.endsAt)], ['Mensalidade do painel', me.houseAccount ? 'Isenta (conta própria)' : `${money(me.monthlyFeeCents)} por mês`]];
  return (
    <Page title="Configurações">
      <Card icon="user" title="Minha conta" extra={<button type="button" className="btn small" onClick={changePassword}><Icon name="lock" className="icon--sm" />Trocar senha</button>}>
        <dl className="kv">{kv.map(([k, v]) => <div key={k} style={{ display: 'contents' }}><dt>{k}</dt><dd>{v ?? '—'}</dd></div>)}</dl>
      </Card>
      {me.canCreateResellers && (
        <Card icon="message-circle" title="Contatos de suporte da minha rede" extra={<button type="button" className="btn small" onClick={editContacts}>Editar</button>}>
          <div className="card-body">
            <p className="muted">Como as revendas abaixo de você falam com você. O chat do painel está sempre disponível; WhatsApp e Telegram aparecem só se você configurar aqui.</p>
            <dl className="kv">
              <div style={{ display: 'contents' }}><dt>WhatsApp</dt><dd>{contacts.data?.whatsapp ? 'Configurado' : 'Não configurado'}</dd></div>
              <div style={{ display: 'contents' }}><dt>Telegram</dt><dd>{contacts.data?.telegram ? 'Configurado' : 'Não configurado'}</dd></div>
            </dl>
          </div>
        </Card>
      )}
      <Card icon="info" title="Como funciona">
        <div className="card-body">
          <ul className="note-list">
            <li><b>Revenda em teste:</b> poucos clientes e não cria outras revendas.</li>
            <li><b>Revenda ativa:</b> clientes e aparelhos sem limite, sem gastar crédito.</li>
            <li><b>Crédito:</b> serve só para criar ou renovar revendas. 1 crédito = 1 revenda por 1 mês.</li>
            <li><b>Plano vencido:</b> {me.graceDays > 0 ? `o painel ainda funciona por ${me.graceDays} dia(s). Depois` : 'quando o prazo acaba'} o painel é desativado e os clientes perdem o acesso. Renovou, todos voltam na hora.</li>
          </ul>
        </div>
      </Card>
      <Card icon="message-circle" title="Suporte">
        <div className="card-body">
          <p>{me.supportContact || 'Fale com quem criou a sua revenda.'}</p>
          {me.parent && <p className="muted">Sua revenda foi criada por {me.parent.name}{me.parent.phone ? ` (${me.parent.phone})` : ''}.</p>}
        </div>
      </Card>
    </Page>
  );
}
