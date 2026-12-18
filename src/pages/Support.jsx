import { useEffect, useState } from 'react';
import { rp } from '../api.js';
import { alertsSupported, beep, enableAlerts, getPrefs, openConversation, permission, setPrefs } from '../chatAlerts.js';
import { openChatDock } from '../chatDock.js';
import { dateTime, whatsapp } from '../format.js';
import { Icon } from '../icons.jsx';
import { Badge, Callout, Card, Empty, LoadError, Page, Tabs, copyText, useLoad, useUi } from '../ui.jsx';

const STATUS = { open: ['Aberto', 'warn'], in_progress: ['Em atendimento', 'info'], resolved: ['Resolvido', 'ok'] };

/** Fale com a revenda de cima. O número/usuário nunca chega aqui: o servidor devolve só o link, no clique. */
function Upline({ alerts }) {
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
            {chat && <button type="button" className="btn primary" onClick={chatOpen}><Icon name="message-circle" className="icon--sm" />Chat do painel{alerts?.summary?.upline?.unread ? <span className="tab-count">{alerts.summary.upline.unread}</span> : null}</button>}
            {wa && <button type="button" className="btn" onClick={() => openContact('whatsapp')}><Icon name="phone" className="icon--sm" />Chamar no WhatsApp</button>}
            {tg && <button type="button" className="btn" onClick={() => openContact('telegram')}><Icon name="send" className="icon--sm" />Chamar no Telegram</button>}
          </div>
        ) : <p className="muted">Quem cuida da sua revenda ainda não ativou nenhum canal. Abra um chamado abaixo.</p>}
      </div>
    </Card>
  );
}

/** Liga/desliga os avisos de mensagem (notificação do navegador e som). */
function Alerts() {
  const { toast } = useUi();
  const [, bump] = useState(0);
  useEffect(() => { const f = () => bump((n) => n + 1); window.addEventListener('chat-alert-prefs', f); return () => window.removeEventListener('chat-alert-prefs', f); }, []);
  const prefs = getPrefs(); const perm = permission();
  const active = prefs.on && perm === 'granted';
  const turnOn = async () => {
    const r = await enableAlerts();
    if (r === 'granted') toast('Avisos ativados neste navegador.');
    else if (r === 'denied') toast('O navegador bloqueou os avisos. Libere nas configurações do site (cadeado ao lado do endereço).', 'bad');
    else if (r === 'unsupported') toast('Este navegador não permite notificações.', 'bad');
  };
  return (
    <Card icon="bell" title="Avisos de mensagem" extra={<Badge tone={active ? 'ok' : 'warn'}>{active ? 'Ligados' : 'Desligados'}</Badge>}>
      <div className="card-body">
        <p className="muted">Receba um aviso (notificação e som) quando alguém mandar mensagem no chat. Funciona com o painel aberto no navegador, inclusive em outra aba ou minimizado. Com o painel fechado não há aviso.</p>
        {perm === 'denied' && <p className="muted">As notificações estão bloqueadas neste navegador. Clique no cadeado ao lado do endereço do painel, libere "Notificações" e volte aqui.</p>}
        <div className="btn-row">
          {active
            ? <button type="button" className="btn" onClick={() => setPrefs({ on: false })}><Icon name="bell" className="icon--sm" />Desligar notificações</button>
            : alertsSupported() && <button type="button" className="btn primary" onClick={turnOn}><Icon name="bell" className="icon--sm" />Ativar notificações</button>}
          <button type="button" className="btn" onClick={() => setPrefs({ sound: !prefs.sound })}>Som: {prefs.sound ? 'ligado' : 'desligado'}</button>
          <button type="button" className="btn ghost" onClick={beep}>Testar som</button>
        </div>
        {!alertsSupported() && <p className="muted">Este navegador não tem notificações. Você ainda recebe o som e a bolinha no menu. No iPhone, instale o painel na tela inicial para liberar os avisos.</p>}
      </div>
    </Card>
  );
}

const ago = (ms) => (ms ? dateTime(ms) : '');

/** Conversas com as revendas diretas: quem escreveu aparece primeiro, com a bolinha. */
function NetworkChat({ alerts }) {
  const { run } = useUi();
  const [term, setTerm] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => { const t = setTimeout(() => setQ(term.trim()), 300); return () => clearTimeout(t); }, [term]);
  const load = useLoad(() => rp('/support/network', { query: { q } }), [q, alerts?.summary?.network?.unread]);
  const rows = load.data?.data || [];
  const open = (r) => openConversation({ key: `child:${r.id}`, id: r.id, name: r.name }, run);
  return (
    <>
      <Alerts />
      <LoadError load={load} />
      {load.data && load.data.chatAvailable === false && <Callout>O chat ainda não está disponível. Quando ele voltar, as mensagens das revendas aparecem aqui.</Callout>}
      <div className="filters">
        <label className="control search"><Icon name="search" /><input type="search" placeholder="Buscar revenda pelo nome" aria-label="Buscar revenda" value={term} maxLength={60} onChange={(e) => setTerm(e.target.value)} /></label>
        <b className="filters-total">{load.data ? `${load.data.total} revenda(s)${load.data.unread ? ` · ${load.data.unread} mensagem(ns) nova(s)` : ''}` : ''}</b>
      </div>
      {load.data && !rows.length && <Empty icon="users" title={q ? 'Nenhuma revenda encontrada' : 'Você ainda não tem revendas'} text={q ? 'Tente outro nome.' : 'Quando você criar revendas, elas aparecem aqui para conversar.'} />}
      <div className="stack">
        {rows.map((r) => (
          <div className="list-item" key={r.id}>
            <div>
              <b>{r.name}</b> {r.unread > 0 && <Badge tone="warn">{r.unread} nova(s)</Badge>}
              <div className="muted" style={{ overflowWrap: 'anywhere' }}>{r.preview ? `${r.from ? `${r.from}: ` : ''}${r.preview}` : 'Sem mensagens não lidas.'}</div>
              {r.lastAt && <small className="muted">{ago(r.lastAt)}</small>}
            </div>
            <div><button type="button" className={`btn small ${r.unread ? 'primary' : ''}`} onClick={() => open(r)}><Icon name="message-circle" className="icon--sm" />{r.unread ? 'Responder' : 'Conversar'}</button></div>
          </div>
        ))}
      </div>
      <small className="muted">A conversa abre no canto da tela, e você continua usando o painel. A revenda vê o mesmo chat em Suporte, no cartão "Falar com {'{'}quem cuida dela{'}'}".</small>
    </>
  );
}

export default function Support({ me, chat: alerts }) {
  const [tab, setTab] = useState('chamados');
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
      actions={tab === 'chamados' || !me.canCreateResellers ? <button type="button" className="btn primary" onClick={create}><Icon name="plus" />Abrir chamado</button> : null}>
      {me.canCreateResellers && <Tabs value={tab} onChange={setTab} tabs={[['chamados', 'Chamados'], ['rede', 'Chat da rede', alerts?.summary?.network?.unread || 0]]} />}
      {tab === 'rede' && me.canCreateResellers ? <NetworkChat alerts={alerts} /> : <>
      <Upline alerts={alerts} />
      {!me.canCreateResellers && <Alerts />}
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
      </>}
    </Page>
  );
}
