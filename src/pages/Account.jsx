import { api } from '../api.js';
import { Icon } from '../icons.jsx';
import { date, money, STATE } from '../format.js';
import { Card, Page, useUi } from '../ui.jsx';

export default function Account({ me }) {
  const { form, toast } = useUi();
  const changePassword = async () => {
    if (await form({
      title: 'Trocar senha', text: 'Depois de salvar, entre de novo com a senha nova.',
      fields: [
        { name: 'currentPassword', label: 'Senha atual', type: 'password', required: true, autoComplete: 'current-password' },
        { name: 'newPassword', label: 'Nova senha (mínimo 12)', type: 'password', required: true, minLength: 12, maxLength: 128, autoComplete: 'new-password' },
      ],
      onSubmit: (v) => api('/auth/change-password', { method: 'POST', body: v }),
    })) toast('Senha alterada.');
  };
  const kv = [['Nome', me.name], ['E-mail', me.email], ['Tipo', me.role === 'master' ? 'Revenda Master' : 'Revenda'],
    ['Situação', STATE[me.state]?.[0]], ['Vigência até', date(me.endsAt)], [me.isTop ? 'Mensalidade' : 'Valor do painel', `${money(me.isTop ? me.monthlyFeeCents : me.priceCents)} por mês`]];
  return (
    <Page title="Configurações">
      <Card icon="user" title="Minha conta" extra={<button type="button" className="btn small" onClick={changePassword}><Icon name="lock" className="icon--sm" />Trocar senha</button>}>
        <dl className="kv">{kv.map(([k, v]) => <div key={k} style={{ display: 'contents' }}><dt>{k}</dt><dd>{v ?? '—'}</dd></div>)}</dl>
      </Card>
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
