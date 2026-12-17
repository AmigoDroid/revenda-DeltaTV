import { rp } from '../api.js';
import { dateTime, whatsapp } from '../format.js';
import { Icon } from '../icons.jsx';
import { Badge, Callout, Card, Empty, LoadError, Page, useLoad, useUi } from '../ui.jsx';

const STATUS = { open: ['Aberto', 'warn'], in_progress: ['Em atendimento', 'info'], resolved: ['Resolvido', 'ok'] };

export default function Support({ me }) {
  const { form, run } = useUi();
  const load = useLoad(() => rp('/tickets'));
  const rows = load.data?.data || [];

  const create = async () => {
    if (await form({
      title: 'Abrir chamado', submit: 'Abrir chamado',
      text: 'O chamado vai direto para a administração. Quem está acima de você na rede não vê.',
      fields: [
        { name: 'subject', label: 'Assunto', required: true, minLength: 3, maxLength: 120 },
        { name: 'description', label: 'O que aconteceu?', type: 'textarea', required: true, minLength: 10, maxLength: 4000, rows: 5 },
      ],
      onSubmit: (v) => rp('/tickets', { method: 'POST', body: { subject: v.subject.trim(), description: v.description.trim() } }),
    })) load.reload();
  };
  const chat = async (ticket) => {
    const win = window.open('', '_blank'); // abre já no clique, senão o navegador bloqueia a aba
    if (win) win.opener = null;
    const result = await run(() => rp(`/tickets/${ticket.id}/chat`, { method: 'POST', body: {} }));
    if (!result?.url) win?.close();
    else if (win) win.location.replace(result.url);
    else window.location.assign(result.url);
  };

  const contact = me.supportContact;
  return (
    <Page title="Suporte" sub="Teve problema com a sua rede? Abra um chamado e acompanhe por aqui."
      actions={<button type="button" className="btn primary" onClick={create}><Icon name="plus" />Abrir chamado</button>}>
      <LoadError load={load} />
      {load.data?.chatAvailable === false && <Callout>A conversa por aqui ainda não está ativada. Seu chamado fica registrado e a resposta aparece nesta tela.</Callout>}
      {contact && <Callout>Contato do suporte: {whatsapp(contact) ? <a href={whatsapp(contact)} target="_blank" rel="noopener noreferrer"><b>{contact}</b></a> : <b>{contact}</b>}</Callout>}
      {load.data && !rows.length && <Empty icon="message-circle" title="Nenhum chamado" text="Se alguém acima de você sumiu ou deixou de renovar, abra um chamado." />}
      {rows.map((t) => (
        <Card key={t.id} icon="ticket" title={`#${t.number} · ${t.subject}`} extra={<Badge tone={STATUS[t.status]?.[1]}>{STATUS[t.status]?.[0]}</Badge>}>
          <div className="card-body">
            <p className="muted" style={{ whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{t.description}</p>
            {t.resolution && <p style={{ whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}><b>Resposta do suporte:</b> {t.resolution}</p>}
            <small className="muted">Aberto em {dateTime(t.createdAt)}</small>
            {load.data.chatAvailable && (
              <div className="btn-row">
                <button type="button" className="btn primary" onClick={() => chat(t)}><Icon name="message-circle" className="icon--sm" />{t.status === 'resolved' ? 'Ver conversa' : 'Conversar (texto, áudio e fotos)'}</button>
              </div>
            )}
          </div>
        </Card>
      ))}
      {load.data?.chatAvailable && rows.length > 0 && <small className="muted">A conversa abre no DeltaChat. Se você já usa o DeltaChat neste navegador, ele passa para a conta do suporte.</small>}
    </Page>
  );
}
