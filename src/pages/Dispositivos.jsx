import { useState } from 'react';
import { api, notifyChanged } from '../lib/api.js';
import { fmtDate, monthsLabel } from '../lib/format.js';
import { Badge, ListPage, OnlineBadge, PlatformName, RowActions, Tabs, useList, useUi } from '../ui.jsx';
import DeviceLists from './DeviceLists.jsx';

const useLists = () => {
  const { openDrawer } = useUi();
  return (activationId, mac) => openDrawer({ kicker: 'Listas da TV', title: mac, body: <DeviceLists key={activationId} activationId={activationId} /> });
};

/** TVs ativadas com licença do seu estoque: renovar, suspender, reativar e gerenciar listas. */
const LIC_BASE = { q: '', filter: 'all' };
function Licencas({ tabs }) {
  const list = useList('/partner/licenses', LIC_BASE);
  const { dialog, confirm, act, toast } = useUi();
  const lists = useLists();
  const done = () => { list.reload(); notifyChanged(); };
  const renew = async (l) => {
    const stock = await act(() => api('/partner/stock', { query: { pageSize: 1 } }));
    if (!stock) return;
    const options = (stock.balances || []).filter((b) => b.quantity > 0).map((b) => [b.months, `${monthsLabel(b.months)} · ${b.quantity} disponível(is)`]);
    if (!options.length) return toast('Seu estoque está vazio.', 'error');
    if (await dialog({ title: 'Renovar licença', body: l.device?.mac, confirmLabel: 'Renovar',
      fields: [{ name: 'months', label: 'Duração (do seu estoque)', type: 'select', options, value: options[0][0] }],
      onSubmit: (v) => api(`/partner/licenses/${l.id}/renew`, { method: 'POST', body: { months: Number(v.months) } }) })) { toast('Licença renovada.'); done(); }
  };
  const suspend = async (l) => {
    if (await confirm(`${l.device?.mac || 'Licença'}: o acesso fica interrompido até você reativar.`, { title: 'Suspender licença', danger: true, confirmLabel: 'Suspender' })
      && await act(() => api(`/partner/licenses/${l.id}/suspend`, { method: 'POST', body: {} }), 'Licença suspensa.')) done();
  };
  const reactivate = async (l) => { if (await act(() => api(`/partner/licenses/${l.id}/reactivate`, { method: 'POST' }), 'Licença reativada.')) done(); };
  return (
    <ListPage title="Dispositivos" list={list} base={LIC_BASE} placeholder="Buscar por MAC, cliente ou telefone"
      emptyTitle="Nenhuma licença aplicada" emptyText='Use "Ativar dispositivo" para ativar a primeira TV.' headExtra={tabs}
      filters={<select value={list.params.filter} onChange={(e) => list.setFilter({ filter: e.target.value })} aria-label="Situação">
        <option value="all">Todas</option><option value="active">Ativas</option><option value="expiring">Vencem em 7 dias</option><option value="expired">Vencidas</option><option value="suspended">Suspensas</option></select>}
      columns={<><th>MAC</th><th>Cliente</th><th>Duração</th><th>Vence em</th><th>Status</th><th className="actions" /></>}
      renderRow={(l) => (
        <tr key={l.id}>
          <td className="mono">{l.device?.mac || '—'}</td>
          <td>{l.client?.name || <span className="muted">Sem cadastro</span>}</td>
          <td>{monthsLabel(l.months)}</td>
          <td>{fmtDate(l.expiresAt)}{l.remainingDays != null && <small className="muted"> ({l.effectiveStatus === 'expired' ? 'vencida' : `${l.remainingDays} dia(s)`})</small>}</td>
          <td><Badge status={l.effectiveStatus} /></td>
          <td className="actions"><RowActions items={[
            l.device && { label: 'Listas', onClick: () => lists(l.device.activationId, l.device.mac) },
            l.canRenew && { label: 'Renovar', onClick: () => renew(l) },
            l.canSuspend && { label: 'Suspender', danger: true, onClick: () => suspend(l) },
            l.canReactivate && { label: 'Reativar', onClick: () => reactivate(l) },
          ]} /></td>
        </tr>
      )} />
  );
}

/** TVs ativadas pelo seu código: bloquear, desbloquear, transferir, desvincular, excluir e gerenciar listas. */
const BASE = { q: '', online: '', status: '', showRemoved: 'false' };
const ACTIONS = { block: ['Bloquear dispositivo', true], unblock: ['Desbloquear dispositivo', false], revoke: ['Desvincular ativação', true] };

function PorCodigo({ tabs }) {
  const list = useList('/partner/devices', BASE);
  const { dialog, toast } = useUi();
  const lists = useLists();
  const done = (msg) => { toast(msg); list.reload(); notifyChanged(); };
  const run = async (a, action) => {
    const [title, danger] = ACTIONS[action];
    if (await dialog({ title, body: a.mac, danger, fields: [{ name: 'reason', label: 'Motivo', required: danger, minLength: 3, maxLength: 200 }],
      onSubmit: (v) => api(`/partner/devices/${a.id}/${action}`, { method: 'POST', body: v.reason ? { reason: v.reason } : {} }) })) done('Atualizado.');
  };
  const del = async (a) => {
    if (await dialog({ title: 'Excluir dispositivo', body: `Apaga o vínculo de ${a.mac}. Digite o MAC para confirmar.`, danger: true, confirmLabel: 'Excluir',
      fields: [{ name: 'confirmMac', label: 'MAC', required: true, placeholder: a.mac }, { name: 'reason', label: 'Motivo', required: true, minLength: 3, maxLength: 500 }],
      onSubmit: (v) => api(`/partner/devices/${a.id}`, { method: 'DELETE', body: { confirmMac: v.confirmMac.trim().toUpperCase(), reason: v.reason } }) })) done('Dispositivo excluído.');
  };
  const transfer = async (a) => {
    if (await dialog({ title: 'Transferir licença para outro MAC', body: `Origem: ${a.mac}. O tempo restante vai junto. Abra o app na nova TV antes.`, confirmLabel: 'Transferir',
      fields: [{ name: 'toMac', label: 'Novo MAC', required: true, placeholder: 'AA:BB:CC:DD:EE:FF' }],
      onSubmit: (v) => api('/partner/licenses/transfer', { method: 'POST', body: { activationId: a.id, toMac: v.toMac.trim() } }) })) done('Licença transferida.');
  };
  return (
    <ListPage title="Dispositivos" list={list} base={BASE} placeholder="Buscar por MAC" headExtra={tabs}
      emptyTitle="Nenhuma TV ativada por código" emptyText="As TVs que entrarem com um dos seus códigos aparecem aqui."
      filters={<>
        <select value={list.params.online} onChange={(e) => list.setFilter({ online: e.target.value })} aria-label="Conexão"><option value="">Online e offline</option><option value="true">Só online</option><option value="false">Só offline</option></select>
        <select value={list.params.status} onChange={(e) => list.setFilter({ status: e.target.value })} aria-label="Situação"><option value="">Vínculos atuais</option><option value="active">Ativa</option><option value="blocked">Bloqueada</option><option value="revoked">Removida</option></select>
      </>}
      columns={<><th>MAC</th><th>Tipo</th><th>Conexão</th><th>Assistindo / IP</th><th>Status</th><th>Licença vence em</th><th className="actions" /></>}
      renderRow={(a) => {
        const lic = a.grantedLicense, live = !!lic && lic.status === 'active' && lic.remainingDays > 0;
        const open = a.status !== 'revoked';
        return (
          <tr key={a.id}>
            <td className="mono">{a.mac || '—'}</td>
            <td><PlatformName p={a.platform} /></td>
            <td><OnlineBadge online={a.online} /></td>
            <td><div className="cell-stack"><b>{a.live?.playback?.title || '—'}</b><small>{a.live?.online ? a.live.ip || '' : 'offline'}</small></div></td>
            <td><Badge status={a.status} /></td>
            <td>{lic ? <>{fmtDate(lic.expiresAt)} <small className="muted">({live ? `${lic.remainingDays} dia(s)` : lic.status === 'active' ? 'vencida' : lic.status})</small></> : '—'}</td>
            <td className="actions"><RowActions items={[
              open && { label: 'Listas', onClick: () => lists(a.id, a.mac) },
              a.status === 'active' && { label: 'Bloquear', onClick: () => run(a, 'block') },
              a.status === 'blocked' && { label: 'Desbloquear', onClick: () => run(a, 'unblock') },
              open && live && { label: 'Transferir', onClick: () => transfer(a) },
              open && !live && { label: 'Desvincular', danger: true, onClick: () => run(a, 'revoke') },
              !live && { label: 'Excluir', danger: true, onClick: () => del(a) },
            ]} /></td>
          </tr>
        );
      }} />
  );
}

export default function Dispositivos() {
  const [tab, setTab] = useState('licencas');
  const tabs = <Tabs value={tab} onChange={setTab} tabs={[['licencas', 'Com licença do estoque'], ['codigo', 'Ativadas por código']]} />;
  return tab === 'licencas' ? <Licencas tabs={tabs} /> : <PorCodigo tabs={tabs} />;
}
