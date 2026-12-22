import { rp } from '../api.js';
import { PLATFORM } from '../config.js';
import { date, day, money, STATE, whatsapp } from '../format.js';
import { Badge, Callout, LoadError, notifyChanged, OnlineBadge, RowActions, useLoad, useUi } from '../ui.jsx';
import { useActivate } from './activate.jsx';
import { useClientActions } from './Clients.jsx';
import { AppVersion, STATUS, useDeviceActions } from './Devices.jsx';
import { useResellerActions } from './Resellers.jsx';

const Rows = ({ items }) => <dl className="detail-list">{items.filter(Boolean).map(([k, v]) => [<dt key={`t${k}`}>{k}</dt>, <dd key={k}>{v}</dd>])}</dl>;
const Phone = ({ phone }) => (whatsapp(phone) ? <a href={whatsapp(phone)} target="_blank" rel="noopener noreferrer">{phone} (WhatsApp)</a> : phone || '—');

/** Cliente e aparelho de um MAC, na mesma tela. */
function RecordDetail({ mac, deviceId }) {
  const load = useLoad(async () => {
    const [clients, devices] = await Promise.all([
      rp('/clients', { query: { q: mac, pageSize: 10 } }),
      rp('/devices', { query: { q: mac, pageSize: 25 } }),
    ]);
    const mine = devices.data.filter((d) => d.mac === mac);
    return {
      client: clients.data.find((c) => c.mac === mac) || null,
      device: mine.find((d) => d.id === deviceId) || mine.find((d) => d.status !== 'revoked') || mine[0] || null,
      latest: devices.latestVersions || {},
    };
  }, [mac, deviceId]);
  const client = useClientActions(notifyChanged);
  const device = useDeviceActions(notifyChanged);
  const activate = useActivate();
  if (!load.data) return load.error ? <LoadError load={load} /> : <p className="muted">Carregando…</p>;
  const { client: c, device: d } = load.data;
  if (!c && !d) return <Callout>Este cadastro não existe mais.</Callout>;
  return (
    <>
      <LoadError load={load} />
      {c && (
        <section className="detail-block">
          <h3>Cliente</h3>
          <Rows items={c.clientId ? [
            ['Nome', c.name],
            ['WhatsApp', <Phone phone={c.phone} />],
            ['Vencimento', c.dueDate ? <>{day(c.dueDate)} {c.daysLeft < 0 ? <Badge tone="alert">Vencido</Badge> : c.daysLeft <= 7 ? <Badge tone="warn">{c.daysLeft === 0 ? 'Vence hoje' : `${c.daysLeft} dia(s)`}</Badge> : <Badge tone="ok">Em {c.daysLeft} dias</Badge>}</> : '—'],
            ['Valor mensal', money(c.priceCents)],
          ] : [['Cadastro', 'TV ativa sem cadastro de cliente']]} />
          <RowActions inline items={c.clientId
            ? [{ label: '+1 mês', onClick: () => client.renew(c) }, { label: 'Editar', onClick: () => client.edit(c) }, { label: 'Excluir cliente', danger: true, onClick: () => client.remove(c) }]
            : [{ label: 'Cadastrar', onClick: () => client.edit(c) }]} />
        </section>
      )}
      <section className="detail-block">
        <h3>Aparelho</h3>
        {d ? (
          <>
            <Rows items={[
              ['MAC', <span className="mono">{d.mac}</span>],
              ['Tipo', PLATFORM[d.platform] || d.platform || '—'],
              ['Versão do app', <AppVersion device={d} latest={load.data.latest} />],
              ['Conexão', <OnlineBadge online={d.online} />],
              ['Assistindo', d.live?.playback?.title || '—'],
              ['Situação', <Badge tone={STATUS[d.status]?.[1]}>{STATUS[d.status]?.[0] || d.status}</Badge>],
            ]} />
            <RowActions inline items={device(d)} />
          </>
        ) : (
          <>
            <Rows items={[['MAC', <span className="mono">{mac}</span>], ['Situação', 'Não ativado']]} />
            <RowActions items={[{ label: 'Ativar', onClick: () => activate(mac) }]} />
          </>
        )}
      </section>
    </>
  );
}

function ResellerDetail({ id }) {
  const load = useLoad(async () => {
    const [me, list] = await Promise.all([rp('/me'), rp('/resellers', { query: { pageSize: 100 } })]);
    return { me, row: list.data.find((r) => r.id === id) || null };
  }, [id]);
  if (!load.data) return load.error ? <LoadError load={load} /> : <p className="muted">Carregando…</p>;
  if (!load.data.row) return <Callout>Esta revenda não está mais na sua rede.</Callout>;
  return <ResellerBody me={load.data.me} c={load.data.row} />;
}

function ResellerBody({ me, c }) {
  const actions = useResellerActions(me, notifyChanged);
  return (
    <section className="detail-block">
      <Rows items={[
        ['Nome', c.name],
        ['E-mail', c.email],
        ['WhatsApp', <Phone phone={c.phone} />],
        ['Vence em', date(c.endsAt)],
        ['Situação', <Badge tone={STATE[c.state]?.[1]}>{STATE[c.state]?.[0]}</Badge>],
        ['Criar revendas', c.role !== 'master' ? 'Bloqueado' : c.plan === 'trial' ? 'Após o teste' : 'Liberado'],
        ['Clientes', c.clients],
      ]} />
      {me.canCreateResellers && <RowActions inline items={actions(c)} />}
    </section>
  );
}

/** Abre a tela de um cliente/aparelho (pelo MAC) ou de uma revenda, sem sair de onde está. */
export function useDetails() {
  const { openDrawer } = useUi();
  return {
    record: ({ mac, deviceId, title, kicker }) => openDrawer({ kicker, title, meta: title === mac ? '' : mac, body: () => <RecordDetail key={mac} mac={mac} deviceId={deviceId} /> }),
    reseller: (r) => openDrawer({ kicker: 'Revenda', title: r.name, meta: r.email, body: () => <ResellerDetail key={r.id} id={r.id} /> }),
  };
}
