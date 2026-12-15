import { api } from '../lib/api.js';
import { fmtDate } from '../lib/format.js';
import { Badge, ListPage, OnlineBadge, PlatformName, RowActions, useList, useUi } from '../ui.jsx';

const BASE = { q: '', online: '', status: '', showRemoved: 'false' };
const ACTIONS = { block: ['Bloquear dispositivo', true], unblock: ['Desbloquear dispositivo', false], revoke: ['Desvincular ativação', true] };

export default function Dispositivos() {
  const list = useList('/partner/devices', BASE);
  const { dialog, act } = useUi();
  const run = async (a, action) => {
    const [title, danger] = ACTIONS[action];
    const r = await dialog({ title, body: a.mac, danger, fields: [{ name: 'reason', label: 'Motivo', required: danger, minLength: 3, maxLength: 200 }] });
    if (r && await act(() => api(`/partner/devices/${a.id}/${action}`, { method: 'POST', body: { reason: r.reason } }), 'Atualizado.')) list.reload();
  };
  return (
    <ListPage title="Dispositivos" list={list} base={BASE} placeholder="Buscar por MAC"
      emptyTitle="Nenhuma ativação cadastrada" emptyText='Use "Ativar dispositivo" para ativar a primeira TV.'
      filters={<>
        <select value={list.params.online} onChange={(e) => list.setFilter({ online: e.target.value })} aria-label="Conexão"><option value="">Online e offline</option><option value="true">Só online</option><option value="false">Só offline</option></select>
        <select value={list.params.status} onChange={(e) => list.setFilter({ status: e.target.value })} aria-label="Situação"><option value="">Vínculos atuais</option><option value="active">Ativa</option><option value="blocked">Bloqueada</option><option value="revoked">Removida</option></select>
      </>}
      columns={<><th>MAC</th><th>Tipo</th><th>Conexão</th><th>Assistindo / IP</th><th>Status</th><th>Licença vence em</th><th className="actions" /></>}
      renderRow={(a) => {
        const lic = a.grantedLicense, live = !!lic && lic.status === 'active' && lic.remainingDays > 0;
        return (
          <tr key={a.id}>
            <td className="mono">{a.mac || '—'}</td>
            <td><PlatformName p={a.platform} /></td>
            <td><OnlineBadge online={a.online} /></td>
            <td><div className="cell-stack"><b>{a.live?.playback?.title || '—'}</b><small>{a.live?.online ? a.live.ip || '' : 'offline'}</small></div></td>
            <td><Badge status={a.status} /></td>
            <td>{lic ? <>{fmtDate(lic.expiresAt)} <small className="muted">({live ? `${lic.remainingDays} dia(s)` : lic.status === 'active' ? 'vencida' : lic.status})</small></> : '—'}</td>
            <td className="actions"><RowActions items={[
              a.status === 'active' && { label: 'Bloquear', onClick: () => run(a, 'block') },
              a.status === 'blocked' && { label: 'Desbloquear', onClick: () => run(a, 'unblock') },
              a.status !== 'revoked' && !live && { label: 'Desvincular', danger: true, onClick: () => run(a, 'revoke') },
            ]} /></td>
          </tr>
        );
      }} />
  );
}
