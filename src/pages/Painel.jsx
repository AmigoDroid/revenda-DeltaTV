import { useState } from 'react';
import { Icon } from '../icons.jsx';
import { CHANNELS, PLATFORMS } from '../config.js';
import { api, apiOr } from '../lib/api.js';
import { fmtAgo, PLATFORM, whatsapp } from '../lib/format.js';
import { CopyButton, DueBadge, EmptyOk, ListItem, LoadError, Stat, Tabs, useLoad } from '../ui.jsx';

const DISMISS_KEY = 'deltatv-channels-dismissed';
const dismissed = () => { try { return localStorage.getItem(DISMISS_KEY) === '1'; } catch { return false; } };

/** Dados do painel. Usa /partner/dashboard quando o backend tiver; senão monta com as rotas que já existem. */
async function loadDashboard() {
  const d = await apiOr('/partner/dashboard', {}, null);
  if (d) return d;
  const [presence, devs, clients, overdue] = await Promise.all([
    api('/partner/devices/presence').catch(() => null),
    api('/partner/devices', { query: { pageSize: 200 } }).catch(() => null),
    api('/partner/clients', { query: { pageSize: 1 } }).catch(() => null),
    api('/partner/clients', { query: { filter: 'overdue', pageSize: 20 } }).catch(() => null),
  ]);
  const act = (devs?.data || []).filter((x) => x.grantedLicense?.status === 'active' && x.grantedLicense.remainingDays > 0);
  const platforms = {};
  act.forEach((x) => { platforms[x.platform] = { active: (platforms[x.platform]?.active || 0) + 1 }; });
  return {
    active: devs ? act.length : null, activeOwn: devs ? act.length : null, activeTree: devs ? act.length : null,
    online: presence?.online ?? null, accessesToday: null, updated24h: null, clients: clients?.meta?.total ?? null, platforms,
    actions: { requests: [], awaiting: [], overdue: (overdue?.data || []).map((c) => ({ kind: 'client', name: c.name, mac: c.mac, phone: c.phone, daysLeft: c.daysLeft })) },
    updated: [],
  };
}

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
  const [tab, setTab] = useState('action');
  const a = d?.actions || {}, req = a.requests || [], wait = a.awaiting || [], due = a.overdue || [], upd = d?.updated || [];
  const total = req.length + wait.length + due.length;
  return (
    <section className="card" aria-label="Pede ação">
      <Tabs value={tab} onChange={setTab} tabs={[['action', 'Pede ação', total], ['updated', 'Atualizaram o app', upd.length]]} />
      <div className="tab-panel">
        {tab === 'action' ? (total ? (
          <div className="list">
            {req.map((r, i) => <ListItem key={`q${i}`} left={<><b>{r.name}</b><br /><small className="muted">{r.text || 'Pedido de licença'}</small></>} right={<a className="btn small" href="#/revendedores">Ver</a>} />)}
            {wait.map((r, i) => <ListItem key={`w${i}`} left={<><b className="mono">{r.mac}</b><br /><small className="muted">Aguardando ativação</small></>} right={<a className="btn small primary" href="#/dispositivos">Ativar</a>} />)}
            {due.slice(0, 8).map((r) => {
              const wa = whatsapp(r.phone);
              return <ListItem key={r.mac} left={<><b>{r.name || 'Sem cadastro'}</b><br /><small className="muted mono">{r.mac}</small></>} right={<><DueBadge days={r.daysLeft} />{wa && <a className="btn small" target="_blank" rel="noopener noreferrer" href={wa}>WhatsApp</a>}</>} />;
            })}
            {due.length > 8 && <a className="btn small ghost" href="#/clientes">Ver todos os vencidos ({due.length})</a>}
          </div>
        ) : <EmptyOk text="Tudo em dia. Nenhum pedido, ninguém aguardando e nenhum cliente vencido." />)
          : upd.length ? <div className="list">{upd.map((r) => <ListItem key={r.mac} left={<><b className="mono">{r.mac}</b><br /><small className="muted">{PLATFORM[r.platform] || r.platform}{r.version ? ` · v${r.version}` : ''}</small></>} right={<small className="muted">{fmtAgo(r.at)}</small>} />)}</div>
            : <EmptyOk text="Ninguém atualizou o app nas últimas 24 h." />}
      </div>
    </section>
  );
}

export default function Painel({ me, onActivate, platforms = PLATFORMS }) {
  const l = useLoad(loadDashboard);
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
        <Stat label="Ativos na árvore" value={num(d?.activeTree)} hint={d?.activeOwn != null ? `${d.activeOwn} ${d.activeOwn === 1 ? 'seu' : 'seus'}` : ''} href="#/revendedores" />
        <Stat label="Online agora" value={num(d?.online)} hint="seus aparelhos" tone={d?.online ? 'ok' : 'neutral'} href="#/dispositivos" />
        <Stat label="Acessos ao app hoje" value={num(d?.accessesToday)} hint="seus aparelhos" />
        <Stat label="Atualizaram o app" value={num(d?.updated24h)} hint="nas últimas 24 h" />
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
