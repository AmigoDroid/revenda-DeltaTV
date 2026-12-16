import { rp } from '../api.js';
import { date, dateTime, day, STATE, whatsapp } from '../format.js';
import { Badge, Page, useLoad, useUi } from '../ui.jsx';
import { activate } from './activate.js';

const Stat = ({ label, value, href }) => <a className="card stat" href={href}><span>{label}</span><b>{value ?? '—'}</b></a>;

export default function Home({ me, reload }) {
  const { form, toast, run } = useUi();
  const dash = useLoad(() => rp('/dashboard'));
  const notices = useLoad(() => rp('/notifications', { query: { limit: 5 } }));
  const d = dash.data;
  const unread = (notices.data?.data || []).filter((n) => !n.readAt);
  const open = async () => { if (await run(() => activate(form, toast)) === true) { dash.reload(); reload(); } };
  return (
    <Page title={`Olá, ${me.name.split(' ')[0]}`} actions={<button type="button" className="btn primary" onClick={open}>Ativar aparelho</button>}>
      <div className="card row">
        <div>
          <Badge tone={STATE[me.state]?.[1]}>{STATE[me.state]?.[0]}</Badge>
          <p>{me.plan === 'trial' ? 'Teste' : 'Plano'} até <b>{date(me.endsAt)}</b>{me.daysLeft > 0 && ` (${me.daysLeft} ${me.daysLeft === 1 ? 'dia' : 'dias'})`}
            {me.clientLimit != null && ` · ${me.clients} de ${me.clientLimit} clientes do teste`}</p>
        </div>
        {me.canRenewSelf
          ? <a className="btn" href="#/creditos">Renovar painel</a>
          : <span className="muted">Renovação: peça a {me.parent?.name || 'quem criou a sua revenda'}</span>}
      </div>

      {unread.map((n) => (
        <div className="alert info" key={n.id}>
          <b>{n.title}</b><p>{n.message}</p><small>{dateTime(n.createdAt)}</small>{' '}
          <button type="button" className="link" onClick={async () => { if (await run(() => rp(`/notifications/${n.id}/read`, { method: 'PATCH' }))) notices.reload(); }}>Marcar como lido</button>
        </div>
      ))}

      {dash.error && <p className="error" role="alert">{dash.error}</p>}
      <div className="stats">
        <Stat label="Aparelhos ativos" value={d?.active} href="#/dispositivos" />
        <Stat label="Online agora" value={d?.online} href="#/dispositivos" />
        <Stat label="Acessos hoje" value={d?.accessesToday} href="#/dispositivos" />
        <Stat label="Clientes" value={d?.clients} href="#/clientes" />
        {me.role === 'master' && <Stat label="Ativos na rede" value={d?.activeTree} href="#/revendas" />}
        {me.role === 'master' && <Stat label="Créditos" value={me.credits} href="#/creditos" />}
      </div>

      {d?.overdue?.length > 0 && (
        <div className="card">
          <h2>Clientes vencidos ({d.overdueTotal})</h2>
          <ul className="list">
            {d.overdue.map((c) => (
              <li key={c.mac}>
                <span><b>{c.name || 'Sem nome'}</b> <small className="mono">{c.mac}</small></span>
                <span className="actions">
                  <small className="muted">há {Math.abs(c.daysLeft)} dia(s)</small>
                  {whatsapp(c.phone) && <a className="btn small" href={whatsapp(c.phone)} target="_blank" rel="noopener noreferrer">WhatsApp</a>}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Page>
  );
}
