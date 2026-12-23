import { useState } from 'react';
import { rp } from '../api.js';
import { Icon } from '../icons.jsx';
import { Badge, Callout, Empty, Field, LoadError, Page, Tabs, notifyChanged, useLoad, useUi } from '../ui.jsx';

const br = (d) => (d ? d.split('-').reverse().join('/') : 'sem data');
const plain = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const FILTERS = {
  all: ['Todos', () => true],
  soon: ['Vencem em 7 dias', (c) => !c.expired && c.daysToExpire != null && c.daysToExpire <= 7],
  expired: ['Vencidos', (c) => c.expired],
  noTv: ['Sem TV', (c) => !c.tvs.length],
};

/** Clientes do painel IPTV (Neey Imports), cruzados com as TVs do Revenda Pro. Daqui dá para ativar numa TV e apagar no painel. */
export default function PanelClients({ provider }) {
  const { form, toast } = useUi();
  const [tab, setTab] = useState('live');
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');
  const load = useLoad(() => rp(`/trial-generators/${provider.id}/panel-clients`), [provider.id], { live: false }); // cada leitura entra no painel IPTV: só ao abrir, ao agir ou em Atualizar
  if (load.error && !load.data) return <LoadError load={load} />;
  if (!load.data) return <p className="muted">Buscando no painel…</p>;
  const { clients, trash } = load.data;
  const match = (c) => !q.trim() || plain(`${c.name} ${c.username} ${c.phone}`).includes(plain(q.trim()));
  const rows = (tab === 'trash' ? trash || [] : clients.filter(FILTERS[filter][1])).filter(match);

  const activate = async (c) => {
    if (await form({
      title: `Ativar ${c.name || c.username} numa TV`, submit: 'Ativar',
      text: 'Abra o DeltaTV na TV: o MAC aparece na tela. A ficha do cliente é criada com o vencimento do painel.',
      fields: [{ name: 'mac', label: 'MAC da TV', required: true, placeholder: 'AA:BB:CC:DD:EE:FF' }],
      onSubmit: async (v) => {
        const r = await rp('/mac/panel-activate', { method: 'POST', body: { mac: v.mac.trim(), providerId: provider.id, panelClientId: c.id } });
        if (r.clientError) toast(`TV ativada, mas a ficha não foi salva: ${r.clientError}`, 'bad'); else toast(`TV ativada para ${r.name}.`);
      },
    })) { load.reload(); notifyChanged(); }
  };

  const erase = (c, purge) => rp(`/trial-generators/${provider.id}/panel-clients/${purge ? 'purge' : 'trash'}`, { method: 'POST', body: { panelClientId: c.id, username: c.username, confirm: true } });
  const confirmField = { name: 'check', label: 'Digite apagar para confirmar', required: true, autoComplete: 'off', autoCapitalize: 'none' };
  const mustType = (v) => { if (plain(v.check).trim() !== 'apagar') throw new Error('Digite a palavra apagar.'); };
  const emptyTrash = async () => {
    const n = trash.length;
    if (await form({
      title: 'Esvaziar a lixeira?', submit: n === 1 ? 'Apagar 1 cliente' : `Apagar ${n} clientes`, cancel: 'Não', danger: true,
      text: `${n === 1 ? 'O cliente da lixeira some' : `Os ${n} clientes da lixeira somem`} do painel IPTV e não dá para recuperar.`,
      fields: [confirmField],
      onSubmit: async (v) => { mustType(v); await rp(`/trial-generators/${provider.id}/panel-clients/empty-trash`, { method: 'POST', body: { ids: trash.map((c) => c.id), confirm: true } }); },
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
      <Tabs tabs={[['live', `Clientes (${clients.length})`], ['trash', `Lixeira${trash ? ` (${trash.length})` : ''}`]]} value={tab} onChange={setTab} />
      {tab === 'live' && <div className="trial-strip pc-chips">
        {Object.entries(FILTERS).map(([k, [label, fn]]) => <button key={k} type="button" aria-pressed={filter === k} className={`trial-chip${filter === k ? ' on' : ''}`} onClick={() => setFilter(k)}>{label} <b>{clients.filter(fn).length}</b></button>)}
      </div>}
      {tab === 'trash' && <Callout>{trash ? 'O painel guarda aqui os clientes apagados. Para renovar um deles, restaure antes no painel.' : 'Não consegui ler a lixeira do painel agora.'}</Callout>}
      {tab === 'trash' && trash?.length > 0 && <button type="button" className="btn danger pc-empty" onClick={emptyTrash}><Icon name="trash-2" className="icon--sm" />Esvaziar lixeira ({trash.length})</button>}
      <div className="pc-search">
        <span className="control"><Icon name="search" /><input type="search" aria-label="Buscar cliente do painel" placeholder="Nome, usuário ou WhatsApp" value={q} onChange={(e) => setQ(e.target.value)} /></span>
        <button type="button" className="btn" onClick={load.reload}><Icon name="refresh-cw" className="icon--sm" />Atualizar</button>
      </div>
      {!rows.length && <Empty title="Nenhum cliente aqui" text="Mude o filtro ou a busca." />}
      {rows.map((c) => (
        <article key={c.id} className="pc-row">
          <div className="pc-main">
            <b>{c.name || 'Sem nome'}</b>
            <span className="mono">{c.username}</span>
            <small>{c.package || 'Sem pacote'} · {c.screens} {c.screens === 1 ? 'tela' : 'telas'}{tab === 'trash' ? ` · some em ${c.daysLeft} dias` : ''}</small>
            {tab === 'live' && c.tvs.map((t) => (
              <small key={t.mac}><Icon name="tv" className="icon--sm" /> {t.client || 'TV sem ficha'} · {t.mac}{t.dueDate && c.until && t.dueDate !== c.until ? <em> · na ficha vence {br(t.dueDate)}</em> : ''}</small>
            ))}
          </div>
          <div className="pc-side">
            <Badge tone={c.expired ? 'bad' : c.daysToExpire <= 7 ? 'warn' : 'ok'}>{c.expired ? 'Venceu' : 'Vence'} {br(c.until)}</Badge>
            {c.trial && <Badge>Teste</Badge>}
            {c.online > 0 && <Badge tone="ok">{c.online} online</Badge>}
            {tab === 'live' && !c.expired && !c.tvs.length && <button type="button" className="btn small" onClick={() => activate(c)}>Ativar numa TV</button>}
            <button type="button" className="btn small ghost" onClick={() => (tab === 'trash' ? purgeIt(c) : trashIt(c))}><Icon name="trash-2" className="icon--sm" />{tab === 'trash' ? 'Apagar de vez' : 'Lixeira'}</button>
          </div>
        </article>
      ))}
    </div>
  );
}

/** DNS com o painel Neey Imports configurado. */
export async function neeyProviders() {
  const [providers, trial] = await Promise.all([rp('/providers'), rp('/trial-generators')]);
  const ids = new Set((trial.generators || []).filter((g) => g.renew?.type === 'neey').map((g) => g.providerId));
  return providers.data.filter((p) => ids.has(p.id));
}

/** Tela "Clientes Painel" do menu (só aparece no menu quando o painel Neey Imports está configurado em algum DNS). */
export function PanelClientsPage() {
  const load = useLoad(neeyProviders, [], { live: false });
  const [id, setId] = useState('');
  const list = load.data || [];
  const provider = list.find((p) => p.id === id) || list[0];
  return (
    <Page title="Clientes Painel" sub="Os clientes que estão no seu painel IPTV, lidos na hora.">
      {load.error && <LoadError load={load} />}
      {load.data && !provider && <><Empty icon="server" title="Painel não configurado" text="Configure o Neey Imports em DNS e códigos → Renovar no painel." /><a className="btn primary" href="#/codigos">Ir para DNS e códigos</a></>}
      {list.length > 1 && <div className="pc-dns"><Field label="Servidor" icon="server"><select value={provider.id} onChange={(e) => setId(e.target.value)}>{list.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field></div>}
      {provider && <PanelClients key={provider.id} provider={provider} />}
    </Page>
  );
}
