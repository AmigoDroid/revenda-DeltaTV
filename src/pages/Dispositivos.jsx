import { useState } from 'react';
import { api, errMsg } from '../lib/api.js';
import { fmtDate } from '../lib/format.js';
import { Icon } from '../icons.jsx';
import { Badge, ListPage, OnlineBadge, PlatformName, RowActions, useList, useLoad, useUi } from '../ui.jsx';
import ActivateForm from './ActivateForm.jsx';

const BASE = { q: '', online: '', status: '', showRemoved: 'false' };
const ACTIONS = { block: ['Bloquear dispositivo', true], unblock: ['Desbloquear dispositivo', false], revoke: ['Desvincular ativação', true] };

/** Detalhes de um dispositivo: dados, listas da revenda na TV (remover) e atalhos. */
function Detalhes({ a, close, onChange, panel }) {
  const { confirm, act, toast } = useUi();
  const d = useLoad(() => api(`/partner/devices/${a.id}/lists`));
  const lists = d.data?.activations || [];
  const lic = a.grantedLicense;
  const removeList = async (l) => {
    if (await confirm(`${l.name || l.label || 'Lista'} sai da TV ${a.mac}.`, { title: 'Remover lista', danger: true, confirmLabel: 'Remover' })
      && await act(() => api(`/partner/devices/${a.id}/remove-list`, { method: 'POST', body: { activationId: l.activationId, reason: 'Removida pelo painel da revenda' } }), 'Lista removida.')) { d.reload(); onChange(); }
  };
  const kv = [['MAC', a.mac], ['Tipo', <PlatformName p={a.platform} />], ['Conexão', <OnlineBadge online={a.online} />], ['Status', <Badge status={a.status} />],
    ['Assistindo', a.live?.playback?.title || '—'], ['IP', a.live?.online ? a.live.ip || '—' : '—'], [lic ? 'Licença até' : 'Vence com o painel', lic ? fmtDate(lic.expiresAt) : panel.text]];
  return (
    <>
      <dl className="kv">{kv.map(([k, v]) => <div key={k} style={{ display: 'contents' }}><dt>{k}</dt><dd className="mono-ok">{v}</dd></div>)}</dl>
      <h3 className="drawer-sub">Listas na TV</h3>
      {d.error && <p className="error" role="alert">{d.error}</p>}
      {d.loading ? <p className="muted">Carregando…</p> : !lists.length ? <p className="muted">Nenhuma lista da sua revenda nesta TV.</p> : (
        <ul className="plain-list">{lists.map((l) => (
          <li key={l.activationId}><div><b>{l.name || l.label || 'Lista'}</b>{l.host && <small className="muted mono wrap">{l.host}</small>}</div>
            <button type="button" className="btn small ghost danger" onClick={() => removeList(l)}><Icon name="trash-2" className="icon--sm" />Remover</button></li>
        ))}</ul>
      )}
      <div className="drawer-foot"><button type="button" className="btn" onClick={close}>Fechar</button></div>
    </>
  );
}

export default function Dispositivos() {
  const list = useList('/partner/devices', BASE);
  // Sem licença por aparelho: o dispositivo segue a vigência do painel da revenda.
  const meQ = useLoad(() => api('/partner/me'));
  const me = meQ.data;
  const panelOff = !!me && me.effectiveStatus !== 'active';
  const panel = { off: panelOff, text: !me ? '—' : panelOff ? `Painel ${me.effectiveStatus === 'expired' ? 'vencido' : 'suspenso'}: bloqueado` : fmtDate(me.endsAt) };
  const { dialog, act, openDrawer, toast } = useUi();
  const [sel, setSel] = useState(new Set());
  const rows = list.rows, allOn = rows.length > 0 && rows.every((r) => sel.has(r.id));
  const toggle = (id) => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const reload = () => { setSel(new Set()); list.reload(); };

  const run = async (a, action) => {
    const [title, danger] = ACTIONS[action];
    const r = await dialog({ title, body: a.mac, danger, fields: [{ name: 'reason', label: 'Motivo', required: danger, minLength: 3, maxLength: 200 }] });
    if (r && await act(() => api(`/partner/devices/${a.id}/${action}`, { method: 'POST', body: { reason: r.reason } }), 'Atualizado.')) reload();
  };
  // Exclusão definitiva: exige digitar o MAC e um motivo.
  const del = async (a) => {
    const r = await dialog({ title: 'Excluir dispositivo', danger: true, confirmLabel: 'Excluir',
      body: 'Remove o aparelho e os vínculos dele com a sua revenda. Não dá para desfazer.',
      fields: [{ name: 'confirmMac', label: `Para confirmar, digite o MAC: ${a.mac}`, required: true, minLength: 11, maxLength: 30 }, { name: 'reason', label: 'Motivo', required: true, minLength: 3, maxLength: 500 }] });
    if (r && await act(() => api(`/partner/devices/${a.id}`, { method: 'DELETE', body: { confirmMac: r.confirmMac.trim(), reason: r.reason.trim() } }), 'Dispositivo excluído.')) reload();
  };
  const bulk = async (kind) => {
    const ids = [...sel].slice(0, 100), del = kind === 'delete';
    const r = await dialog({ title: del ? `Excluir ${ids.length} dispositivo(s)` : `Desvincular ${ids.length} dispositivo(s)`, danger: true, confirmLabel: del ? 'Excluir' : 'Desvincular',
      body: del ? 'Exclusão definitiva. Digite EXCLUIR para confirmar.' : 'As ativações selecionadas deixam de valer.',
      fields: [...(del ? [{ name: 'confirmation', label: 'Digite EXCLUIR', required: true }] : []), { name: 'reason', label: 'Motivo', required: true, minLength: 3, maxLength: 500 }] });
    if (!r) return;
    const res = await act(() => api(`/partner/devices/bulk-${kind}`, { method: 'POST', body: { ids, reason: r.reason.trim(), ...(del ? { confirmation: r.confirmation.trim() } : {}) } }), del ? 'Dispositivos excluídos.' : 'Dispositivos desvinculados.');
    if (res) reload();
  };
  // Mesmo formulário do botão "Ativar dispositivo": lista M3U ou código de parceiro + usuário + senha.
  const upload = (mac = '') => openDrawer({
    kicker: mac ? 'Dispositivo' : 'Ativar dispositivo', title: mac ? 'Enviar lista' : 'Subir lista na TV',
    meta: mac ? mac : 'Informe o MAC que aparece na TV e envie uma lista M3U ou use o código de parceiro.',
    body: ({ close }) => <ActivateForm close={close} mac={mac} />,
  });
  const details = (a) => openDrawer({ kicker: 'Dispositivo', title: a.mac || 'Detalhes', body: ({ close }) => <Detalhes a={a} close={close} onChange={list.reload} panel={panel} /> });

  return (
    <>
      <ListPage title="Dispositivos" list={list} base={BASE} placeholder="Buscar por MAC"
        headExtra={<button className="btn primary" type="button" onClick={() => upload()}><Icon name="upload" />Enviar lista</button>}
        emptyTitle="Nenhuma ativação cadastrada" emptyText='Use "Ativar dispositivo" para subir uma lista na primeira TV.'
        filters={<>
          <select value={list.params.online} onChange={(e) => list.setFilter({ online: e.target.value })} aria-label="Conexão"><option value="">Online e offline</option><option value="true">Só online</option><option value="false">Só offline</option></select>
          <select value={list.params.status} onChange={(e) => list.setFilter({ status: e.target.value })} aria-label="Situação"><option value="">Vínculos atuais</option><option value="active">Ativa</option><option value="blocked">Bloqueada</option><option value="revoked">Removida</option></select>
        </>}
        columns={<><th className="sel"><input type="checkbox" aria-label="Selecionar todos" checked={allOn} onChange={() => setSel(allOn ? new Set() : new Set(rows.map((r) => r.id)))} /></th><th>MAC</th><th>Tipo</th><th>Conexão</th><th>Assistindo / IP</th><th>Status</th><th>Vence em</th><th className="actions" /></>}
        renderRow={(a) => {
          const lic = a.grantedLicense, live = !!lic && lic.status === 'active' && lic.remainingDays > 0;
          return (
            <tr key={a.id} className={sel.has(a.id) ? 'is-selected' : undefined}>
              <td className="sel"><input type="checkbox" aria-label={`Selecionar ${a.mac}`} checked={sel.has(a.id)} onChange={() => toggle(a.id)} /></td>
              <td className="mono">{a.mac || '—'}</td>
              <td><PlatformName p={a.platform} /></td>
              <td><OnlineBadge online={a.online} /></td>
              <td><div className="cell-stack"><b>{a.live?.playback?.title || '—'}</b><small>{a.live?.online ? a.live.ip || '' : 'offline'}</small></div></td>
              <td><Badge status={a.status} /></td>
              <td>{lic ? <>{fmtDate(lic.expiresAt)} <small className="muted">({live ? `${lic.remainingDays} dia(s)` : lic.status === 'active' ? 'vencida' : lic.status})</small></>
                : panel.off ? <span className="badge expired">{panel.text}</span> : <div className="cell-stack"><b>{panel.text}</b><small>com o painel</small></div>}</td>
              <td className="actions"><RowActions items={[
                { label: 'Detalhes', onClick: () => details(a) },
                a.mac && a.status !== 'revoked' && { label: 'Enviar lista', onClick: () => upload(a.mac) },
                a.status === 'active' && { label: 'Bloquear', onClick: () => run(a, 'block') },
                a.status === 'blocked' && { label: 'Desbloquear', onClick: () => run(a, 'unblock') },
                a.status !== 'revoked' && !live && { label: 'Desvincular', danger: true, onClick: () => run(a, 'revoke') },
                { label: 'Excluir', danger: true, onClick: () => del(a) },
              ]} /></td>
            </tr>
          );
        }} />
      {sel.size > 0 && (
        <div className="bulkbar" role="region" aria-label="Ações em lote">
          <b>{sel.size} selecionado(s)</b>
          <span className="bulkbar-actions">
            <button type="button" className="btn small" onClick={() => bulk('revoke')}>Desvincular</button>
            <button type="button" className="btn small danger" onClick={() => bulk('delete')}><Icon name="trash-2" className="icon--sm" />Excluir</button>
            <button type="button" className="btn small ghost" onClick={() => setSel(new Set())}>Limpar</button>
          </span>
        </div>
      )}
    </>
  );
}
