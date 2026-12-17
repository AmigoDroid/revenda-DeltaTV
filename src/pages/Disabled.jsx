import { Icon } from '../icons.jsx';
import { Callout, Card, Page } from '../ui.jsx';

export default function Disabled({ me }) {
  return (
    <Page title="Painel desativado">
      <Callout tone="danger" icon="circle-alert">O plano venceu e o painel foi desativado. Seus clientes estão sem acesso e <b>voltam na hora</b> quando o painel for renovado.</Callout>
      <Card icon="refresh-cw" title="Como voltar">
        <div className="card-body">
          {me.canRenewSelf
            ? <a className="btn primary" href="#/creditos"><Icon name="refresh-cw" className="icon--sm" />Renovar meu painel</a>
            : <p>Peça a renovação a {me.parent?.name ? <b>{me.parent.name}</b> : 'quem criou a sua revenda'}{me.parent?.phone ? ` (${me.parent.phone})` : ''}.</p>}
          <p className="muted">Ficou na mão por causa de quem está acima de você? <a href="#/suporte"><b>Abra um chamado</b></a>{me.supportContact ? ` ou fale com ${me.supportContact}` : ''}.</p>
        </div>
      </Card>
    </Page>
  );
}
