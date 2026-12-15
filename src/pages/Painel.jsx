import { useState } from 'react';
import { Icon } from '../icons.jsx';
import { CHANNELS, PLATFORMS } from '../config.js';
import { api } from '../lib/api.js';
import { PLATFORM, whatsapp } from '../lib/format.js';
import { CopyButton, DueBadge, EmptyOk, ListItem, LoadError, Stat, useLoad } from '../ui.jsx';

const DISMISS_KEY = 'deltatv-channels-dismissed';
const dismissed = () => { try { return localStorage.getItem(DISMISS_KEY) === '1'; } catch { return false; } };

const num = (v) => (v == null ? '—' : v);

function Channels() {
  const [hide, setHide] = useState(dismissed());
  const { whatsapp: wa, telegram: tg } = CHANNELS;
  if (hide || (!wa && !tg)) return null;
  const close = () => { try { localStorage.setItem(DISMISS_KEY, '1'); } catch {} setHide(true); };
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

function ActionPanel({ d }) {
  const due = d?.overdue || [], total = d?.overdueTotal ?? due.length;
  return (
    <section className="card" aria-label="Pede ação">
      <div className="card-head"><h2 className="card-title">Pede ação{total ? ` (${total})` : ''}</h2></div>
      {!d ? null : total ? (
        <div className="list">
          {due.slice(0, 8).map((r) => {
            const wa = whatsapp(r.phone);
            return <ListItem key={r.mac} left={<><b>{r.name}</b><br /><small className="muted mono">{r.mac}</small></>} right={<><DueBadge days={r.daysLeft} />{wa && <a className="btn small" target="_blank" rel="noopener noreferrer" href={wa}>WhatsApp</a>}</>} />;
          })}
          {total > 8 && <a className="btn small ghost" href="#/clientes">Ver todos os vencidos ({total})</a>}
        </div>
      ) : <EmptyOk text="Tudo em dia. Nenhum cliente vencido." />}
    </section>
  );
}

export default function Painel({ me, onActivate, platforms = PLATFORMS }) {
  const l = useLoad(() => api('/partner/dashboard'));
  const d = l.data;
  const first = (me.name || '').split(' ')[0] || 'revendedor';
  const ok = me.effectiveStatus === 'active';
  return (
    <section className="page">
      <LoadError error={l.error} onRetry={l.reload} />
      <header className="card hero">
        <div>
          <h1>Olá, {first}</h1>
          <p className={ok ? '' : 'is-warn'}>{ok ? 'Sua revenda está ativa.' : 'Atenção: confira a situação da sua conta em Configurações.'}</p>
        </div>
        <button className="btn primary" type="button" onClick={onActivate}><Icon name="plus" />Ativar dispositivo</button>
      </header>

      <Channels />

      <div className="stats">
        <Stat label="Ativos" value={num(d?.active)} href="#/dispositivos" />
        <Stat label="Ativos na árvore" value={num(d?.activeTree)} hint="você e suas revendas" href="#/revendedores" />
        <Stat label="Online agora" value={num(d?.online)} hint="seus aparelhos" tone={d?.online ? 'ok' : 'neutral'} href="#/dispositivos" />
        <Stat label="Usaram o app hoje" value={num(d?.accessesToday)} hint="seus aparelhos" />
        <Stat label="Clientes" value={num(d?.clients)} hint="cadastrados" href="#/clientes" />
      </div>

      <div className="dash-split">
        <section className="card" aria-labelledby="plat-t">
          <div className="card-head"><h2 className="card-title" id="plat-t">Plataformas</h2></div>
          <div className="platforms">
            {platforms.map((p) => (
              <article key={p.id} className="plat">
                <div className="plat-tile">
                  <span className={`plat-tag ${p.available ? '' : 'is-soon'}`}>{p.available && <Icon name="check" className="icon--sm" />}{p.available ? 'Disponível' : 'Em breve'}</span>
                  <span className="plat-mark"><Icon name={p.icon || 'monitor'} />{PLATFORM[p.id] || p.name}</span>
                </div>
                <b>{p.name}</b>
                <small>{p.store}</small>
                <div className="plat-foot">
                  <strong>{d?.platforms?.[p.id]?.active ?? (d ? 0 : '—')}</strong><span>ativos</span>
                  <CopyButton text={p.url} label="" aria={`Copiar link do app ${p.name}`} done="Link copiado." className="ghost" />
                </div>
              </article>
            ))}
          </div>
        </section>
        <ActionPanel d={d} />
      </div>
    </section>
  );
}
