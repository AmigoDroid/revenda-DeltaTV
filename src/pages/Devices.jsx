import { useState } from 'react';
import { rp } from '../api.js';
import { Badge, Page, Pager, Table, useLoad, useUi } from '../ui.jsx';
import { activate } from './activate.js';

const PLATFORM = { rokutv: 'Roku', roku: 'Roku', android: 'Android', tizen: 'Samsung', webos: 'LG', web: 'Web', webtv: 'Web', ios: 'iOS' };
const STATUS = { active: ['Ativo', 'ok'], blocked: ['Bloqueado', 'bad'], revoked: ['Removido', 'muted'] };

export default function Devices({ reload }) {
  const { form, toast, run } = useUi();
  const [filter, setFilter] = useState({ q: '', online: '', page: 1 });
  const list = useLoad(() => rp('/devices', { query: { ...filter, pageSize: 25 } }), [filter]);
  const done = () => { list.reload(); reload(); };

  const open = async (mac) => { if (await run(() => activate(form, toast, mac)) === true) done(); };
  const change = async (device, action, title) => {
    if (await form({
      title, text: device.mac, submit: title, danger: action !== 'unblock',
      fields: [{ name: 'reason', label: 'Motivo', required: true, minLength: 3, maxLength: 500 }],
      onSubmit: (v) => rp(`/devices/${device.id}/${action}`, { method: 'POST', body: { reason: v.reason.trim() } }),
    })) done();
  };
  const remove = async (device) => {
    if (await form({
      title: 'Excluir aparelho', submit: 'Excluir', danger: true, text: 'Remove o aparelho e os vínculos dele com a sua revenda. Não dá para desfazer.',
      fields: [
        { name: 'confirmMac', label: `Digite o MAC: ${device.mac}`, required: true },
        { name: 'reason', label: 'Motivo', required: true, minLength: 3, maxLength: 500 },
      ],
      onSubmit: (v) => rp(`/devices/${device.id}`, { method: 'DELETE', body: { confirmMac: v.confirmMac.trim(), reason: v.reason.trim() } }),
    })) done();
  };

  return (
    <Page title="Dispositivos" actions={<button type="button" className="btn primary" onClick={() => open()}>Ativar aparelho</button>}>
      <div className="toolbar">
        <input placeholder="Buscar por MAC" aria-label="Buscar por MAC" value={filter.q} maxLength={40} onChange={(e) => setFilter({ ...filter, q: e.target.value, page: 1 })} />
        <select aria-label="Conexão" value={filter.online} onChange={(e) => setFilter({ ...filter, online: e.target.value, page: 1 })}>
          <option value="">Online e offline</option><option value="true">Só online</option><option value="false">Só offline</option>
        </select>
      </div>
      <Table load={list} rows={list.data?.data} empty="Nenhum aparelho ativado." columns={[
        ['MAC', (a) => <span className="mono">{a.mac || '—'}</span>],
        ['Tipo', (a) => PLATFORM[a.platform] || a.platform || '—'],
        ['Conexão', (a) => <Badge tone={a.online ? 'ok' : 'muted'}>{a.online ? 'Online' : 'Offline'}</Badge>],
        ['Assistindo', (a) => a.live?.playback?.title || '—'],
        ['Situação', (a) => <Badge tone={STATUS[a.status]?.[1]}>{STATUS[a.status]?.[0] || a.status}</Badge>],
        ['Ações', (a) => (
          <span className="actions">
            {a.mac && <button type="button" className="btn small" onClick={() => open(a.mac)}>{a.status === 'revoked' ? 'Ativar' : 'Trocar acesso'}</button>}
            {a.status === 'active' && <button type="button" className="btn small" onClick={() => change(a, 'block', 'Bloquear')}>Bloquear</button>}
            {a.status === 'blocked' && <button type="button" className="btn small" onClick={() => change(a, 'unblock', 'Desbloquear')}>Desbloquear</button>}
            {a.status !== 'revoked' && <button type="button" className="btn small" onClick={() => change(a, 'revoke', 'Desvincular')}>Desvincular</button>}
            <button type="button" className="btn small danger" onClick={() => remove(a)}>Excluir</button>
          </span>
        )],
      ]} />
      <Pager meta={list.data?.meta} onPage={(page) => setFilter({ ...filter, page })} />
    </Page>
  );
}
