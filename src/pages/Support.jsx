import { rp } from '../api.js';
import { openChatDock } from '../chatDock.js';
import { dateTime, whatsapp } from '../format.js';
import { Icon } from '../icons.jsx';
import { Badge, Callout, Card, Empty, LoadError, Page, copyText, useLoad, useUi } from '../ui.jsx';

const STATUS = { open: ['Aberto', 'warn'], in_progress: ['Em atendimento', 'info'], resolved: ['Resolvido', 'ok'] };

/** Fale com a revenda de cima. O número/usuário nunca chega aqui: o servidor devolve só o link, no clique. */
function Upline() {
  const { toast, run } = useUi();
  const info = useLoad(() => rp('/support/upline'));
  const d = info.data;
  if (!d?.hasUpline) return null;
  const { chat, whatsapp: wa, telegram: tg } = d.channels;
  const chatOpen = () => openChatDock({
    id: 'upline', title: `Conversa · ${d.name}`,
    getUrl: async () => (await run(() => rp('/support/upline/chat', { method: 'POST', body: {} })))?.url,
  });
  const openContact = async (channel) => {
    const win = window.open('', '_blank'); // abre já, antes da espera: o navegador não bloqueia
    if (win) win.opener = null;
    try {
      const r = await rp(`/support/upline/${channel}`, { method: 'POST', body: {} });
      if (r.text) { await copyText(r.text); toast('Mensagem copiada. Cole na conversa do Telegram.'); }
      if (win) win.location.href = r.url; else window.location.href = r.url;
    } catch (e) { win?.close(); toast(e.message, 'bad'); }
  };
  return (
    <Card icon="users" title={`Falar com ${d.name}`}>
      <div className="card-body">
        <p className="muted">É quem cuida da sua revenda. Seu nome, e-mail e identificação já vão junto, para ele saber quem é você.</p>
        {chat || wa || tg ? (
          <div className="btn-row">
            {chat && <button type="button" className="btn primary" onClick={chatOpen}><Icon name="message-circle" className="icon--sm" />Chat do painel</button>}
            {wa && <button type="button" className="btn" onClick={() => openContact('whatsapp')}><Icon name="phone" className="icon--sm" />Chamar no WhatsApp</button>}
            {tg && <button type="button" className="btn" onClick={() => openContact('telegram')}><Icon name="send" className="icon--sm" />Chamar no Telegram</button>}
          </div>
        ) : <p className="muted">Quem cuida da sua revenda ainda não ativou nenhum canal. Abra um chamado abaixo.</p>}
      </div>
    </Card>
  );
}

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
  const chat = (ticket) => openChatDock({
    id: ticket.id, title: `Chamado #${ticket.number} · Suporte`,
    getUrl: async () => (await run(() => rp(`/tickets/${ticket.id}/chat`, { method: 'POST', body: {} })))?.url,
  });

  const contact = me.supportContact;
  return (
    <Page title="Suporte" sub="Teve problema com a sua rede? Abra um chamado e acompanhe por aqui."
      actions={<button type="button" className="btn primary" onClick={create}><Icon name="plus" />Abrir chamado</button>}>
      <Upline />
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
      {load.data?.chatAvailable && rows.length > 0 && <small className="muted">A conversa abre aqui mesmo, no canto da tela. Você pode continuar usando o painel enquanto conversa.</small>}
    </Page>
  );
}
