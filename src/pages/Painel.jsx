import { Icon } from '../icons.jsx';
import { api } from '../lib/api.js';
import { fmtMoney, monthsLabel, whatsapp } from '../lib/format.js';
import { DueBadge, EmptyOk, ListItem, LoadError, Stat, useLoad } from '../ui.jsx';

export default function Painel({ me, onActivate }) {
  const d = useLoad(async () => {
    const [summary, presence, stock, due] = await Promise.all([
      api('/partner/clients/summary').catch(() => null),
      api('/partner/devices/presence').catch(() => null),
      api('/partner/stock', { query: { page: 1, pageSize: 1 } }).catch(() => null),
      api('/partner/clients', { query: { filter: 'overdue' } }).catch(() => null),
    ]);
    return { summary, presence, stock, due };
  });
  const { summary, presence, stock, due } = d.data || {};
  const bal = stock?.balances || [];
  const total = bal.reduce((n, b) => n + Number(b.quantity), 0);
  const rows = (due?.data || []).slice(0, 6);
  return (
    <section className="page">
      <LoadError error={d.error} onRetry={d.reload} />
      <header className="card dash-hero">
        <div className="dash-hero-text">
          <h1>Olá, {(me.name || '').split(' ')[0] || 'revendedor'}</h1>
          <p className="dash-hero-sub">{me.effectiveStatus === 'active' ? 'Sua revenda está ativa.' : 'Atenção: confira a situação da sua conta em Configurações.'}</p>
        </div>
        <button className="btn primary" type="button" onClick={onActivate}><Icon name="plus" />Ativar dispositivo</button>
      </header>
      <div className="stats stats--minimal">
        <Stat label="Online agora" value={presence ? presence.online : '—'} hint={presence ? `últimos ${presence.windowSeconds} s` : ''} tone="ok" icon="wifi" href="#/dispositivos" live={!!presence?.online} />
        <Stat label="Dispositivos" value={me.deviceLimit != null ? `${me.deviceCount} / ${me.deviceLimit}` : me.deviceCount ?? '—'} hint={me.deviceLimit != null ? 'do limite' : 'sem limite'} tone="info" icon="tv" href="#/dispositivos" />
        <Stat label="Clientes vencidos" value={summary ? summary.overdue : '—'} hint={summary ? `${summary.dueSoon} vencem em ${summary.dueSoonDays} dias` : ''} tone={summary?.overdue ? 'danger' : 'neutral'} icon="circle-alert" href="#/clientes" />
        <Stat label="Licenças em estoque" value={stock ? total : '—'} hint={summary ? `Receita prevista ${fmtMoney(summary.monthlyCents)}` : ''} tone="accent" icon="ticket" href="#/creditos" />
      </div>
      <div className="dash-split">
        <section className="card dash-plat" aria-labelledby="dash-stock-t">
          <div className="card-head"><h2 className="card-title" id="dash-stock-t">Estoque de licenças</h2><a className="btn small ghost" href="#/creditos">Gerenciar</a></div>
          <div className="list">
            {!stock ? <EmptyOk text="Estoque indisponível." /> : bal.length ? bal.map((b) => <ListItem key={b.months} left={<b>{monthsLabel(b.months)}</b>} right={<b>{b.quantity}</b>} />) : <EmptyOk text="Estoque vazio." />}
          </div>
        </section>
        <div className="dash-side">
          <section className="card" aria-labelledby="dash-due-t">
            <div className="card-head"><h2 className="card-title" id="dash-due-t">Clientes para cobrar</h2><a className="btn small ghost" href="#/clientes">Ver todos</a></div>
            <div className="list">
              {rows.length ? rows.map((r) => {
                const wa = whatsapp(r.phone);
                return <ListItem key={r.mac} left={<><b>{r.name || 'Sem cadastro'}</b><br /><small className="muted mono">{r.mac}</small></>}
                  right={<><DueBadge days={r.daysLeft} /> {wa && <a className="btn small" target="_blank" rel="noopener noreferrer" href={wa}>WhatsApp</a>}</>} />;
              }) : <EmptyOk text="Nenhum cliente vencido." />}
            </div>
          </section>
        </div>
      </div>
    </section>
  );
}
