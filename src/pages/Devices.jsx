import { useState } from 'react';
import { rp } from '../api.js';
import { Icon } from '../icons.jsx';
import { PLATFORM } from '../config.js';
import { Badge, OnlineBadge, Page, Pager, RowActions, Table, useLoad, useUi } from '../ui.jsx';
import { useActivate } from './activate.jsx';

export const STATUS = { active: ['Ativo', 'ok'], blocked: ['Bloqueado', 'bad'], revoked: ['Removido', 'muted'] };

/** Sistema da Loja de cada tipo de aparelho (para saber a versão mais nova publicada). */
const STORE_OF = { android: 'android', androidtv: 'androidtv', fire: 'firetv', firetv: 'firetv' };
/** App de TV ("0.51-tv") usa o app "Android TV" da Loja (ou o de Fire TV); o de celular, o "Android". */
const storeKey = (d, latest) => (/-tv$/i.test(d.appVersion || '') ? (latest.androidtv ? 'androidtv' : 'firetv') : STORE_OF[d.platform]);
const parts = (v) => String(v || '').replace(/^v/i, '').split(/[-+\s]/)[0].split('.').map((n) => parseInt(n, 10)).filter(Number.isFinite);
export function isOlder(v, latest) {
  const a = parts(v), b = parts(latest);
  if (!a.length || !b.length) return false;
  for (let i = 0; i < Math.max(a.length, b.length); i++) { const d = (a[i] ?? 0) - (b[i] ?? 0); if (d) return d < 0; }
  return false;
}
/** Versão do app na TV; "Desatualizado" quando a Loja já tem uma versão mais nova para aquele tipo de aparelho. */
export function AppVersion({ device, latest = {} }) {
  if (!device.appVersion) return <span className="muted">—</span>;
  const newest = latest[storeKey(device, latest)];
  const old = newest && isOlder(device.appVersion, newest);
  return (
    <span className="app-ver">
      <span className="mono">{device.appVersion}</span>
      {old ? <span title={`A Loja já tem a versão ${newest}. A TV avisa o cliente ao abrir o app.`}><Badge tone="warn">Desatualizado · {newest}</Badge></span>
        : newest ? <Badge tone="ok">Atual</Badge> : null}
    </span>
  );
}

/** Ações de um aparelho: usado pela lista e pela tela do aparelho. */
export function useDeviceActions(done) {
  const { form } = useUi();
  const open = useActivate();
  const change = async (device, action, title) => {
    if (await form({
      title, text: device.mac, submit: title, danger: action !== 'unblock',
      fields: [{ name: 'reason', label: 'Motivo', required: true, minLength: 3, maxLength: 500 }],
      onSubmit: (v) => rp(`/devices/${device.id}/${action}`, { method: 'POST', body: { reason: v.reason.trim() } }),
    })) done();
  };
  const remove = async (device) => {
    if (await form({
      title: 'Apagar aparelho?', submit: 'Sim, apagar', cancel: 'Não', danger: true,
      text: `Vai apagar o aparelho ${device.mac} e os vínculos dele com a sua revenda. Não dá para desfazer.`,
      onSubmit: () => rp(`/devices/${device.id}`, { method: 'DELETE', body: { confirmMac: device.mac, reason: 'Excluído pelo painel da revenda' } }),
    })) done();
  };
  // Controle remoto da TV: tudo pelo WebSocket do aparelho (se a TV estiver offline, o comando espera na fila).
  const { run, toast } = useUi();
  const remote = async (device, type, ok, note) => {
    const r = await run(() => rp(`/devices/${device.id}/remote`, { method: 'POST', body: { type, ...(note ? { note } : {}) } }));
    if (r) toast(ok);
  };
  const message = async (device) => {
    await form({
      title: 'Enviar mensagem para a TV', text: device.mac, submit: 'Enviar',
      fields: [{ name: 'note', label: 'Mensagem (3 a 180 caracteres)', type: 'textarea', required: true, minLength: 3, maxLength: 180, rows: 3 }],
      onSubmit: (v) => rp(`/devices/${device.id}/remote`, { method: 'POST', body: { type: 'show-message', note: v.note.trim() } }),
    }) && toast('Mensagem enviada para a TV.');
  };
  const removeList = async (device) => {
    if (await form({
      title: 'Apagar lista da TV?', submit: 'Sim, apagar', cancel: 'Não', danger: true, text: `Vai apagar a lista desta revenda da TV ${device.mac}. A TV é avisada na hora.`,
      onSubmit: () => rp(`/devices/${device.id}/remove-list`, { method: 'POST', body: { reason: 'Excluído pelo painel da revenda' } }),
    })) done();
  };
  const resetApp = async (device) => {
    if (await form({
      title: 'Resetar aplicativo da TV', submit: 'Resetar app', danger: true,
      text: `Apaga todos os dados do app na TV ${device.mac} (listas, sessões, favoritos e cache). A TV volta para a tela de login e busca a lista de novo. Não apaga a lista do servidor.`,
      fields: [],
      onSubmit: () => rp(`/devices/${device.id}/remote`, { method: 'POST', body: { type: 'reset-app' } }),
    })) toast('TV avisada para resetar o aplicativo.');
  };
  const rename = async (device) => {
    if (await form({
      title: 'Editar nome', text: device.mac, submit: 'Salvar',
      fields: [{ name: 'name', label: 'Nome do cliente', value: device.clientName || '', required: true, maxLength: 120, placeholder: 'Ex.: João da Silva' }],
      onSubmit: (v) => rp(`/devices/${device.id}/name`, { method: 'POST', body: { name: v.name.trim() } }),
    })) done();
  };
  return (a) => [
    a.mac && { label: 'Editar nome', onClick: () => rename(a) },
    a.mac && { label: a.status === 'revoked' ? 'Ativar' : 'Trocar acesso', onClick: () => open(a.mac) },
    { label: 'Resetar app da TV', danger: true, onClick: () => resetApp(a) },
    a.status !== 'revoked' && { label: 'Atualizar catálogo da TV', onClick: () => remote(a, 'refresh-catalog', 'TV avisada para atualizar o catálogo.') },
    { label: 'Limpar cache da TV', onClick: () => remote(a, 'clear-cache', 'TV avisada para limpar o cache.') },
    { label: 'Enviar mensagem à TV', onClick: () => message(a) },
    a.status !== 'revoked' && { label: 'Apagar lista da TV', danger: true, onClick: () => removeList(a) },
    a.status === 'active' && { label: 'Bloquear', onClick: () => change(a, 'block', 'Bloquear') },
    a.status === 'blocked' && { label: 'Desbloquear', onClick: () => change(a, 'unblock', 'Desbloquear') },
    a.status !== 'revoked' && { label: 'Desvincular', onClick: () => change(a, 'revoke', 'Desvincular') },
    { label: 'Excluir aparelho', danger: true, onClick: () => remove(a) },
  ];
}

export default function Devices({ reload }) {
  const open = useActivate();
  const [filter, setFilter] = useState({ q: '', online: '', showRemoved: '', page: 1 });
  const list = useLoad(() => rp('/devices', { query: { ...filter, pageSize: 25 } }), [filter]);
  const done = () => { list.reload(); reload(); };

  const actions = useDeviceActions(done);

  return (
    <Page title="Dispositivos" actions={<button type="button" className="btn primary" onClick={() => open()}><Icon name="plus" />Ativar aparelho</button>}>
      <div className="filters">
        <label className="control search"><Icon name="search" /><input type="search" placeholder="Buscar por MAC" aria-label="Buscar por MAC" value={filter.q} maxLength={40} onChange={(e) => setFilter({ ...filter, q: e.target.value, page: 1 })} /></label>
        <div className="filter-row">
          <select aria-label="Conexão" value={filter.online} onChange={(e) => setFilter({ ...filter, online: e.target.value, page: 1 })}>
            <option value="">Online e offline</option><option value="true">Só online</option><option value="false">Só offline</option>
          </select>
          <select aria-label="Removidos" value={filter.showRemoved} onChange={(e) => setFilter({ ...filter, showRemoved: e.target.value, page: 1 })}>
            <option value="">Sem removidos</option><option value="true">Incluir removidos</option>
          </select>
        </div>
        <b className="filters-total">{list.data?.meta?.total != null ? `${list.data.meta.total} no total` : ''}</b>
      </div>
      <Table load={list} rows={list.data?.data} emptyIcon="monitor-smartphone" emptyTitle="Nenhum aparelho ativado" emptyText='Use "Ativar aparelho" para ligar a primeira TV.' columns={[
        ['Cliente', (a) => a.clientName ? <b>{a.clientName}</b> : <span className="muted">—</span>],
        ['MAC', (a) => <span className="mono">{a.mac || '—'}</span>],
        ['Tipo', (a) => PLATFORM[a.platform] || a.platform || '—'],
        ['Versão do app', (a) => <AppVersion device={a} latest={list.data?.latestVersions} />],
        ['Conexão', (a) => <OnlineBadge online={a.online} />],
        ['Assistindo', (a) => a.live?.playback?.title || '—'],
        ['Situação', (a) => <Badge tone={STATUS[a.status]?.[1]}>{STATUS[a.status]?.[0] || a.status}</Badge>],
        ['Ações', (a) => <RowActions items={actions(a)} />],
      ]} />
      <Pager meta={list.data?.meta} onPage={(page) => setFilter({ ...filter, page })} />
    </Page>
  );
}
