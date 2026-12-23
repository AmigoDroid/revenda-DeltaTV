import { useEffect, useState } from 'react';
import { rp } from '../api.js';
import { day, money, whatsapp } from '../format.js';
import { Icon } from '../icons.jsx';
import { Empty, LoadError, Page, Pager, RowActions, Stat, useLoad, useUi } from '../ui.jsx';
import { useDetails } from './details.jsx';
import { useActivate } from './activate.jsx';
import { useDeviceActions } from './Devices.jsx';
import TvCharge from './TvCharge.jsx';
import ClientCard from './ClientCard.jsx';
import { useMerge } from './MergeClients.jsx';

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

/** Clientes e TVs numa lista só: o cadastro do cliente e o aparelho (online, assistindo, ações) na mesma linha. */
const SUB_FILTER = { 'em-teste': 'trial', 'teste-acabou': 'trial_ended', vencidos: 'overdue' };
const trialMessage = (c) => `Oi${c.name && !c.name.startsWith('Teste ') ? ` ${c.name.split(' ')[0]}` : ''}! Seu teste grátis acabou. Gostou? Posso liberar o acesso completo agora mesmo.`;

export default function Clients({ me, reload, sub }) {
  const appRenew = !!me?.appRenew?.enabled;
  const { openDrawer } = useUi();
  const chargeOnTv = (c) => openDrawer({ kicker: 'Cobrar na TV', title: c.name || c.mac, meta: c.mac,
    body: ({ close }) => <TvCharge client={c} close={close} /> });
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
  const { edit, rename, renew } = useClientActions(done);
  const details = useDetails();
  const deviceActions = useDeviceActions(done);
  const activate = useActivate();
  const merge = useMerge();
  const set = (patch) => setFilter({ ...filter, ...patch, page: 1 });

  const [sel, setSel] = useState(() => new Map());
  const { form, run, toast } = useUi();
  const rows = list.data?.data || [];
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
  const bulkItems = [
    { label: `Renovar marcados (${sel.size})`, onClick: () => renewMany([...sel.values()]) },
    { label: 'Renovar todos desta página', onClick: () => renewMany(pageSelectable) },
    { label: 'Renovar todos os vencidos da página', onClick: () => renewMany(pageSelectable.filter((c) => c.daysLeft != null && c.daysLeft < 0)) },
    [...sel.values()].filter((c) => c.clientId).length >= 2 && { label: `Juntar marcados em 1 cliente (${[...sel.values()].filter((c) => c.clientId).length})`, onClick: () => merge.selected([...sel.values()].filter((c) => c.clientId)) },
    sel.size > 0 && { label: 'Limpar seleção', onClick: () => setSel(new Map()) },
  ];

  // Excluir: apaga a TV (lista + vínculo) e o cadastro do cliente de uma vez.
  const removeBoth = async (c) => {
    // cliente com várias TVs: apaga o cadastro e a lista/aparelho de cada uma
    const tvs = (c.devices?.length ? c.devices : [{ mac: c.mac, device: c.device }]).filter((t) => t.device);
    const reason = 'Excluído pelo painel da revenda';
    const many = c.devices?.length > 1;
    if (await form({
      title: 'Apagar?', submit: 'Sim, apagar', cancel: 'Não', danger: true,
      text: many
        ? `Vai apagar ${c.name} e as ${c.devices.length} TVs dele: o cliente${tvs.length ? ', as listas e os aparelhos' : ''}. Não dá para desfazer. Para tirar só uma TV, use o menu da TV.`
        : `Vai apagar ${c.name || 'o cadastro'} (${c.mac}): o cliente${tvs.length ? ', a lista da TV e o aparelho' : ''}. Não dá para desfazer.`,
      onSubmit: async () => {
        for (const t of tvs) {
          if (t.device.status !== 'revoked') { try { await rp(`/devices/${t.device.id}/remove-list`, { method: 'POST', body: { reason } }); } catch { /* lista já removida */ } }
          await rp(`/devices/${t.device.id}`, { method: 'DELETE', body: { confirmMac: t.mac, reason } });
        }
        if (c.clientId) await rp(`/clients/${c.clientId}`, { method: 'DELETE' });
      },
    })) { setSel((m) => { const n = new Map(m); n.delete(c.mac); return n; }); done(); }
  };

  // "Virou cliente": tira a etiqueta de teste, define vencimento e valor; se o painel deu usuário novo, abre "Trocar acesso".
  const convert = async (c) => {
    let newAccess = false;
    if (await form({
      title: `${c.name} virou cliente`, submit: 'Confirmar',
      text: 'O cliente sai da lista de testes e passa a ser cobrado normalmente.',
      fields: [
        { name: 'dueDate', label: 'Vencimento', type: 'date', value: nextMonth(null), required: true },
        { name: 'price', label: 'Valor mensal (R$)', type: 'number', min: 0, step: '0.01', value: c.priceCents != null ? (c.priceCents / 100).toFixed(2) : '' },
        { name: 'access', label: 'Acesso da TV', value: 'same', options: [['same', 'Continua o mesmo usuário (renovei no painel IPTV)'], ['new', 'Vou colocar usuário e senha novos']] },
      ],
      onSubmit: async (v) => {
        newAccess = v.access === 'new';
        await rp(`/clients/${c.clientId}/convert-trial`, { method: 'POST', body: { dueDate: v.dueDate, priceCents: v.price === '' ? null : Math.round(Number(v.price) * 100) } });
      },
    })) {
      toast(`${c.name} agora é cliente.`);
      done();
      if (newAccess) activate(c.mac, { ...c, isTrial: false });
    }
  };

  // Lista da TV: migrar para outro DNS (a TV aplica na hora). Usuário e senha: "Trocar acesso".
  const migrateDns = async (c) => {
    let info;
    try { info = await rp(`/devices/${c.device.id}/access`); } catch (e) { toast(e.message, 'bad'); return; }
    const others = info.providers.filter((p) => !p.current && p.active);
    if (!others.length) { toast('Você só tem um DNS ativo. Cadastre outro em Painéis e DNS.', 'bad'); return; }
    const STATE_LABEL = { healthy: 'online', slow: 'lento', down: 'fora do ar', unknown: 'sem medição' };
    let addToCode = false, force = false, result = null;
    if (await form({
      title: 'Migrar a TV de DNS', submit: 'Migrar agora',
      text: `${c.name || c.mac} está em “${info.providers.find((p) => p.current)?.name || '—'}”. A conta (usuário e senha) continua a mesma: o DNS de destino precisa ser do mesmo painel. Antes de mover, a conta é testada no destino.`,
      fields: [{ name: 'toId', label: 'Mover para', value: others[0].id, options: others.map((p) => [p.id, `${p.name} — ${STATE_LABEL[p.state] || p.state}${p.latencyMs ? ` (${p.latencyMs} ms)` : ''}`]) }],
      onSubmit: async (v) => {
        try { result = await rp(`/devices/${c.device.id}/migrate-dns`, { method: 'POST', body: { toId: v.toId, ...(addToCode ? { addToCode: true } : {}), ...(force ? { force: true } : {}) } }); }
        catch (e) {
          if (e.code === 'CODE_BLOCKS_DNS' && e.details?.canAddToCode && !addToCode) {
            addToCode = true;
            throw new Error(`${e.message} Clique em Migrar de novo para liberar “${e.details.dns}” para esta TV (o DNS entra no código ${e.details.code}, ou a TV ganha um código só desse DNS se o seu plano não permitir dois DNS por código).`);
          }
          if (/^DNS_(CREDENTIALS_REJECTED|UNREACHABLE)$/.test(e.code || '') && !force) { force = true; throw new Error(`${e.message} Para mover mesmo assim, clique em Migrar de novo.`); }
          throw e;
        }
      },
    })) { toast(result?.message || 'TV migrada.'); done(); }
  };

  const items = (c) => {
    const tv = c.device ? { id: c.device.id, mac: c.mac, status: c.device.status, clientName: c.name, platform: c.device.platform } : null;
    // o menu Ações fica mais limpo: atualizar catálogo, limpar cache e mensagem viraram botões com ícone no cartão
    const hide = new Set(['Editar nome', 'Desvincular', 'Excluir aparelho', 'Atualizar catálogo da TV', 'Limpar cache da TV', 'Enviar mensagem à TV', 'Resetar app da TV', 'Apagar lista da TV']);
    // Virou cliente, WhatsApp, +1 mês e Cobrar na TV já são botões no cartão: não repetem no menu
    return [
      tv && c.device.status === 'active' && { label: 'Migrar de DNS', onClick: () => migrateDns(c) },
      (c.clientId || tv) && { label: 'Editar nome', onClick: () => rename(c) },
      c.clientId ? { label: 'Editar cliente', onClick: () => edit(c) } : { label: 'Cadastrar cliente', onClick: () => edit(c) },
      !tv && { label: 'Ativar TV', onClick: () => activate(c.mac, c) },
      ...(tv ? deviceActions(tv).filter((i) => i && !hide.has(i.label)).map((i) => (i.label === 'Trocar acesso' || i.label === 'Ativar' ? { ...i, onClick: () => activate(c.mac, c) } : i)) : []),
      (c.clientId || tv) && { label: 'Excluir', danger: true, onClick: () => removeBoth(c) },
    ].filter(Boolean);
  };
  // Controle da TV em botões (com ícone) no cartão: as mesmas ações de antes, fora do menu.
  const tvButtons = (c) => {
    if (!c.device || c.device.status === 'revoked') return [];
    const tv = { id: c.device.id, mac: c.mac, status: c.device.status, clientName: c.name, platform: c.device.platform };
    const dev = Object.fromEntries(deviceActions(tv).filter(Boolean).map((i) => [i.label, i]));
    return [
      dev['Atualizar catálogo da TV'] && { label: 'Atualizar catálogo', icon: 'refresh-cw', title: 'A TV baixa de novo canais, filmes e séries', onClick: dev['Atualizar catálogo da TV'].onClick },
      dev['Enviar mensagem à TV'] && { label: 'Enviar mensagem', icon: 'megaphone', title: 'Aparece um aviso na tela da TV', onClick: dev['Enviar mensagem à TV'].onClick },
      dev['Limpar cache da TV'] && { label: 'Limpar cache', icon: 'layers', title: 'A TV apaga imagens e dados guardados e carrega de novo', onClick: dev['Limpar cache da TV'].onClick },
      dev['Resetar app da TV'] && { label: 'Resetar app', icon: 'zap', danger: true, title: 'Apaga os dados do app na TV (listas, sessões, favoritos e cache). Não apaga a lista do servidor.', onClick: dev['Resetar app da TV'].onClick },
      dev['Apagar lista da TV'] && { label: 'Apagar lista', icon: 'trash-2', danger: true, title: 'Apaga a lista desta revenda da TV (a TV é avisada na hora)', onClick: dev['Apagar lista da TV'].onClick },
    ].filter(Boolean);
  };
  // Cliente com várias TVs: cada aparelho tem os seus botões (catálogo, mensagem, cache…) e um menu próprio.
  const unlink = async (c, t) => {
    if (await form({ title: 'Tirar esta TV do cliente?', text: `A TV ${t.mac} continua ativada, mas deixa de fazer parte de ${c.name} e volta como "TV sem cadastro".`, submit: 'Tirar do cliente', danger: true })) {
      try { await rp(`/clients/${t.clientId}/unlink`, { method: 'POST' }); toast('TV tirada do cliente.'); done(); } catch (e) { toast(e.message, 'bad'); }
    }
  };
  const deviceRow = (c, t) => {
    const one = { ...c, mac: t.mac, device: t.device, tv: t.tv };
    const tvRow = t.device ? { id: t.device.id, mac: t.mac, status: t.device.status, clientName: c.name, platform: t.device.platform } : null;
    return {
      buttons: tvButtons(one),
      items: [
        { label: t.device ? 'Trocar acesso' : 'Ativar TV', onClick: () => activate(t.mac, one) },
        t.device?.status === 'active' && t.device.provider && { label: 'Migrar de DNS', onClick: () => migrateDns(one) },
        ...(tvRow ? deviceActions(tvRow).filter((i) => i && ['Bloquear', 'Desbloquear'].includes(i.label)) : []),
        { label: 'Tirar do cliente', danger: true, onClick: () => unlink(c, t) },
      ].filter(Boolean),
    };
  };
  return (
    <Page title="Clientes e TVs" sub="Cadastro do cliente, vencimento e as TVs dele no mesmo lugar."
      actions={<div className="btn-row">
        <button type="button" className="btn" onClick={merge.suggestions} title="Cliente com várias TVs em cadastros separados"><Icon name="users" />Juntar cadastros</button>
        <button type="button" className="btn primary" onClick={() => activate()}><Icon name="plus" />Ativar TV e cadastrar cliente</button>
      </div>}>
      {summary.data && (
        <div className="stats cl-stats">
          <Stat label="TVs ativas" value={summary.data.tvs ?? '—'} hint={summary.data.online != null ? `${summary.data.online} ligada(s) agora` : ''} />
          <Stat label="Clientes" value={summary.data.clients} hint={`${trials?.active || 0} em teste`} />
          <Stat label="Vencidos" value={summary.data.overdue} tone={summary.data.overdue ? 'danger' : 'neutral'} hint="Cobrar hoje" />
          <Stat label={`Vencem em ${summary.data.dueSoonDays || 7} dias`} value={summary.data.dueSoon} tone={summary.data.dueSoon ? 'warn' : 'neutral'} hint="Lembrar o cliente" />
          <Stat label="Receita mensal" value={money(summary.data.monthlyCents)} hint="Soma dos valores dos clientes" />
        </div>
      )}
      {trials && (trials.active > 0 || trials.ended > 0 || trials.month > 0) && (
        <div className="trial-strip" role="group" aria-label="Testes grátis">
          <button type="button" className={`trial-chip ${filter.filter === 'trial' ? 'on' : ''}`} onClick={() => set({ filter: 'trial' })}><b>{trials.active}</b> em teste agora</button>
          <button type="button" className={`trial-chip warn ${filter.filter === 'trial_ended' ? 'on' : ''}`} onClick={() => set({ filter: 'trial_ended' })}><b>{trials.ended}</b> teste{trials.ended === 1 ? '' : 's'} acabou — chamar</button>
          <span className="trial-chip static"><b>{trials.convertedMonth}</b> de {trials.month} teste{trials.month === 1 ? '' : 's'} do mês viraram clientes{trials.month ? ` (${Math.round((100 * trials.convertedMonth) / trials.month)}%)` : ''}</span>
        </div>
      )}
      <div className="filters">
        <label className="control search"><Icon name="search" /><input type="search" placeholder="Buscar por nome, MAC ou telefone" aria-label="Buscar cliente ou TV" value={filter.q} maxLength={60} onChange={(e) => set({ q: e.target.value })} /></label>
        <div className="filter-row">
          <select aria-label="Situação" value={filter.filter} onChange={(e) => set({ filter: e.target.value })}>
            <option value="all">Todos</option><option value="overdue">Vencidos</option><option value="due_soon">Vencem em 7 dias</option>
            <option value="no_due">Sem vencimento</option><option value="unregistered">TV ativa sem cadastro</option>
            <option value="trial">Em teste grátis</option><option value="trial_ended">Teste acabou</option>
          </select>
          <select aria-label="Conexão" value={filter.online} onChange={(e) => set({ online: e.target.value })}>
            <option value="">Online e offline</option><option value="true">Só online</option><option value="false">Só offline</option>
          </select>
          <select aria-label="Removidos" value={filter.showRemoved} onChange={(e) => set({ showRemoved: e.target.value })}>
            <option value="">Sem TVs removidas</option><option value="true">Incluir TVs removidas</option>
          </select>
        </div>
        <RowActions label="Renovar +1 mês" icon="history" items={bulkItems} />
        <b className="filters-total">{list.data?.meta?.total != null ? `${list.data.meta.total} no total` : ''}</b>
      </div>
      <LoadError load={list} />
      {list.loading && !rows.length
        ? <div className="cl-list">{[0, 1, 2].map((i) => <div key={i} className="cl-card cl-skel"><span className="skeleton" /><span className="skeleton" /><span className="skeleton" /></div>)}</div>
        : !rows.length
          ? !list.error && <Empty icon="users" title="Nenhum cliente por aqui" text='Use "Ativar TV e cadastrar cliente" para começar.' />
          : (
            <>
              {pageSelectable.length > 0 && (
                <label className="cl-selall"><input type="checkbox" checked={allOnPage} onChange={togglePage} /> Marcar todos desta página{sel.size ? ` · ${sel.size} marcado(s)` : ''}</label>
              )}
              <div className="cl-list">
                {rows.map((c) => (
                  <ClientCard key={c.mac} c={c} latest={list.data?.latestVersions} selected={sel.has(c.mac)} onSelect={() => toggleSel(c)}
                    actions={items(c)} tvButtons={tvButtons(c)} onOpen={() => details.record({ mac: c.mac, deviceId: c.device?.id, title: c.name || c.mac, kicker: 'Cliente e TV' })}
                    onRenew={() => renew(c)} onCharge={appRenew && c.clientId && (c.device || c.devices?.some((t) => t.device)) ? () => chargeOnTv(c) : null}
                    onConvert={c.isTrial && c.clientId ? () => convert(c) : null} waText={c.isTrial ? trialMessage(c) : ''} onEdit={() => edit(c)} onRename={(c.clientId || c.device?.id) ? () => rename(c) : null} onActivate={() => activate(c.mac, c)}
                    onMigrate={c.device?.status === 'active' ? () => migrateDns(c) : null}
                    onAddDevice={c.clientId ? () => activate('', null, c) : null} deviceRow={(t) => deviceRow(c, t)} />
                ))}
              </div>
            </>
          )}
      <Pager meta={list.data?.meta} onPage={(page) => setFilter({ ...filter, page })} />
    </Page>
  );
}
