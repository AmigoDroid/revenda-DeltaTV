import { DueNotice } from './Vencimentos.jsx';
import { useEffect, useState } from 'react';
import { rp } from '../api.js';
import { day, money, whatsapp } from '../format.js';
import { Icon } from '../icons.jsx';
import { Empty, LoadError, Page, Pager, useLoad, useUi } from '../ui.jsx';
import { useDetails } from './details.jsx';
import { useActivate } from './activate.jsx';
import { useTvMenu } from './tvMenu.jsx';
import ClientRow from './ClientCard.jsx';
import { useMerge } from './MergeClients.jsx';
import { usePhotos } from '../photos.js';

/** Mesmo dia no mês seguinte (31/jan → 28/fev), a partir do vencimento ou de hoje. */
export function nextMonth(dueDate) {
  const today = new Date().toLocaleDateString('en-CA');
  const [y, m, d] = (dueDate && dueDate >= today ? dueDate : today).slice(0, 10).split('-').map(Number);
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(d, last))).toISOString().slice(0, 10);
}

/** Editar, +1 mês e excluir: usado pela lista e pela tela do cliente. */
export function useClientActions(done) {
  const { form, run } = useUi();
  const edit = async (c = {}) => {
    if (await form({
      title: c.clientId ? 'Editar cliente' : 'Cadastrar cliente',
      fields: [
        { name: 'name', label: 'Nome', value: c.name || '', required: true, maxLength: 120 },
        { name: 'mac', label: 'MAC', value: c.mac || '', required: true, readOnly: !!c.mac },
        { name: 'phone', label: 'WhatsApp', type: 'tel', value: c.phone || '', maxLength: 30 },
        { name: 'dueDate', label: 'Vencimento', type: 'date', value: c.dueDate?.slice(0, 10) || '' },
        { name: 'price', label: 'Valor mensal (R$)', type: 'number', min: 0, step: '0.01', value: c.priceCents != null ? (c.priceCents / 100).toFixed(2) : '' },
        { name: 'address', label: 'Endereço ou bairro (opcional)', value: c.address || '', maxLength: 300 },
        { name: 'notes', label: 'Observações (opcional)', value: c.notes || '', maxLength: 500, placeholder: 'Ex.: paga todo dia 10, TV da sala, indicado pelo João' },
      ],
      onSubmit: (v) => {
        const body = { name: v.name, phone: v.phone || null, dueDate: v.dueDate || null, priceCents: v.price === '' ? null : Math.round(Number(v.price) * 100),
          address: v.address || null, notes: v.notes || null };
        return c.clientId ? rp(`/clients/${c.clientId}`, { method: 'PATCH', body }) : rp('/clients', { method: 'POST', body: { ...body, mac: v.mac } });
      },
    })) done();
  };
  /** Só o nome: cadastro existente (PATCH) ou TV sem cadastro (cria o cadastro do MAC com o nome). */
  const rename = async (c) => {
    if (!c.clientId && !c.device?.id) return edit(c);
    if (await form({
      title: 'Editar nome', text: c.mac, submit: 'Salvar',
      fields: [{ name: 'name', label: 'Nome do cliente', value: c.clientId ? c.name || '' : '', required: true, maxLength: 120, placeholder: 'Ex.: João da Silva' }],
      onSubmit: (v) => c.clientId ? rp(`/clients/${c.clientId}`, { method: 'PATCH', body: { name: v.name.trim() } })
        : rp(`/devices/${c.device.id}/name`, { method: 'POST', body: { name: v.name.trim() } }),
    })) done();
  };
  const renew = async (c) => {
    const dueDate = nextMonth(c.dueDate);
    if (await run(() => rp(`/clients/${c.clientId}`, { method: 'PATCH', body: { dueDate } }), `Novo vencimento: ${day(dueDate)}.`)) done();
  };
  const remove = async (c) => {
    if (await form({
      title: 'Apagar cliente?', submit: 'Sim, apagar', cancel: 'Não', danger: true, text: `Vai apagar o cadastro de ${c.name} (${c.mac}). A TV continua ativada.`,
      onSubmit: () => rp(`/clients/${c.clientId}`, { method: 'DELETE' }),
    })) done();
  };
  return { edit, rename, renew, remove };
}

const Num = ({ label, value, sub, tone = '' }) => <div className="hm-num"><span>{label}</span><b className={tone}>{value}</b><small>{sub}</small></div>;

/** Clientes e TVs numa lista só: o cadastro do cliente e o aparelho (online, assistindo, ações) na mesma linha. */
const SUB_FILTER = { 'em-teste': 'trial', 'teste-acabou': 'trial_ended', vencidos: 'overdue', 'a-vencer': 'due_soon' };
const trialMessage = (c) => `Oi${c.name && !c.name.startsWith('Teste ') ? ` ${c.name.split(' ')[0]}` : ''}! Seu teste grátis acabou. Gostou? Posso liberar o acesso completo agora mesmo.`;

export default function Clients({ me, reload, sub }) {
  const appRenew = !!me?.appRenew?.enabled;
  const [filter, setFilter] = useState({ q: '', filter: SUB_FILTER[sub] || 'all', online: '', showRemoved: '', page: 1 });
  useEffect(() => { if (SUB_FILTER[sub]) setFilter((f) => ({ ...f, filter: SUB_FILTER[sub], page: 1 })); }, [sub]);
  const list = useLoad(() => rp('/clients', { query: { ...filter, pageSize: 25 } }), [filter]);
  const summary = useLoad(() => rp('/clients/summary').catch(() => null), [filter]);
  const trials = summary.data?.trials;
  // TV ligou/desligou (tempo real): atualiza a bolinha "online" e o resumo sem recarregar a tela toda
  useEffect(() => {
    const live = () => { list.reload(); summary.reload(); };
    window.addEventListener('tv-presence', live);
    return () => window.removeEventListener('tv-presence', live);
  }, [list.reload, summary.reload]); // eslint-disable-line react-hooks/exhaustive-deps
  const done = () => { list.reload(); summary.reload(); reload(); };
  const details = useDetails();
  const activate = useActivate();
  const merge = useMerge();
  const set = (patch) => setFilter({ ...filter, ...patch, page: 1 });

  const [sel, setSel] = useState(() => new Map());
  const { edit, renew, convert, migrateDns, chargeOnTv, items, tvButtons, deviceRow } = useTvMenu(done, { onRemoved: (c) => setSel((m) => { const n = new Map(m); n.delete(c.mac); return n; }) });
  const { form, run, toast } = useUi();
  const rows = list.data?.data || [];
  const photoOf = usePhotos(rows);
  const toggleSel = (c) => setSel((m) => { const n = new Map(m); if (n.has(c.mac)) n.delete(c.mac); else n.set(c.mac, c); return n; });
  const pageSelectable = rows.filter((c) => c.clientId);
  const allOnPage = pageSelectable.length > 0 && pageSelectable.every((c) => sel.has(c.mac));
  const togglePage = () => setSel((m) => { const n = new Map(m); pageSelectable.forEach((c) => (allOnPage ? n.delete(c.mac) : n.set(c.mac, c))); return n; });

  // Renovação em massa: +1 mês para cada cliente marcado (a partir do vencimento, ou de hoje se já venceu).
  const renewMany = async (targets) => {
    if (!targets.length) { toast('Marque ao menos um cliente.', 'bad'); return; }
    if (!await form({
      title: `Renovar ${targets.length} cliente(s)`, submit: 'Renovar +1 mês', text: 'Cada cliente ganha +1 mês a partir do vencimento atual (ou de hoje, se já venceu).', fields: [],
      onSubmit: async () => {
        let fail = 0;
        for (let i = 0; i < targets.length; i += 4) {
          const res = await Promise.allSettled(targets.slice(i, i + 4).map((c) => rp(`/clients/${c.clientId}`, { method: 'PATCH', body: { dueDate: nextMonth(c.dueDate) } })));
          fail += res.filter((r) => r.status === 'rejected').length;
        }
        if (fail) throw new Error(`${fail} cliente(s) não puderam ser renovados.`);
      },
    })) { done(); return; }
    toast(`${targets.length} cliente(s) renovados.`);
    setSel(new Map()); done();
  };
  const marked = [...sel.values()].filter((c) => c.clientId);
  const s = summary.data;
  const tabs = [['all', 'Todos'], ['overdue', 'Vencidos', s?.overdue], ['due_soon', `Vencem em ${s?.dueSoonDays || 7} dias`, s?.dueSoon], ['trial', 'Em teste', trials?.active], ['trial_ended', 'Teste acabou', trials?.ended]];
  const inTabs = tabs.some(([k]) => k === filter.filter);
  const extra = (inTabs ? 0 : 1) + (filter.online ? 1 : 0) + (filter.showRemoved ? 1 : 0);
  const [more, setMore] = useState(false);

  return (
    <Page title="Clientes e TVs" sub="Cadastro do cliente, vencimento e as TVs dele no mesmo lugar."
      actions={<div className="btn-row">
        <button type="button" className="btn" onClick={merge.suggestions} title="Cliente com várias TVs em cadastros separados"><Icon name="users" />Juntar cadastros</button>
        <button type="button" className="btn primary" onClick={() => activate()}><Icon name="plus" />Ativar TV e cadastrar cliente</button>
      </div>}>
      <DueNotice />
      {s && (
        <div className="card hm-nums">
          <Num label="TVs ligadas agora" value={s.online ?? '—'} sub={s.tvs != null ? `de ${s.tvs} ${s.tvs === 1 ? 'TV ativa' : 'TVs ativas'}` : ''} tone={s.online ? 'is-on' : ''} />
          <Num label="Clientes" value={s.clients} sub="cadastrados" />
          <Num label="Receita por mês" value={money(s.monthlyCents)} sub="soma dos seus clientes" />
          {trials?.month > 0 ? <Num label="Testes que viraram clientes" value={`${trials.convertedMonth} de ${trials.month}`} sub="neste mês" /> : <Num label="Em teste grátis" value={trials?.active || 0} sub="agora" />}
        </div>
      )}
      <LoadError load={list} />
      <div className="pr-shell cr">
        <div className="pr-bar">
          <div className="trial-strip pc-chips" role="group" aria-label="Situação">
            {tabs.map(([k, label, n]) => <button key={k} type="button" aria-pressed={filter.filter === k} className={`trial-chip${k === 'overdue' && n ? ' is-expired' : k === 'due_soon' && n ? ' is-soon' : ''}${filter.filter === k ? ' on' : ''}`} onClick={() => set({ filter: k })}>{label}{n != null && <> <b>{n}</b></>}</button>)}
          </div>
          <div className="pc-search">
            <span className="control"><Icon name="search" /><input type="search" placeholder="Nome, MAC ou telefone" aria-label="Buscar cliente ou TV" value={filter.q} maxLength={60} onChange={(e) => set({ q: e.target.value })} /></span>
            <button type="button" className={`btn cr-more${extra ? ' is-soft' : ''}`} aria-expanded={more || extra > 0} aria-label={extra ? `Filtros, ${extra} em uso` : 'Filtros'} onClick={() => setMore(!more)}><Icon name="sliders-horizontal" className="icon--sm" /><span>Filtros{extra ? ` (${extra})` : ''}</span></button>
          </div>
        </div>
        {(more || extra > 0) && (
          <div className="cr-filters">
            <select aria-label="Cadastro" value={inTabs ? '' : filter.filter} onChange={(e) => set({ filter: e.target.value || 'all' })}>
              <option value="">Qualquer cadastro</option><option value="no_due">Sem vencimento</option><option value="unregistered">TV ativa sem cadastro</option>
            </select>
            <select aria-label="Conexão" value={filter.online} onChange={(e) => set({ online: e.target.value })}>
              <option value="">Online e offline</option><option value="true">Só online</option><option value="false">Só offline</option>
            </select>
            <select aria-label="Removidos" value={filter.showRemoved} onChange={(e) => set({ showRemoved: e.target.value })}>
              <option value="">Sem TVs removidas</option><option value="true">Incluir TVs removidas</option>
            </select>
            {extra > 0 && <button type="button" className="cl-link" onClick={() => { setMore(false); set({ online: '', showRemoved: '', ...(inTabs ? {} : { filter: 'all' }) }); }}>Limpar filtros</button>}
          </div>
        )}
        {sel.size > 0 && (
          <div className="cr-bulk" role="status">
            <b>{sel.size === 1 ? '1 cliente marcado' : `${sel.size} clientes marcados`}</b>
            <button type="button" className="btn small primary" onClick={() => renewMany([...sel.values()])}><Icon name="history" className="icon--sm" />Renovar +1 mês</button>
            {marked.length >= 2 && <button type="button" className="btn small" onClick={() => merge.selected(marked)}>Juntar em 1 cliente</button>}
            <button type="button" className="cl-link" onClick={() => setSel(new Map())}>Limpar seleção</button>
          </div>
        )}
        {rows.length > 0 && (
          <div className="pr-cols">
            <label>{pageSelectable.length > 0 && <input type="checkbox" className="cl-check" aria-label="Marcar todos desta página" checked={allOnPage} onChange={togglePage} />}<span className="cr-wide">Cliente</span><span className="cr-slim">Marcar todos desta página</span></label>
            <span>Vencimento</span><span>Valor</span><span>TVs</span><span className="cr-total">{list.data?.meta?.total != null ? `${list.data.meta.total} no total` : ''}</span>
          </div>
        )}
        {list.loading && !rows.length
          ? <div className="cr-skel" aria-busy="true">{[0, 1, 2, 3].map((i) => <span key={i} className="skeleton" />)}</div>
          : !rows.length ? !list.error && (filter.q || filter.filter !== 'all' || extra
            ? <Empty icon="search-x" title="Nenhum cliente encontrado" text="Mude a busca ou os filtros." />
            : <Empty icon="users" title="Nenhum cliente por aqui" text='Use "Ativar TV e cadastrar cliente" para começar.' />)
            : rows.map((c) => (
              <ClientRow key={c.mac} c={c} photo={photoOf(c.clientId)} latest={list.data?.latestVersions} selected={sel.has(c.mac)} onSelect={() => toggleSel(c)}
                actions={items(c)} tvButtons={tvButtons(c)} onOpen={() => details.record({ mac: c.mac, deviceId: c.device?.id, title: c.name || c.mac, kicker: 'Cliente e TV' })}
                onRenew={() => renew(c)} onCharge={appRenew && c.clientId && (c.device || c.devices?.some((t) => t.device)) ? () => chargeOnTv(c) : null}
                onConvert={c.isTrial && c.clientId ? () => convert(c) : null} waText={c.isTrial ? trialMessage(c) : ''} onEdit={() => edit(c)} onActivate={() => activate(c.mac, c)}
                onMigrate={c.device?.status === 'active' ? () => migrateDns(c) : null}
                onAddDevice={c.clientId ? () => activate('', null, c) : null} deviceRow={(t) => deviceRow(c, t)} />
            ))}
      </div>
      <Pager meta={list.data?.meta} onPage={(page) => setFilter({ ...filter, page })} />
    </Page>
  );
}
