import { api } from '../api.js';
import { money } from '../format.js';
import { Page, useUi } from '../ui.jsx';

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
  return (
    <Page title="Conta e ajuda">
      <div className="card">
        <h2>Minha conta</h2>
        <dl>
          <dt>Nome</dt><dd>{me.name}</dd>
          <dt>E-mail</dt><dd>{me.email}</dd>
          <dt>Tipo</dt><dd>{me.role === 'master' ? 'Revenda Master' : 'Revenda'}</dd>
          <dt>Valor do painel</dt><dd>{money(me.priceCents)} por mês</dd>
        </dl>
        <button type="button" className="btn" onClick={changePassword}>Trocar senha</button>
      </div>
      <div className="card">
        <h2>Como funciona</h2>
        <ul>
          <li><b>Revenda em teste:</b> poucos clientes e não cria outras revendas.</li>
          <li><b>Revenda ativa:</b> clientes e aparelhos sem limite, sem gastar crédito.</li>
          <li><b>Crédito:</b> serve só para criar ou renovar revendas. 1 crédito = 1 revenda por 1 mês.</li>
          <li><b>Plano vencido:</b> {me.graceDays > 0 ? `o painel ainda funciona por ${me.graceDays} dia(s). Depois` : 'quando o prazo acaba'} o painel é desativado e os clientes perdem o acesso. Renovou, todos voltam na hora.</li>
        </ul>
      </div>
      <div className="card">
        <h2>Suporte</h2>
        <p>{me.supportContact || 'Fale com quem criou a sua revenda.'}</p>
        {me.parent && <p className="muted">Sua revenda foi criada por {me.parent.name}{me.parent.phone ? ` (${me.parent.phone})` : ''}.</p>}
      </div>
    </Page>
  );
}
