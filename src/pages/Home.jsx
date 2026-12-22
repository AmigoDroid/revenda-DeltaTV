import { useState } from 'react';
import { Icon } from '../icons.jsx';
import { rp } from '../api.js';
import { ago, date, STATE, whatsapp } from '../format.js';
import { CHANNELS } from '../config.js';
import arte from '../assets/deltatv.jpg';
import { logoSrc, useBrand } from '../brand.jsx';
import DeviceGrid from './DeviceGrid.jsx';
import { EmptyOk, ListItem, LoadError, Stat, Tabs, useLoad } from '../ui.jsx';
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

function ActionPanel({ overdue, total, notices, onRead, trials }) {
  const [tab, setTab] = useState('action');
  const unread = notices.filter((n) => !n.readAt).length;
  return (
    <section className="card" aria-label="Pede ação">
      <Tabs value={tab} onChange={setTab} tabs={[['action', 'Pede ação', total + (trials?.ended || 0)], ['notices', 'Avisos', unread]]} />
      <div className="tab-panel">
        {tab === 'action' && (trials?.ended > 0 || trials?.active > 0) && (
          <div className="list" style={{ marginBottom: 10 }}>
            {trials.ended > 0 && <ListItem left={<><b>{trials.ended} teste{trials.ended === 1 ? '' : 's'} grátis acabou</b><br /><small className="muted">Chame no WhatsApp para fechar a venda.</small></>}
              right={<a className="btn small primary" href="#/clientes/teste-acabou">Ver testes</a>} />}
            {trials.active > 0 && <ListItem left={<><b>{trials.active} em teste agora</b><br /><small className="muted">Testes gerados pelo QR code que ainda estão valendo.</small></>}
              right={<a className="btn small" href="#/clientes/em-teste">Ver</a>} />}
          </div>
        )}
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
  const read = async (id) => { await rp(`/notifications/${id}/read`, { method: 'PATCH' }).catch(() => {}); notices.reload(); };
  const brand = useBrand(me.brand);
  const days = me.daysLeft > 0 ? ` (${me.daysLeft} ${me.daysLeft === 1 ? 'dia' : 'dias'})` : '';
  return (
    <section className="page">
      <LoadError load={dash} />
      <header className="card hero">
        <img className="hero-art" src={logoSrc(brand) || arte} alt={brand?.name || 'DeltaTV'} />
        <div className="hero-text">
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
        <Stat label="Ativos" value={d?.active} hint="aparelhos" href="#/clientes" />
        {me.canBuyCredits
          ? <Stat label="Ativos na rede" value={d?.activeTree} hint="com os de baixo" href="#/revendas" />
          : <Stat label="Vencidos" value={d?.overdueTotal} hint="clientes" tone={d?.overdueTotal ? 'danger' : 'neutral'} href="#/clientes" />}
        <Stat label="Online agora" value={d?.online} hint="seus aparelhos" tone={d?.online ? 'ok' : 'neutral'} href="#/clientes" />
        <Stat label="Acessos ao app hoje" value={d?.accessesToday} hint="seus aparelhos" />
        <Stat label="Clientes" value={d?.clients} hint="cadastrados" href="#/clientes" />
        {me.canBuyCredits
          ? <Stat label="Créditos" value={me.credits} hint="para revendas" href="#/creditos" />
          : <Stat label="Dias de painel" value={Math.max(0, me.daysLeft)} hint={`até ${date(me.endsAt)}`} href="#/creditos" />}
      </div>

      <section className="card" aria-labelledby="apps-t">
        <div className="card-head"><h2 className="card-title" id="apps-t">Aplicativos DeltaTV</h2><a className="btn small ghost" href="#/aplicativos">Ver todos</a></div>
        <p className="dv-sub">Toque no aparelho para ver como instalar.</p>
        <div className="dv-pad"><DeviceGrid counts={d?.platforms} onPick={(id) => { window.location.hash = `#/aplicativos/${id}`; }} /></div>
      </section>

      <div>
        <ActionPanel overdue={d?.overdue || []} total={d?.overdueTotal || 0} trials={d?.trials} notices={notices.data?.data || []} onRead={read} />
      </div>
    </section>
  );
}
