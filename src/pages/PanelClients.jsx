import { useState } from 'react';
import { rp } from '../api.js';
import { money, whatsapp } from '../format.js';
import { Icon } from '../icons.jsx';
import { Badge, Callout, CopyButton, Empty, Field, LoadError, Page, RowActions, Tabs, copyText, notifyChanged, useLoad, useUi } from '../ui.jsx';
import { NewPanelClient } from './activate.jsx';
import { hueOf, initials } from './ClientCard.jsx';

const br = (d) => (d ? d.split('-').reverse().join('/') : 'sem data');
const plain = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const PERIODS = [[1, '1 mês'], [2, '2 meses'], [3, '3 meses'], [6, '6 meses'], [12, '12 meses']];
const PAGE = 40;
const toneOf = (c) => (c.expired ? 'alert' : c.daysToExpire == null ? 'muted' : c.daysToExpire <= 7 ? 'warn' : 'ok');
const leftText = (c) => (c.until == null ? 'Sem vencimento' : c.expired ? (c.daysToExpire < 0 ? `Vencido há ${-c.daysToExpire} dia${c.daysToExpire === -1 ? '' : 's'}` : 'Venceu hoje') : c.daysToExpire <= 1 ? 'Vence em menos de 1 dia' : `Faltam ${c.daysToExpire} dias`);
const FILTERS = {
  all: ['Todos', () => true],
  soon: ['Vencem em 7 dias', (c) => !c.expired && c.daysToExpire != null && c.daysToExpire <= 7],
  expired: ['Vencidos', (c) => c.expired],
  noTv: ['Sem TV', (c) => !c.tvs.length],
};

/** Clientes do painel IPTV (Neey Imports), cruzados com as TVs do Revenda Pro. Criar, editar, renovar, ver o acesso, ativar numa TV e apagar. */
export default function PanelClients({ panel }) {
  const { form, toast, openDrawer } = useUi();
  const [shown, setShown] = useState(PAGE);
  const [tab, setTab] = useState('live');
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');
  const load = useLoad(() => rp(`/panels/${panel.id}/clients`), [panel.id], { live: false }); // cada leitura entra no painel IPTV: só ao abrir, ao agir ou em Atualizar
  if (load.error && !load.data) return <LoadError load={load} />;
  if (!load.data) return <div className="cl-list" aria-busy="true" aria-label="Buscando no painel">{[1, 2, 3].map((i) => <div key={i} className="cl-card cl-skel"><span className="skeleton" /><span className="skeleton" /><span className="skeleton" /></div>)}</div>;
  const { clients, trash } = load.data;
  const match = (c) => !q.trim() || plain(`${c.name} ${c.username} ${c.phone}`).includes(plain(q.trim()));
  const rows = (tab === 'trash' ? trash || [] : clients.filter(FILTERS[filter][1])).filter(match);

  const base = `/panels/${panel.id}/clients`;
  const packages = [...new Set(clients.map((c) => c.package).filter(Boolean))].sort();
  const cardField = (c) => (c.tvs.some((t) => t.clientId) ? [{ name: 'card', label: 'Vencimento na ficha do DeltaTV', value: 'yes', options: [['yes', 'Atualizar junto'], ['no', 'Não mexer na ficha']] }] : []);
  const done = (msg) => { toast(msg); load.reload(); notifyChanged(); };

  const create = () => openDrawer({ kicker: 'Clientes Painel', title: 'Novo cliente', meta: panel.name, body: ({ close }) => <NewPanelClient panel={panel} close={close} onCreated={load.reload} /> });

  const renew = async (c) => {
    let r;
    if (await form({
      title: `Renovar ${c.name || c.username}`, submit: 'Renovar',
      text: `${c.trial ? 'Este cliente é teste e vira oficial. ' : ''}${c.expired || c.trial ? 'O período conta a partir de hoje.' : `O período soma ao vencimento atual (${br(c.until)}).`} Renova de verdade no painel IPTV.`,
      fields: [{ name: 'months', label: 'Período', value: 1, options: PERIODS }, ...cardField(c)],
      onSubmit: async (v) => { r = await rp(`${base}/renew`, { method: 'POST', body: { username: c.username, months: Number(v.months), syncCard: v.card === 'yes', confirm: true } }); },
    })) done(`Renovado: vence em ${br(r.until)}.`);
  };

  const edit = async (c) => {
    if (await form({
      title: `Editar ${c.name || c.username}`,
      fields: [
        { name: 'name', label: 'Nome', value: c.name, required: true, minLength: 2, maxLength: 120 },
        { name: 'phone', label: 'WhatsApp', value: c.phone, type: 'tel', maxLength: 30 },
        { name: 'packageName', label: 'Pacote', value: c.package, options: packages.map((p) => [p, p]) },
        { name: 'connections', label: 'Telas', value: c.screens, type: 'number', min: 1, max: 10, required: true },
        { name: 'until', label: 'Vencimento', value: c.until || '', type: 'date' },
        ...cardField(c),
        { name: 'price', label: 'Valor mensal (R$)', value: c.priceCents != null ? (c.priceCents / 100).toFixed(2) : '', type: 'number', min: 0, step: '0.01' },
        { name: 'notes', label: 'Observação', value: c.notes, maxLength: 500 },
      ],
      onSubmit: async (v) => {
        // Só o que mudou: o resto fica como está no painel.
        const patch = {}; const price = v.price === '' ? null : Math.round(Number(v.price) * 100);
        if (v.name.trim() !== c.name.trim()) patch.name = v.name.trim();
        if (v.phone.trim() !== c.phone.trim()) patch.phone = v.phone.trim();
        if (v.packageName !== c.package) patch.packageName = v.packageName;
        if (Number(v.connections) !== c.screens) patch.connections = Number(v.connections);
        if (v.until && v.until !== c.until) patch.until = v.until;
        if ((price || 0) !== (c.priceCents || 0)) patch.priceCents = price || 0;
        if (v.notes.trim() !== c.notes.trim()) patch.notes = v.notes.trim();
        if (!Object.keys(patch).length) throw new Error('Você não mudou nada.');
        await rp(base, { method: 'PATCH', body: { panelClientId: c.id, username: c.username, patch, syncCard: v.card === 'yes' } });
      },
    })) done('Cliente atualizado no painel.');
  };

  const access = (c) => openDrawer({ kicker: 'Acesso do cliente', title: c.name || c.username, meta: panel.name, body: () => <Access base={base} c={c} dns={panel.dns} /> });
  const useDate = async (c) => {
    const cards = [...new Map(c.tvs.filter((t) => t.clientId && t.dueDate !== c.until).map((t) => [t.clientId, t])).values()];
    if (await form({
      title: 'Usar o vencimento do painel?', submit: 'Sim, atualizar a ficha', cancel: 'Não', text: `A ficha no DeltaTV passa de ${br(cards[0].dueDate)} para ${br(c.until)}. O painel IPTV não muda.`,
      onSubmit: async () => { for (const t of cards) await rp(`/clients/${t.clientId}`, { method: 'PATCH', body: { dueDate: c.until } }); },
    })) done('Ficha atualizada.');
  };

  const activate = async (c) => {
    if (!panel.dns.length) { toast('Este painel ainda não tem DNS. Coloque um em Painéis e DNS.', 'bad'); return; }
    if (await form({
      title: `Ativar ${c.name || c.username} numa TV`, submit: 'Ativar',
      text: 'Abra o DeltaTV na TV: o MAC aparece na tela. A ficha do cliente é criada com o vencimento do painel.',
      fields: [{ name: 'mac', label: 'MAC da TV', required: true, placeholder: 'AA:BB:CC:DD:EE:FF' }, ...(panel.dns.length > 1 ? [{ name: 'dns', label: 'DNS', value: panel.dns[0].id, options: panel.dns.map((d) => [d.id, d.name]) }] : [])],
      onSubmit: async (v) => {
        const r = await rp('/mac/panel-activate', { method: 'POST', body: { mac: v.mac.trim(), panelId: panel.id, providerId: v.dns || panel.dns[0].id, panelClientId: c.id } });
        if (r.clientError) toast(`TV ativada, mas a ficha não foi salva: ${r.clientError}`, 'bad'); else toast(`TV ativada para ${r.name}.`);
      },
    })) { load.reload(); notifyChanged(); }
  };

  const erase = (c, purge) => rp(`${base}/${purge ? 'purge' : 'trash'}`, { method: 'POST', body: { panelClientId: c.id, username: c.username, confirm: true } });
  const confirmField = { name: 'check', label: 'Digite apagar para confirmar', required: true, autoComplete: 'off', autoCapitalize: 'none' };
  const mustType = (v) => { if (plain(v.check).trim() !== 'apagar') throw new Error('Digite a palavra apagar.'); };
  const emptyTrash = async () => {
    const n = trash.length;
    if (await form({
      title: 'Esvaziar a lixeira?', submit: n === 1 ? 'Apagar 1 cliente' : `Apagar ${n} clientes`, cancel: 'Não', danger: true,
      text: `${n === 1 ? 'O cliente da lixeira some' : `Os ${n} clientes da lixeira somem`} do painel IPTV e não dá para recuperar.`,
      fields: [confirmField],
      onSubmit: async (v) => { mustType(v); await rp(`${base}/empty-trash`, { method: 'POST', body: { ids: trash.map((c) => c.id), confirm: true } }); },
    })) { toast('Lixeira esvaziada.'); load.reload(); }
  };
  const trashIt = async (c) => {
    if (await form({
      title: `Mover ${c.name || c.username} para a lixeira?`, submit: 'Sim, mover', cancel: 'Não', danger: true,
      text: `${c.expired ? '' : `Este cliente ainda está em dia (vence ${br(c.until)}). `}${c.tvs.length ? `${c.tvs.length} TV(s) dele devem parar de funcionar. ` : ''}O painel guarda na lixeira por 90 dias. A ficha no DeltaTV continua.`,
      onSubmit: () => erase(c, false),
    })) { toast('Cliente movido para a lixeira do painel.'); load.reload(); }
  };
  const purgeIt = async (c) => {
    if (await form({
      title: `Apagar ${c.name || c.username} de vez?`, submit: 'Apagar de vez', cancel: 'Não', danger: true,
      text: `${c.name || ''} (usuário ${c.username}) some do painel IPTV e não dá para recuperar.`,
      fields: [confirmField],
      onSubmit: (v) => { mustType(v); return erase(c, true); },
    })) { toast('Cliente apagado de vez.'); load.reload(); }
  };

  return (
    <div className="pc">
      <div className="pc-top">
        <Tabs tabs={[['live', `Clientes (${clients.length})`], ['trash', `Lixeira${trash ? ` (${trash.length})` : ''}`]]} value={tab} onChange={(k) => { setTab(k); setShown(PAGE); }} />
        <button type="button" className="btn primary" onClick={create}><Icon name="user-plus" />Novo cliente</button>
      </div>
      {tab === 'live' && <div className="trial-strip pc-chips">
        {Object.entries(FILTERS).map(([k, [label, fn]]) => <button key={k} type="button" aria-pressed={filter === k} className={`trial-chip${filter === k ? ' on' : ''}`} onClick={() => { setFilter(k); setShown(PAGE); }}>{label} <b>{clients.filter(fn).length}</b></button>)}
      </div>}
      {tab === 'trash' && <Callout>{trash ? 'O painel guarda aqui os clientes apagados. Para renovar um deles, restaure antes no painel.' : 'Não consegui ler a lixeira do painel agora.'}</Callout>}
      <div className="pc-search">
        <span className="control"><Icon name="search" /><input type="search" aria-label="Buscar cliente do painel" placeholder="Nome, usuário ou WhatsApp" value={q} onChange={(e) => { setQ(e.target.value); setShown(PAGE); }} /></span>
        <button type="button" className="btn" onClick={load.reload}><Icon name="refresh-cw" className="icon--sm" />Atualizar</button>
        {tab === 'trash' && trash?.length > 0 && <button type="button" className="btn danger" onClick={emptyTrash}><Icon name="trash-2" className="icon--sm" />Esvaziar lixeira ({trash.length})</button>}
      </div>
      {load.error && <LoadError load={load} />}
      {!rows.length && <Empty title="Nenhum cliente aqui" text={tab === 'trash' ? 'A lixeira está vazia.' : 'Mude o filtro ou a busca.'} />}
      <div className="cl-list">
        {rows.slice(0, shown).map((c) => (tab === 'trash'
          ? <TrashItem key={c.id} c={c} onPurge={() => purgeIt(c)} />
          : <Item key={c.id} c={c} on={{ renew, edit, access, activate, useDate, trash: trashIt }} />))}
      </div>
      {rows.length > shown && <button type="button" className="btn pc-more" onClick={() => setShown(shown + PAGE)}>Mostrar mais ({rows.length - shown})</button>}
    </div>
  );
}

const Avatar = ({ c }) => <span className="cl-avatar" style={{ '--h': hueOf(c.name || c.username) }} aria-hidden="true">{initials(c.name || c.username)}{c.online > 0 && <i className="cl-dot on" />}</span>;
function UserCopy({ text }) {
  const { toast } = useUi();
  return <button type="button" className="cl-copy mono" title="Copiar usuário" onClick={async () => toast(await copyText(text) ? 'Usuário copiado.' : 'Não foi possível copiar.')}>{text}<Icon name="copy" className="icon--xs" /></button>;
}

/** Um cliente do painel, no mesmo desenho dos cartões de "Clientes e TVs". */
function Item({ c, on }) {
  const tone = toneOf(c);
  const name = c.name || 'Sem nome';
  const wa = whatsapp(c.phone);
  const differs = c.until && c.tvs.some((t) => t.clientId && t.dueDate !== c.until);
  return (
    <article className={`cl-card pc-card tone-${tone}`} aria-label={name}>
      <header className="cl-head">
        <Avatar c={c} />
        <div className="cl-who">
          <button type="button" className="cl-name" onClick={() => on.edit(c)} title="Editar">{name}</button>
          <div className="cl-tags">
            <Badge tone={tone}>{leftText(c)}</Badge>
            {c.trial && <Badge tone="info">Teste</Badge>}
            {c.online > 0 && <Badge tone="ok">Assistindo agora</Badge>}
          </div>
          <div className="cl-contact"><span><Icon name="user" className="icon--xs" /><UserCopy text={c.username} /></span>{c.phone && <span><Icon name="phone" className="icon--xs" />{c.phone}</span>}</div>
        </div>
        <div className="cl-quick">
          <button type="button" className="btn small primary" onClick={() => on.renew(c)}><Icon name="history" className="icon--sm" />Renovar</button>
          <button type="button" className="btn small" onClick={() => on.edit(c)}><Icon name="pencil" className="icon--sm" />Editar</button>
          {wa && <a className="btn small" href={wa} target="_blank" rel="noopener noreferrer"><Icon name="message-circle" className="icon--sm" />WhatsApp</a>}
          <RowActions label="Mais" items={[
            { label: 'Ver usuário e senha', onClick: () => on.access(c) },
            !c.expired && { label: c.tvs.length ? 'Ativar em mais uma TV' : 'Ativar numa TV', onClick: () => on.activate(c) },
            differs && { label: 'Usar este vencimento na ficha', onClick: () => on.useDate(c) },
            { label: 'Mover para a lixeira', danger: true, onClick: () => on.trash(c) },
          ]} />
        </div>
      </header>
      <div className="cl-grid">
        <section className="cl-box">
          <span className="cl-k"><Icon name="calendar" className="icon--xs" />Vencimento</span>
          <b className="cl-v">{c.until ? br(c.until) : 'Sem data'}</b>
          <span className="cl-bar"><i style={{ width: `${c.expired ? 0 : Math.max(0, Math.min(100, ((c.daysToExpire || 0) / 30) * 100))}%` }} /></span>
        </section>
        <section className="cl-box">
          <span className="cl-k"><Icon name="package" className="icon--xs" />Pacote</span>
          <b className="cl-v">{c.package || '—'}</b>
          <span className="cl-s">{c.priceCents != null ? `${money(c.priceCents)}/mês` : 'Sem valor'}</span>
        </section>
        <section className="cl-box">
          <span className="cl-k"><Icon name="monitor" className="icon--xs" />Telas</span>
          <b className="cl-v">{c.online} <small>em uso de {c.screens}</small></b>
          <span className="pc-dots" aria-hidden="true">{Array.from({ length: Math.min(c.screens, 10) }, (_, i) => <i key={i} className={i < c.online ? 'on' : ''} />)}</span>
        </section>
        <section className="cl-box">
          <span className="cl-k"><Icon name="tv" className="icon--xs" />TV no DeltaTV</span>
          {c.tvs.length ? <><b className="cl-v">{c.tvs.length === 1 ? c.tvs[0].client || 'Sem ficha' : `${c.tvs.length} TVs`}</b>
            {c.tvs.slice(0, 3).map((t) => <span key={t.mac} className="cl-s mono">{t.mac}</span>)}
            {differs && <button type="button" className="cl-link pc-warn" onClick={() => on.useDate(c)}>Ficha vence {br(c.tvs.find((t) => t.clientId && t.dueDate !== c.until).dueDate)}. Corrigir</button>}</>
            : <><b className="cl-v muted">Nenhuma</b>{!c.expired && <button type="button" className="cl-link" onClick={() => on.activate(c)}>Ativar numa TV</button>}</>}
        </section>
      </div>
      {c.notes && <p className="cl-notes"><Icon name="pencil" className="icon--xs" />{c.notes}</p>}
    </article>
  );
}

const TrashItem = ({ c, onPurge }) => (
  <article className="cl-card pc-card pc-trash" aria-label={c.name || c.username}>
    <header className="cl-head">
      <Avatar c={c} />
      <div className="cl-who">
        <b className="pc-tname">{c.name || 'Sem nome'}</b>
        <div className="cl-tags"><Badge>Some em {c.daysLeft} dias</Badge>{c.trial && <Badge tone="info">Teste</Badge>}</div>
        <div className="cl-contact"><span className="mono">{c.username}</span><span>{c.package}</span><span>{c.expired ? 'Venceu' : 'Vence'} {br(c.until)}</span></div>
      </div>
      <div className="cl-quick"><button type="button" className="btn small ghost danger" onClick={onPurge}><Icon name="trash-2" className="icon--sm" />Apagar de vez</button></div>
    </header>
  </article>
);

/** Usuário e senha, buscados só quando a revenda abre esta gaveta. */
function Access({ base, c, dns }) {
  const load = useLoad(() => rp(`${base}/access`, { method: 'POST', body: { panelClientId: c.id, username: c.username } }), [c.id], { live: false });
  if (load.error) return <LoadError load={load} />;
  if (!load.data) return <p className="muted">Buscando no painel…</p>;
  const { username, password } = load.data;
  return (
    <div className="pc-access">
      {[['Usuário', username], ['Senha', password], ...dns.map((d) => ['DNS', d.baseUrl])].map(([k, v]) => <div key={v}><span>{k}</span><b className="mono">{v}</b><CopyButton text={v} label="" aria={`Copiar ${k}`} className="small ghost" /></div>)}
      <CopyButton text={`Usuário: ${username}\nSenha: ${password}`} label="Copiar usuário e senha" className="primary" />
      <p className="muted">Mande só para o próprio cliente.</p>
    </div>
  );
}

/** Painéis em que dá para gerenciar os clientes daqui (Neey Imports), com o endereço de cada DNS. */
export async function clientPanels() {
  const [iptv, providers] = await Promise.all([rp('/panels'), rp('/providers')]);
  const url = new Map(providers.data.map((p) => [p.id, p.baseUrl]));
  return iptv.panels.filter((p) => p.clients).map((p) => ({ ...p, dns: p.dns.map((d) => ({ ...d, baseUrl: url.get(d.id) || '' })) }));
}

/** Tela "Clientes Painel" do menu (só aparece no menu quando existe um painel Neey Imports). */
export function PanelClientsPage({ sub }) {
  const load = useLoad(clientPanels, [], { live: false });
  const list = load.data || [];
  const panel = list.find((p) => p.id === sub) || list[0];
  return (
    <Page title="Clientes Painel" sub="Os clientes que estão no seu painel IPTV, lidos na hora.">
      {load.error && <LoadError load={load} />}
      {load.data && !panel && <><Empty icon="layers" title="Nenhum painel por aqui" text="Adicione seu painel Neey Imports para ver os clientes dele." /><a className="btn primary" href="#/codigos/novo-painel"><Icon name="plus" />Adicionar painel</a></>}
      {list.length > 1 && <div className="pc-panels" role="group" aria-label="Painel">{list.map((p) => <a key={p.id} href={`#/clientes-painel/${p.id}`} aria-current={p.id === panel.id ? 'true' : undefined} className={p.id === panel.id ? 'is-on' : ''}><b>{p.name}</b><small>{p.dns.length} DNS</small></a>)}</div>}
      {panel && <PanelClients key={panel.id} panel={panel} />}
    </Page>
  );
}
