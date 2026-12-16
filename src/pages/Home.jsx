import { useState } from 'react';
import { Icon } from '../icons.jsx';
import { rp } from '../api.js';
import { ago, date, STATE, whatsapp } from '../format.js';
import { CHANNELS, PLATFORM, PLATFORMS } from '../config.js';
import { CopyButton, EmptyOk, ListItem, LoadError, Stat, Tabs, useLoad } from '../ui.jsx';
import { useActivate } from './activate.jsx';

const DISMISS = 'revenda-pro-channels-dismissed';
const dismissed = () => { try { return localStorage.getItem(DISMISS) === '1'; } catch { return false; } };

function Channels() {
  const [hide, setHide] = useState(dismissed);
  const { whatsapp: wa, telegram: tg } = CHANNELS;
  if (hide || (!wa && !tg)) return null;
  const close = () => { try { localStorage.setItem(DISMISS, '1'); } catch { /* sem armazenamento */ } setHide(true); };
  return (
    <section className="card banner" aria-label="Canais oficiais">
      <div className="banner-text"><b>Canais oficiais do DeltaTV</b><span>Entre para receber novidades, avisos e tutoriais em primeira mão.</span></div>
      <div className="banner-actions">
        {wa && <a className="btn small" href={wa} target="_blank" rel="noopener noreferrer"><Icon name="message-circle" className="icon--sm" />Canal no WhatsApp</a>}
        {tg && <a className="btn small" href={tg} target="_blank" rel="noopener noreferrer"><Icon name="send" className="icon--sm" />Canal no Telegram</a>}
      </div>
      <button className="btn ghost icon-only small" type="button" aria-label="Dispensar" onClick={close}><Icon name="x" className="icon--sm" /></button>
    </section>
  );
}

function ActionPanel({ overdue, total, notices, onRead }) {
  const [tab, setTab] = useState('action');
  const unread = notices.filter((n) => !n.readAt).length;
  return (
    <section className="card" aria-label="Pede ação">
      <Tabs value={tab} onChange={setTab} tabs={[['action', 'Pede ação', total], ['notices', 'Avisos', unread]]} />
      <div className="tab-panel">
        {tab === 'action' ? (overdue.length ? (
          <div className="list">
            {overdue.slice(0, 8).map((c) => (
              <ListItem key={c.mac} left={<><b>{c.name || 'Sem nome'}</b><br /><small className="muted mono">{c.mac}</small></>}
                right={<><span className="badge expired">Vencido há {Math.abs(c.daysLeft)} dia(s)</span>{whatsapp(c.phone) && <a className="btn small" href={whatsapp(c.phone)} target="_blank" rel="noopener noreferrer">WhatsApp</a>}</>} />
            ))}
            {total > 8 && <a className="btn small ghost" href="#/clientes">Ver todos os vencidos ({total})</a>}
          </div>
        ) : <EmptyOk text="Tudo em dia. Nenhum cliente vencido." />)
          : notices.length ? (
            <div className="list">{notices.map((n) => (
              <ListItem key={n.id} left={<><b>{n.title}</b><br /><small className="muted">{n.message} · {ago(n.createdAt)}</small></>}
                right={!n.readAt && <button type="button" className="btn small" onClick={() => onRead(n.id)}>Marcar como lido</button>} />
            ))}</div>
          ) : <EmptyOk text="Nenhum aviso por enquanto." />}
      </div>
    </section>
  );
}

export default function Home({ me }) {
  const activate = useActivate();
  const dash = useLoad(() => rp('/dashboard'));
  const notices = useLoad(() => rp('/notifications', { query: { limit: 8 } }));
  const d = dash.data;
  const count = (id) => (d ? (d.platforms?.[id]?.active ?? 0) + (id === 'roku' ? d.platforms?.rokutv?.active ?? 0 : 0) + (id === 'web' ? d.platforms?.webtv?.active ?? 0 : 0) : '—');
  const read = async (id) => { await rp(`/notifications/${id}/read`, { method: 'PATCH' }).catch(() => {}); notices.reload(); };
  const days = me.daysLeft > 0 ? ` (${me.daysLeft} ${me.daysLeft === 1 ? 'dia' : 'dias'})` : '';
  return (
    <section className="page">
      <LoadError load={dash} />
      <header className="card hero">
        <div>
          <h1>Olá, {me.name.split(' ')[0]}</h1>
          <p className={me.state === 'grace' ? 'is-warn' : ''}>
            {STATE[me.state]?.[0]} · {me.plan === 'trial' ? 'teste' : 'plano'} até {date(me.endsAt)}{days}
            {me.clientLimit != null && ` · ${me.clients} de ${me.clientLimit} clientes do teste`}
            {!me.canRenewSelf && ` · renovação: peça a ${me.parent?.name || 'quem criou a sua revenda'}`}
          </p>
        </div>
        <div className="btn-row">
          {me.canRenewSelf && <a className="btn" href="#/creditos">Renovar painel</a>}
          <button className="btn primary" type="button" onClick={() => activate()}><Icon name="plus" />Ativar dispositivo</button>
        </div>
      </header>

      <Channels />

      <div className="stats">
        <Stat label="Ativos" value={d?.active} hint="aparelhos" href="#/dispositivos" />
        {me.role === 'master'
          ? <Stat label="Ativos na rede" value={d?.activeTree} hint="com os de baixo" href="#/revendas" />
          : <Stat label="Vencidos" value={d?.overdueTotal} hint="clientes" tone={d?.overdueTotal ? 'danger' : 'neutral'} href="#/clientes" />}
        <Stat label="Online agora" value={d?.online} hint="seus aparelhos" tone={d?.online ? 'ok' : 'neutral'} href="#/dispositivos" />
        <Stat label="Acessos ao app hoje" value={d?.accessesToday} hint="seus aparelhos" />
        <Stat label="Clientes" value={d?.clients} hint="cadastrados" href="#/clientes" />
        {me.role === 'master'
          ? <Stat label="Créditos" value={me.credits} hint="para revendas" href="#/creditos" />
          : <Stat label="Dias de painel" value={Math.max(0, me.daysLeft)} hint={`até ${date(me.endsAt)}`} href="#/creditos" />}
      </div>

      <div className="dash-split">
        <section className="card" aria-labelledby="plat-t">
          <div className="card-head"><h2 className="card-title" id="plat-t">Plataformas</h2></div>
          <div className="platforms">
            {PLATFORMS.map((p) => (
              <article key={p.id} className="plat">
                <div className="plat-tile">
                  <span className="plat-tag"><Icon name="check" className="icon--sm" />Disponível</span>
                  <span className="plat-mark"><Icon name={p.icon} />{PLATFORM[p.id] || p.name}</span>
                </div>
                <b>{p.name}</b>
                <small>{p.store}</small>
                <div className="plat-foot">
                  <strong>{count(p.id)}</strong><span>ativos</span>
                  {p.url
                    ? <CopyButton text={p.url} label="" aria={`Copiar link do app ${p.name}`} done="Link copiado." className="small ghost" />
                    : <a className="btn small ghost icon-only" href="#/aplicativos" aria-label={`Ver downloads para ${p.name}`}><Icon name="download" className="icon--sm" /></a>}
                </div>
              </article>
            ))}
          </div>
        </section>
        <ActionPanel overdue={d?.overdue || []} total={d?.overdueTotal || 0} notices={notices.data?.data || []} onRead={read} />
      </div>
    </section>
  );
}
