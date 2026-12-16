import { Page } from '../ui.jsx';

export default function Disabled({ me }) {
  return (
    <Page title="Painel desativado">
      <div className="card">
        <p>O plano venceu e o painel foi desativado. Seus clientes estão sem acesso e <b>voltam na hora</b> quando o painel for renovado.</p>
        {me.canRenewSelf
          ? <p><a className="btn primary" href="#/creditos">Renovar meu painel</a></p>
          : <p>Peça a renovação a {me.parent?.name ? <b>{me.parent.name}</b> : 'quem criou a sua revenda'}{me.parent?.phone ? ` (${me.parent.phone})` : ''}.</p>}
        {me.supportContact && <p className="muted">Suporte: {me.supportContact}</p>}
      </div>
    </Page>
  );
}
