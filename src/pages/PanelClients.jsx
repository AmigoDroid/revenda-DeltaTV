import { applyDates } from './Vencimentos.jsx';
import { useEffect, useId, useState } from 'react';
import { rp } from '../api.js';
import { money, whatsapp } from '../format.js';
import { Icon } from '../icons.jsx';
import { Badge, Callout, CopyButton, Empty, Field, LoadError, Page, RowActions, Tabs, copyText, notifyChanged, useLoad, useUi } from '../ui.jsx';
import { NewPanelClient } from './activate.jsx';
import { hueOf, initials, TvLine } from './ClientCard.jsx';
import { useDetails } from './details.jsx';
import PanelIcon, { iconOf } from './PanelIcon.jsx';
import { useTvMenu } from './tvMenu.jsx';
import { PanelStats, rememberStats } from './PanelStats.jsx';

const br = (d) => (d ? d.split('-').reverse().join('/') : 'sem data');
const plain = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const PERIODS = [[1, '1 mês'], [2, '2 meses'], [3, '3 meses'], [6, '6 meses'], [12, '12 meses']];
const PAGE = 40;
const toneOf = (c) => (c.expired ? 'alert' : c.daysToExpire == null ? 'muted' : c.daysToExpire <= 7 ? 'warn' : 'ok');
/** O prazo como frase, com o número em destaque: "Faltam 22 dias", "Venceu há 5 dias". */
function Left({ c }) {
  const d = c.daysToExpire;
  if (c.expired) return d < 0 ? <>Venceu há <b>{-d}</b> {d === -1 ? 'dia' : 'dias'}</> : 'Venceu hoje';
  return d <= 1 ? 'Falta menos de 1 dia' : <>Faltam <b>{d}</b> dias</>;
}
const FILTERS = {
  all: ['Todos', () => true],
  soon: ['Vencem em 7 dias', (c) => !c.expired && c.daysToExpire != null && c.daysToExpire <= 7],
  expired: ['Vencidos', (c) => c.expired],
  noTv: ['Sem TV', (c) => !c.tvs.length],
};

/**
 * Clientes de um painel IPTV, cruzados com as TVs do Revenda Pro. `caps` (do servidor) diz o que aquele tipo de painel permite; o resto nem aparece.
 * `panel.ask`: quem responde no lugar do servidor (Sigma, lido por esta página: sigma-panel.js). `history` e `actions`: aba e botões só daquele painel.
 */
export default function PanelClients({ panel, me, history = null, actions = null }) {
  const ask = panel.ask || rp;
  const { form, toast, openDrawer } = useUi();
  const [shown, setShown] = useState(PAGE);
  const [tab, setTab] = useState('live');
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');
  const load = useLoad(() => ask(`/panels/${panel.id}/clients`), [panel.id], { live: false }); // cada leitura entra no painel IPTV: só ao abrir, ao agir ou em Atualizar
  // TVs do DeltaTV com o usuário da lista de cada uma: só dados daqui, então atualiza em tempo real sem entrar no painel IPTV.
  const tvLoad = useLoad(() => ask(`/panels/${panel.id}/tvs`), [panel.id]);
  useEffect(() => { window.addEventListener('tv-presence', tvLoad.reload); return () => window.removeEventListener('tv-presence', tvLoad.reload); }, [tvLoad.reload]);
  useEffect(() => { if (!panel.ask) return undefined; window.addEventListener('sigma-paid', load.reload); return () => window.removeEventListener('sigma-paid', load.reload); }, [panel.ask, load.reload]);
  const tv = useTvMenu(notifyChanged);
  const details = useDetails();
  useEffect(() => { if (load.data?.account) rememberStats(panel.id, { ...load.data.account, clients: load.data.clients.length }); }, [load.data, panel.id]);
  if (load.error && !load.data) return <LoadError load={load} />;
  if (!load.data) return <div className="cl-list" aria-busy="true" aria-label="Buscando no painel">{[1, 2, 3].map((i) => <div key={i} className="cl-card cl-skel"><span className="skeleton" /><span className="skeleton" /><span className="skeleton" /></div>)}</div>;
  const { trash, caps, account, options } = load.data;
  const byUser = tvLoad.data && tvLoad.data.tvs.reduce((m, r) => m.set(r.username, [...(m.get(r.username) || []), r]), new Map());
  const clients = !byUser ? load.data.clients : load.data.clients.map((c) => ({ ...c, tvs: (byUser.get(c.username) || []).map((row) => ({ mac: row.mac, clientId: row.clientId, client: row.name, dueDate: row.dueDate, row })) }));
  const match = (c) => !q.trim() || plain(`${c.name} ${c.username} ${c.phone} ${c.tvs.map((t) => t.mac).join(' ')}`).includes(plain(q.trim()));
  // Os mesmos menus de "Clientes e TVs". Numa ficha com várias TVs, cobrar e editar valem para a ficha inteira.
  const tvRow = (r) => {
    const t = r.devices?.find((x) => x.mac === r.mac); const card = r.clientId ? { ...r, clientId: r.groupId || r.clientId } : r;
    const own = t ? tv.deviceRow(r, t) : { buttons: tv.tvButtons(r), items: tv.items(r) };
    return { buttons: [me?.appRenew?.enabled && r.clientId && r.device?.status === 'active' && { label: 'Cobrar na TV', icon: 'qr-code', title: 'A TV do cliente abre o QR do Pix', onClick: () => tv.chargeOnTv(card) }, ...own.buttons].filter(Boolean),
      items: [{ label: 'Ver detalhes', onClick: () => details.record({ mac: r.mac, deviceId: r.device?.id, title: r.name || r.mac, kicker: 'Cliente e TV' }) },
        r.isTrial && r.clientId && { label: 'Virou cliente', onClick: () => tv.convert(card) }, t && { label: 'Editar cliente', onClick: () => tv.edit(card) },
        // Aqui também existe o cliente do painel IPTV: deixa claro o que é apagado.
        ...own.items.map((i) => (i.label === 'Excluir' ? { ...i, label: 'Excluir do DeltaTV' } : i))] };
  };
  const rows = (tab === 'trash' && caps.trash ? trash || [] : clients.filter(FILTERS[filter][1])).filter(match);

  const base = `/panels/${panel.id}/clients`;
  const packages = [...new Set([...(options?.packages || []), ...clients.map((c) => c.package).filter(Boolean)])].sort();
  const vods = options?.vods || [];
  const cardField = (c) => (c.tvs.some((t) => t.clientId) ? [{ name: 'card', label: 'Vencimento na ficha do DeltaTV', value: 'yes', options: [['yes', 'Atualizar junto'], ['no', 'Não mexer na ficha']] }] : []);
  const done = (msg) => { toast(msg); load.reload(); notifyChanged(); };

  const create = () => openDrawer({ kicker: 'Criar no painel', title: 'Novo cliente', meta: panel.name, body: ({ close }) => <NewPanelClient panel={panel} caps={caps} close={close} onCreated={load.reload} /> });

  const renew = async (c, again = '') => {
    let r; let packs = null; let warn = '';
    if (caps.period === 'package') {
      try { packs = (await ask(`/panels/${panel.id}/packages`)).packages.filter((p) => p.months && (!p.serverId || p.serverId === c.serverId)); } catch (ex) { toast(ex.message, 'bad'); return; }
      if (!packs.length) { toast('Não há pacote pago, com período em meses, para este cliente.', 'bad'); return; }
    }
    if (!packs && !caps.months.length) { toast('Informe os IDs dos pacotes em Painéis → Editar e testar.', 'bad'); return; }
    if (await form({
      title: `Renovar ${c.name || c.username}${again ? ' de novo?' : ''}`, submit: again ? 'Sim, renovar de novo' : 'Renovar', danger: !!again,
      text: `${again ? `${again} ` : ''}${c.trial ? 'Este cliente é teste e vira oficial. ' : ''}${c.expired || c.trial ? 'O período conta a partir de hoje.' : `O período soma ao vencimento atual (${br(c.until)}).`} Renova de verdade no painel IPTV.${caps.spends && c.screens > 1 ? ` São ${c.screens} telas: o painel pode cobrar mais créditos.` : ''}`,
      fields: [packs
        ? { name: 'pack', label: 'Pacote', value: (packs.find((p) => p.id === c.packageId) || packs.find((p) => p.name === c.package) || packs[0]).id, options: packs.map((p) => [p.id, `${p.name} · ${p.months === 1 ? '1 mês' : `${p.months} meses`}${p.credits ? ` · ${p.credits} crédito${p.credits === 1 ? '' : 's'}` : ''}`]) }
        : { name: 'months', label: 'Período', value: caps.months[0], options: PERIODS.filter(([m]) => caps.months.includes(m)) }, ...cardField(c)],
      onSubmit: async (v) => { const p = packs?.find((x) => x.id === v.pack); try { r = await ask(`${base}/renew`, { method: 'POST', body: { username: c.username, months: p ? p.months : Number(v.months), ...(p ? { packageId: p.id } : {}), ...(again ? { again: true } : {}), syncCard: v.card === 'yes', confirm: true } }); } catch (e) { if (e.code !== 'SIGMA_RENEW_AGAIN') throw e; warn = e.message; } },
    })) { if (warn) return void renew(c, warn); done(r.until ? `Renovado: vence em ${br(r.until)}.` : 'O painel confirmou a renovação, mas não informou a nova data. Confira uma vez no painel.'); }
  };

  const edit = async (c) => {
    let saved;
    // Painel com pacotes por servidor: só os do servidor deste cliente, escolhidos pelo ID.
    const own = options?.packs?.filter((p) => p.serverId === c.serverId);
    const packNow = own ? c.packageId : c.package;
    const packList = own ? [...(own.some((p) => p.id === c.packageId) ? [] : [[c.packageId, c.package || 'Pacote atual']]), ...own.map((p) => [p.id, p.months ? `${p.name} · ${p.months === 1 ? '1 mês' : `${p.months} meses`}` : p.name])] : packages.map((p) => [p, p]);
    if (await form({
      title: `Editar ${c.name || c.username}`, text: caps.spends ? 'Trocar o pacote ou aumentar as telas pode gastar crédito no painel.' : undefined,
      fields: [
        { name: 'name', label: 'Nome', value: c.name, required: true, minLength: 2, maxLength: 120 },
        { name: 'phone', label: 'WhatsApp', value: c.phone, type: 'tel', maxLength: 30 },
        { name: 'packageName', label: 'Pacote', value: packNow, options: packList },
        { name: 'connections', label: 'Telas', value: c.screens, type: 'number', min: 1, max: Math.max(options?.maxScreens || 10, c.screens), required: true },
        ...(vods.length > 1 ? [{ name: 'vodPackage', label: 'Filmes e séries', value: c.vod, options: [...(vods.some((v) => v.id === c.vod) ? [] : [[c.vod, c.vod || 'Não informado']]), ...vods.map((v) => [v.id, v.name])] }] : []),
        { name: 'until', label: 'Vencimento', value: c.until || '', type: 'date' },
        ...cardField(c),
        { name: 'price', label: 'Valor mensal (R$)', value: c.priceCents != null ? (c.priceCents / 100).toFixed(2) : '', type: 'number', min: 0, step: '0.01' },
        { name: 'notes', label: 'Observação', value: c.notes, maxLength: 500 },
      ].filter((f) => f.name === 'card' ? caps.edit.includes('until') : caps.edit.includes(f.name === 'price' ? 'priceCents' : f.name)),
      onSubmit: async (v) => {
        // Só o que mudou: o resto fica como está no painel.
        const patch = {}; const can = (k) => caps.edit.includes(k); const price = v.price === '' ? null : Math.round(Number(v.price) * 100);
        if (can('name') && v.name.trim() !== c.name.trim()) patch.name = v.name.trim();
        if (can('phone') && v.phone.trim() !== c.phone.trim()) patch.phone = v.phone.trim();
        if (can('packageName') && v.packageName !== packNow) patch.packageName = v.packageName;
        if (can('vodPackage') && v.vodPackage && v.vodPackage !== c.vod) patch.vodPackage = v.vodPackage;
        if (can('connections') && Number(v.connections) !== c.screens) patch.connections = Number(v.connections);
        if (can('until') && v.until && v.until !== c.until) patch.until = v.until;
        if (can('priceCents') && (price || 0) !== (c.priceCents || 0)) patch.priceCents = price || 0;
        if (can('notes') && v.notes.trim() !== c.notes.trim()) patch.notes = v.notes.trim();
        if (!Object.keys(patch).length) throw new Error('Você não mudou nada.');
        saved = await ask(base, { method: 'PATCH', body: { panelClientId: c.id, username: c.username, patch, syncCard: v.card === 'yes' } });
      },
    })) { done('Cliente atualizado no painel.'); if (saved.warning) toast(saved.warning, 'bad'); }
  };

  const courtesy = async (c) => {
    let r;
    if (await form({
      title: `Dias de cortesia para ${c.name || c.username}`, submit: 'Dar os dias',
      text: `Soma dias grátis ao vencimento${c.until ? ` (${br(c.until)})` : ''} no painel IPTV. Não dá para desfazer por aqui.`,
      fields: [{ name: 'days', label: 'Quantos dias', type: 'number', value: 1, min: 1, max: 365, required: true }, ...cardField(c)],
      onSubmit: async (v) => { r = await ask(`${base}/courtesy`, { method: 'POST', body: { panelClientId: c.id, username: c.username, days: Number(v.days), syncCard: v.card === 'yes', confirm: true } }); },
    })) done(`Pronto: vence em ${br(r.until)}.`);
  };
  const resync = async (c) => {
    if (await form({
      title: `Sincronizar ${c.name || c.username}?`, submit: 'Sincronizar', text: 'Use quando o cliente está certo no painel, mas a lista não abre. O painel manda o cadastro de novo para o servidor. O vencimento não muda.',
      onSubmit: () => ask(`${base}/resync`, { method: 'POST', body: { panelClientId: c.id, username: c.username } }),
    })) toast('Cadastro enviado de novo ao servidor.');
  };

  const access = (c) => openDrawer({ kicker: 'Acesso do cliente', title: c.name || c.username, meta: panel.name, body: () => <Access ask={ask} base={base} c={c} dns={panel.dns} /> });
  const useDate = async (c) => {
    const cards = [...new Map(c.tvs.filter((t) => t.clientId && t.dueDate !== c.until).map((t) => [t.clientId, t])).values()];
    if (await form({
      title: 'Usar o vencimento do painel?', submit: 'Sim, atualizar a ficha', cancel: 'Não', text: `A ficha no DeltaTV passa de ${br(cards[0].dueDate)} para ${br(c.until)}. O painel IPTV não muda.`,
      onSubmit: async () => { const r = await applyDates(cards.map((t) => ({ clientId: t.clientId, de: t.dueDate || null, para: c.until })), true); const no = r.itens.find((x) => !x.ok); if (no) throw new Error(no.motivo); },
    })) done('Ficha atualizada.');
  };

  const activate = async (c) => {
    if (!panel.dns.length) { toast('Este painel ainda não tem DNS. Coloque um em Painéis.', 'bad'); return; }
    if (await form({
      title: `Ativar ${c.name || c.username} numa TV`, submit: 'Ativar',
      text: 'Abra o DeltaTV na TV: o MAC aparece na tela. A ficha do cliente é criada com o vencimento do painel.',
      fields: [{ name: 'mac', label: 'MAC da TV', required: true, placeholder: 'AA:BB:CC:DD:EE:FF' }, ...(panel.dns.length > 1 ? [{ name: 'dns', label: 'DNS', value: panel.dns[0].id, options: panel.dns.map((d) => [d.id, d.name]) }] : [])],
      onSubmit: async (v) => {
        const r = await ask('/mac/panel-activate', { method: 'POST', body: { mac: v.mac.trim(), panelId: panel.id, providerId: v.dns || panel.dns[0].id, panelClientId: c.id } });
        if (r.clientError) toast(`TV ativada, mas a ficha não foi salva: ${r.clientError}`, 'bad'); else toast(`TV ativada para ${r.name}.`);
      },
    })) { load.reload(); notifyChanged(); }
  };

  const erase = (c, purge) => ask(`${base}/${purge ? 'purge' : 'trash'}`, { method: 'POST', body: { panelClientId: c.id, username: c.username, confirm: true } });
  const confirmField = { name: 'check', label: 'Digite apagar para confirmar', required: true, autoComplete: 'off', autoCapitalize: 'none' };
  const mustType = (v) => { if (plain(v.check).trim() !== 'apagar') throw new Error('Digite a palavra apagar.'); };
  const emptyTrash = async () => {
    const n = trash.length;
    if (await form({
      title: 'Esvaziar a lixeira?', submit: n === 1 ? 'Apagar 1 cliente' : `Apagar ${n} clientes`, cancel: 'Não', danger: true,
      text: `${n === 1 ? 'O cliente da lixeira some' : `Os ${n} clientes da lixeira somem`} do painel IPTV e não dá para recuperar.`,
      fields: [confirmField],
      onSubmit: async (v) => { mustType(v); await ask(`${base}/empty-trash`, { method: 'POST', body: { ids: trash.map((c) => c.id), confirm: true } }); },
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

  const block = async (c) => {
    if (await form({
      title: c.blocked ? `Liberar ${c.name || c.username}?` : `Bloquear ${c.name || c.username}?`, submit: c.blocked ? 'Sim, liberar' : 'Sim, bloquear', cancel: 'Não', danger: !c.blocked,
      text: c.blocked ? 'O cliente volta a funcionar com o mesmo usuário e senha.' : 'O cliente para de funcionar até você liberar. Nada é apagado.',
      onSubmit: () => ask(`${base}/block`, { method: 'POST', body: { panelClientId: c.id, username: c.username, on: !c.blocked, confirm: true } }),
    })) done(c.blocked ? 'Cliente liberado.' : 'Cliente bloqueado.');
  };

  return (
    <div className="pc">
      <div className="pc-top">
        {caps.trash || history ? <Tabs tabs={[['live', `Clientes (${clients.length})`], ...(caps.trash ? [['trash', `Lixeira${trash ? ` (${trash.length})` : ''}`]] : []), ...(history ? [['history', 'Histórico']] : [])]} value={tab} onChange={(k) => { setTab(k); setShown(PAGE); }} /> : <b>{clients.length} cliente{clients.length === 1 ? '' : 's'}</b>}
        <div className="pc-new">{actions}{caps.create && <button type="button" className="btn primary" onClick={create}><Icon name="user-plus" />Novo cliente</button>}</div>
      </div>
      {account && <PanelStats stats={{ ...account, clients: account.perClient > 0 ? clients.length : null }} />}
      {load.data.missing > 0 && <Callout tone="danger" icon="circle-alert">Faltaram {load.data.missing} cliente{load.data.missing === 1 ? '' : 's'} nesta leitura. Toque em Atualizar.</Callout>}
      {tab === 'history' ? history : <>
      {caps.source === 'local' && <Callout>Este tipo de painel não informa a lista de clientes. Aqui aparecem os que têm TV ativa nos DNS dele.</Callout>}
      {tab === 'trash' && <Callout>{trash ? 'O painel guarda aqui os clientes apagados. Para renovar um deles, restaure antes no painel.' : 'Não consegui ler a lixeira do painel agora.'}</Callout>}
      <div className={tab === 'live' ? 'pr-shell' : 'pc'}>
      <div className="pr-bar">
      {tab === 'live' && <div className="trial-strip pc-chips">
        {Object.entries(FILTERS).filter(([k]) => k !== 'noTv' || caps.source === 'panel').map(([k, [label, fn]]) => <button key={k} type="button" aria-pressed={filter === k} className={`trial-chip is-${k}${filter === k ? ' on' : ''}`} onClick={() => { setFilter(k); setShown(PAGE); }}>{label} <b>{clients.filter(fn).length}</b></button>)}
      </div>}
      <div className="pc-search">
        <span className="control"><Icon name="search" /><input type="search" aria-label="Buscar cliente do painel" placeholder="Nome, usuário, WhatsApp ou MAC" value={q} onChange={(e) => { setQ(e.target.value); setShown(PAGE); }} /></span>
        <button type="button" className="btn" onClick={load.reload}><Icon name="refresh-cw" className="icon--sm" /><span>Atualizar</span></button>
        {tab === 'trash' && trash?.length > 0 && <button type="button" className="btn danger" onClick={emptyTrash}><Icon name="trash-2" className="icon--sm" />Esvaziar lixeira ({trash.length})</button>}
      </div>
      </div>
      {load.error && <LoadError load={load} />}
      {tvLoad.error && <LoadError load={tvLoad} />}
      {!rows.length && <Empty title="Nenhum cliente aqui" text={tab === 'trash' ? 'A lixeira está vazia.' : clients.length ? 'Mude o filtro ou a busca.' : caps.source === 'local' && !panel.dns.length ? 'Coloque um DNS neste painel, em Painéis.' : 'Este painel ainda não tem clientes.'} />}
      <div className={tab === 'trash' ? 'cl-list' : 'pr-list'}>
        {tab === 'live' && rows.length > 0 && <div className="pr-cols" aria-hidden="true"><span>Cliente</span><span>Vencimento</span><span>Pacote</span><span>Telas</span><span>TVs no DeltaTV</span><span /></div>}
        {rows.slice(0, shown).map((c) => (tab === 'trash'
          ? <TrashItem key={c.id} c={c} onPurge={() => purgeIt(c)} />
          : <Item key={c.id} c={c} caps={caps} latest={tvLoad.data?.latestVersions} on={{ tvRow, card: tv.edit, renew, edit, courtesy, resync, access, activate, useDate, block, trash: trashIt, purge: purgeIt }} />))}
      </div>
      </div>
      {rows.length > shown && <button type="button" className="btn pc-more" onClick={() => setShown(shown + PAGE)}>Mostrar mais ({rows.length - shown})</button>}
      </>}
    </div>
  );
}

const Avatar = ({ c }) => <span className="cl-avatar" style={{ '--h': hueOf(c.name || c.username) }} aria-hidden="true">{initials(c.name || c.username)}{c.online > 0 && <i className="cl-dot on" />}</span>;
function UserCopy({ text }) {
  const { toast } = useUi();
  return <button type="button" className="cl-copy mono" title="Copiar usuário" onClick={async () => toast(await copyText(text) ? 'Usuário copiado.' : 'Não foi possível copiar.')}>{text}<Icon name="copy" className="icon--xs" /></button>;
}

/** Um cliente do painel: uma linha com o essencial; as TVs dele abrem logo abaixo, numa gaveta. */
function Item({ c, caps, latest, on }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const tone = toneOf(c);
  const name = c.name || 'Sem nome';
  const canEdit = caps.edit.length > 0;
  const wa = whatsapp(c.phone);
  const count = c.tvs.length;
  const onNow = c.tvs.filter((t) => t.row?.device?.online).length;
  const wrong = c.until && c.tvs.find((t) => t.clientId && t.dueDate !== c.until);
  const isOpen = open && count > 0;
  return (
    <article className={`pr tone-${tone}${isOpen ? ' is-open' : ''}`} aria-label={name}>
      <div className="pr-row">
        <div className="pr-id">
          <Avatar c={c} />
          <div className="pr-who">
            <div className="pr-name">
              {canEdit ? <button type="button" className="cl-name" onClick={() => on.edit(c)} title="Editar">{name}</button> : <b className="pc-tname">{name}</b>}
              {c.trial && <Badge tone="info">Teste</Badge>}
              {c.blocked && <Badge tone="bad">Bloqueado</Badge>}
              {c.unread && <Badge>Data da ficha</Badge>}
            </div>
            <div className="cl-contact"><span><Icon name="user" className="icon--xs" /><UserCopy text={c.username} /></span>{c.phone && <span><Icon name="phone" className="icon--xs" />{c.phone}</span>}</div>
          </div>
        </div>
        <div className="pr-c pr-due">
          {c.until ? <><span className="pr-n"><Left c={c} /></span><span className="pr-s">{c.expired ? 'Venceu em' : 'Vence em'} {br(c.until)}</span></> : <span className="pr-s">Sem data</span>}
        </div>
        <div className="pr-c pr-pack">
          <b className="pr-v">{c.package || 'Não informado'}</b>
          <span className="pr-s">{c.priceCents != null ? `${money(c.priceCents)}/mês` : c.server || 'Sem valor'}</span>
        </div>
        <div className="pr-c pr-scr">
          <b className="pr-v">{c.online == null ? c.screens : `${c.unread ? '—' : c.online} de ${c.screens}`}<span> tela{c.screens === 1 ? '' : 's'}</span></b>
          <span className={`pr-s${c.online > 0 && !c.unread ? ' is-on' : ''}`}>{c.online == null ? `contratada${c.screens === 1 ? '' : 's'}` : c.unread ? 'servidor não respondeu' : c.online > 0 ? 'em uso agora' : 'sem uso agora'}</span>
        </div>
        <div className="pr-c pr-tv">
          {count > 0 ? (
            <button type="button" className="pr-tvs" aria-expanded={isOpen} aria-controls={id} onClick={() => setOpen(!open)}>
              <Icon name="tv" className="icon--sm" />
              <span><b>{count === 1 ? '1 TV' : `${count} TVs`}</b><small className={onNow ? 'is-on' : ''}>{onNow ? `${onNow} ligada${onNow > 1 ? 's' : ''}` : 'desligada' + (count > 1 ? 's' : '')}</small></span>
              <Icon name="chevron-down" className="icon--sm pr-chev" />
            </button>
          ) : c.expired ? <span className="pr-s">Nenhuma TV</span>
            : <button type="button" className="pr-tvs is-empty" onClick={() => on.activate(c)}><Icon name="plus" className="icon--sm" /><span><b>Ativar TV</b></span></button>}
        </div>
        <div className="pr-act">
          <button type="button" className={`btn small${tone === 'ok' || tone === 'muted' ? '' : ' is-soft'}`} onClick={() => on.renew(c)}><Icon name="history" className="icon--sm" />Renovar</button>
          {wa && <a className="btn small icon-only pr-wa" href={wa} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp de ${name}`} title="WhatsApp"><Icon name="message-circle" className="icon--sm" /></a>}
          <RowActions label="Mais" compact items={[
            canEdit && { label: 'Editar', onClick: () => on.edit(c) },
            { label: 'Ver usuário e senha', onClick: () => on.access(c) },
            !c.expired && { label: count ? 'Ativar em mais uma TV' : 'Ativar numa TV', onClick: () => on.activate(c) },
            wrong && { label: 'Usar este vencimento na ficha', onClick: () => on.useDate(c) },
            caps.courtesy && { label: 'Dar dias de cortesia', onClick: () => on.courtesy(c) },
            caps.resync && { label: 'Sincronizar com o servidor', onClick: () => on.resync(c) },
            caps.block && { label: c.blocked ? 'Liberar' : 'Bloquear', danger: !c.blocked, onClick: () => on.block(c) },
            caps.trash && { label: 'Mover para a lixeira', danger: true, onClick: () => on.trash(c) },
            caps.purge && { label: 'Apagar de vez', danger: true, onClick: () => on.purge(c) },
          ]} />
        </div>
      </div>
      {wrong && <p className="pr-note is-warn"><Icon name="circle-alert" className="icon--xs" /><span>No DeltaTV, a ficha vence {br(wrong.dueDate)}. <button type="button" className="cl-link" onClick={() => on.useDate(c)}>Corrigir</button></span></p>}
      {c.notes && c.notes !== c.name && <p className="pr-note"><Icon name="pencil" className="icon--xs" />{c.notes}</p>}
      <section id={id} className="pr-body" aria-label={`TVs de ${name}`} hidden={!isOpen}>
        {isOpen && c.tvs.map((t) => (t.row
          ? <TvLine key={t.mac} t={t.row} latest={latest} row={on.tvRow(t.row)}>
              {t.clientId
                ? <><b>{t.client}</b><span>{t.dueDate ? `Ficha vence ${br(t.dueDate)}` : 'Ficha sem vencimento'}</span></>
                : <><span>Sem ficha no DeltaTV</span><button type="button" className="cl-link" onClick={() => on.card(t.row)}>Cadastrar</button></>}
            </TvLine>
          : <div key={t.mac} className="tvl mono">{t.mac}</div>))}
      </section>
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
function Access({ ask, base, c, dns }) {
  const load = useLoad(() => ask(`${base}/access`, { method: 'POST', body: { panelClientId: c.id, username: c.username } }), [c.id], { live: false });
  if (load.error) return <LoadError load={load} />;
  if (!load.data) return <p className="muted">Buscando no painel…</p>;
  const { username, password, dns: own } = load.data;
  const hosts = own ? [own] : dns.map((d) => d.baseUrl); // o painel pode dar um DNS para cada cliente
  return (
    <div className="pc-access">
      {[['Usuário', username], ['Senha', password], ...hosts.map((h) => ['DNS', h])].map(([k, v]) => <div key={v}><span>{k}</span><b className="mono">{v}</b><CopyButton text={v} label="" aria={`Copiar ${k}`} className="small ghost" /></div>)}
      <CopyButton text={`Usuário: ${username}\nSenha: ${password}${own ? `\nDNS: ${own}` : ''}`} label="Copiar acesso" className="primary" />
      <p className="muted">Mande só para o próprio cliente.</p>
    </div>
  );
}

/** Os painéis da revenda, com o endereço de cada DNS. */
export async function clientPanels() {
  const [iptv, providers] = await Promise.all([rp('/panels'), rp('/providers')]);
  const url = new Map(providers.data.map((p) => [p.id, p.baseUrl]));
  return iptv.panels.map((p) => ({ ...p, dns: p.dns.map((d) => ({ ...d, baseUrl: url.get(d.id) || '' })) }));
}

/** Clientes de um painel: cada painel tem o próprio item no menu lateral. */
export function PanelClientsPage({ sub, me }) {
  const load = useLoad(clientPanels, [], { live: false });
  const list = load.data || [];
  const panel = list.find((p) => p.id === sub) || list[0];
  return (
    <Page title={panel ? <span className="pi-title"><PanelIcon {...iconOf(panel)} size={40} />{panel.name}</span> : 'Clientes do painel'} sub={panel ? `Clientes do painel ${panel.label}, lidos na hora.` : 'Os clientes dos seus painéis IPTV.'}
      actions={panel && <a className="btn" href="#/paineis"><Icon name="settings" />Painéis</a>}>
      {load.error && <LoadError load={load} />}
      {load.data && !panel && <><Empty icon="layers" title="Nenhum painel por aqui" text="Adicione um painel IPTV para ver os clientes dele." /><a className="btn primary" href="#/paineis/novo-painel"><Icon name="plus" />Adicionar painel</a></>}
      {panel && <PanelClients key={panel.id} panel={panel} me={me} />}
    </Page>
  );
}
