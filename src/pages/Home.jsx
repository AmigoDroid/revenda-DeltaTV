import { useState } from 'react';
import { Icon } from '../icons.jsx';
import { rp } from '../api.js';
import { ago, date, money, STATE, whatsapp } from '../format.js';
import { CHANNELS, PLATFORM } from '../config.js';
import arte from '../assets/deltatv.jpg';
import { logoSrc, useBrand } from '../brand.jsx';
import DeviceGrid from './DeviceGrid.jsx';
import { EmptyOk, LoadError, Tabs, useLoad } from '../ui.jsx';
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

const SHOW = 6;
/** (85) 99999-0000, com ou sem o 55 na frente; número de outro formato aparece como foi salvo. */
const phoneText = (p) => { const m = String(p || '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '').match(/^(\d{2})(\d{4,5})(\d{4})$/); return m ? `(${m[1]}) ${m[2]}-${m[3]}` : p; };
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/** O prazo como frase, com o número em destaque (igual à lista de clientes do painel). */
function Due({ days }) {
  const tone = days < 0 ? 'alert' : 'warn';
  const text = days < -1 ? <>Venceu há <b>{-days}</b> dias</> : days === -1 ? 'Venceu ontem' : days === 0 ? 'Vence hoje' : days === 1 ? 'Vence amanhã' : <>Faltam <b>{days}</b> dias</>;
  return <span className={`tone-${tone}`}><span className="pr-due"><span className="pr-n">{text}</span></span></span>;
}

const Row = ({ title, sub, children }) => <div className="hm-row"><div className="hm-who"><b>{title}</b><small>{sub}</small></div>{children}</div>;

function ClientRows({ rows, total, all, label, empty }) {
  if (!rows.length) return <EmptyOk text={empty} />;
  return <>
    {rows.slice(0, SHOW).map((c) => {
      const wa = whatsapp(c.phone);
      return (
        <Row key={c.mac} title={c.name || 'Sem nome'} sub={[c.priceCents != null && `${money(c.priceCents)}/mês`, phoneText(c.phone) || c.mac].filter(Boolean).join(', ')}>
          <Due days={c.daysLeft} />
          {wa ? <a className="btn small hm-wa" href={wa} target="_blank" rel="noopener noreferrer"><Icon name="message-circle" className="icon--sm" />WhatsApp</a> : <span className="hm-none">Sem telefone</span>}
        </Row>
      );
    })}
    {total > Math.min(rows.length, SHOW) && <a className="hm-all" href={all}>{label} ({total})</a>}
  </>;
}

/** O que a revenda precisa resolver hoje. Abre na primeira aba que tem alguma coisa. */
function Today({ dash, soon, notices, onRead, onActivate }) {
  const [picked, setPicked] = useState(null);
  const d = dash.data;
  const trials = d?.trials || {};
  const late = d?.overdueTotal || 0;
  const next = soon.data?.meta?.total ?? soon.data?.data?.length ?? 0;
  const unread = notices.filter((n) => !n.readAt).length;
  const tab = picked || (late ? 'late' : next ? 'soon' : trials.ended ? 'trials' : 'late');
  if (!d) return dash.error ? null : <section className="card hm-today" aria-busy="true"><div className="hm-body">{[1, 2, 3].map((i) => <div key={i} className="hm-row"><span className="skeleton" /></div>)}</div></section>;
  return (
    <section className="card hm-today" aria-label="Para resolver hoje">
      <Tabs value={tab} onChange={setPicked} tabs={[['late', 'Vencidos', late], ['soon', 'Vencem em 7 dias', next], ['trials', 'Testes grátis', trials.ended || 0], ['notices', 'Avisos', unread]]} />
      <div className="hm-body">
        {tab === 'late' && (d.clients === 0
          ? <div className="hm-first"><b>Você ainda não tem clientes</b><p>Ative a primeira TV e o cliente aparece aqui, com o vencimento dele.</p><button type="button" className="btn primary" onClick={onActivate}><Icon name="plus" />Ativar dispositivo</button></div>
          : <ClientRows rows={d.overdue || []} total={late} all="#/clientes/vencidos" label="Ver todos os vencidos" empty="Tudo em dia. Nenhum cliente vencido." />)}
        {tab === 'soon' && (soon.error && !soon.data ? <LoadError load={soon} />
          : <ClientRows rows={soon.data?.data || []} total={next} all="#/clientes/a-vencer" label="Ver todos que vencem em 7 dias" empty="Nenhum cliente vence nos próximos 7 dias." />)}
        {tab === 'trials' && (trials.ended > 0 || trials.active > 0 ? <>
          {trials.ended > 0 && <Row title={count(trials.ended, 'teste grátis acabou', 'testes grátis acabaram')} sub="Chame no WhatsApp para fechar a venda."><a className="btn small primary" href="#/clientes/teste-acabou">Ver testes</a></Row>}
          {trials.active > 0 && <Row title={`${trials.active} em teste agora`} sub="Testes gerados pelo QR code que ainda estão valendo."><a className="btn small" href="#/clientes/em-teste">Ver</a></Row>}
        </> : <EmptyOk text="Nenhum teste grátis no momento." />)}
        {tab === 'notices' && (notices.length ? notices.map((n) => (
          <Row key={n.id} title={n.title} sub={<>{n.message} <span className="hm-when">{ago(n.createdAt)}</span></>}>
            {!n.readAt && <button type="button" className="btn small" onClick={() => onRead(n.id)}>Marcar como lido</button>}
          </Row>
        )) : <EmptyOk text="Nenhum aviso por enquanto." />)}
      </div>
    </section>
  );
}

/** A carteira inteira numa barra: quem está em dia, quem vence logo e quem já venceu. */
function Portfolio({ s }) {
  const ok = Math.max(0, s.clients - s.overdue - s.dueSoon);
  const parts = [['ok', 'Em dia ou sem data', ok, '#/clientes'], ['warn', `Vencem em ${s.dueSoonDays || 7} dias`, s.dueSoon, '#/clientes/a-vencer'], ['alert', 'Vencidos', s.overdue, '#/clientes/vencidos']];
  return (
    <section className="card hm-side" aria-labelledby="hm-port">
      <h2 id="hm-port">Situação dos clientes</h2>
      <div className="hm-bar" aria-hidden="true">{parts.filter(([, , n]) => n > 0).map(([k, , n]) => <i key={k} className={`is-${k}`} style={{ flexGrow: n }} />)}</div>
      {parts.map(([k, label, n, to]) => <a key={k} className="hm-leg" href={to}><i className={`is-${k}`} aria-hidden="true" /><span>{label}</span><b>{n}</b></a>)}
    </section>
  );
}

/** Em que aparelhos as TVs ativas estão. */
function Platforms({ platforms }) {
  const sum = Object.entries(platforms || {}).reduce((m, [k, v]) => { const name = PLATFORM[k] || (k === 'other' ? 'Outros' : k); return m.set(name, (m.get(name) || 0) + (v?.active || 0)); }, new Map());
  const list = [...sum].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
  if (!list.length) return null;
  const top = list[0][1];
  return (
    <section className="card hm-side" aria-labelledby="hm-plat">
      <h2 id="hm-plat">TVs ativas por aparelho</h2>
      {list.map(([name, n]) => <div key={name} className="hm-plat"><span>{name}</span><i aria-hidden="true"><i style={{ width: `${(n / top) * 100}%` }} /></i><b>{n}</b></div>)}
    </section>
  );
}

function Num({ label, value, sub, href, tone = '' }) {
  const inner = <><span>{label}</span><b className={tone}>{value ?? '—'}</b><small>{sub}</small></>;
  return href ? <a className="hm-num" href={href}>{inner}</a> : <div className="hm-num">{inner}</div>;
}

export default function Home({ me }) {
  const activate = useActivate();
  const dash = useLoad(() => rp('/dashboard'));
  const summary = useLoad(() => rp('/clients/summary').catch(() => null));
  const soon = useLoad(() => rp('/clients', { query: { filter: 'due_soon', pageSize: SHOW } }));
  const notices = useLoad(() => rp('/notifications', { query: { limit: 8 } }));
  const d = dash.data;
  const s = summary.data;
  const read = async (id) => { await rp(`/notifications/${id}/read`, { method: 'PATCH' }).catch(() => {}); notices.reload(); };
  const brand = useBrand(me.brand);
  const days = me.daysLeft > 0 ? ` (${me.daysLeft} ${me.daysLeft === 1 ? 'dia' : 'dias'})` : '';
  const side = s?.clients > 0 || Object.values(d?.platforms || {}).some((p) => p?.active > 0);
  return (
    <section className="page hm">
      <LoadError load={dash} />
      <header className="hm-top">
        <img src={logoSrc(brand) || arte} alt={brand?.name || 'DeltaTV'} />
        <div>
          <h1>Olá, {me.name.split(' ')[0]}</h1>
          <p className={me.state === 'grace' ? 'is-warn' : ''}>
            {STATE[me.state]?.[0]}, {me.plan === 'trial' ? 'teste' : 'plano'} até {date(me.endsAt)}{days}.
            {me.clientLimit != null && ` ${me.clients} de ${me.clientLimit} clientes do teste.`}
            {!me.canRenewSelf && ` Para renovar, peça a ${me.parent?.name || 'quem criou a sua revenda'}.`}
          </p>
        </div>
        <div className="btn-row">
          {me.canRenewSelf && <a className="btn" href="#/creditos">Renovar painel</a>}
          <button className="btn primary" type="button" onClick={() => activate()}><Icon name="plus" />Ativar dispositivo</button>
        </div>
      </header>

      <Channels />

      <div className={`card hm-nums${me.canBuyCredits ? ' is-six' : ''}`}>
        <Num label="TVs ligadas agora" value={d?.online} sub={d ? `de ${count(d.active, 'TV ativa', 'TVs ativas')}` : ''} tone={d?.online ? 'is-on' : ''} href="#/clientes" />
        <Num label="TVs usadas hoje" value={d?.accessesToday} sub="abriram o app" />
        <Num label="Clientes" value={d?.clients} sub="cadastrados" href="#/clientes" />
        <Num label="Receita por mês" value={s ? money(s.monthlyCents) : null} sub="soma dos seus clientes" href="#/clientes" />
        {me.canBuyCredits && <Num label="TVs ativas na rede" value={d?.activeTree} sub="com as suas revendas" href="#/revendas" />}
        {me.canBuyCredits && <Num label="Créditos" value={me.credits} sub="para revendas" href="#/creditos" />}
      </div>

      <div className={`hm-grid${side ? '' : ' is-one'}`}>
        <Today dash={dash} soon={soon} notices={notices.data?.data || []} onRead={read} onActivate={() => activate()} />
        {side && <div className="hm-col">{s?.clients > 0 && <Portfolio s={s} />}<Platforms platforms={d?.platforms} /></div>}
      </div>

      <section className="card hm-apps" aria-labelledby="apps-t">
        <div className="hm-apps-h"><div><h2 id="apps-t">Instalar o aplicativo</h2><p>Toque no aparelho do cliente para ver o passo a passo.</p></div><a className="btn small ghost" href="#/aplicativos">Ver todos</a></div>
        <DeviceGrid onPick={(id) => { window.location.hash = `#/aplicativos/${id}`; }} />
      </section>
    </section>
  );
}
