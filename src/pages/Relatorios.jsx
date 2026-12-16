import { useState } from 'react';
import { api, apiOr, errMsg } from '../lib/api.js';
import { fmtAgo } from '../lib/format.js';
import { DataTable, Empty, ListItem, LoadError, PageHead, PlatformName, Stat, Tabs, useLoad, useUi } from '../ui.jsx';

export default function Relatorios({ me, initial = 'versoes' }) {
  const { toast } = useUi();
  const [tab, setTab] = useState(initial);
  const [tree, setTree] = useState(false);
  const [q, setQ] = useState('');
  const path = tab === 'versoes' ? 'versions' : 'problems';
  // null = o backend ainda não tem a rota
  const d = useLoad(async () => ({ tab, r: await apiOr(`/partner/reports/${path}`, { query: tree ? { tree: 1 } : {} }, null) }), [tab, tree]);
  const r = d.data?.tab === tab ? d.data.r : undefined;
  const clear = async () => {
    if (tab !== 'problemas' || !window.confirm('Zerar os relatórios de erro?')) return;
    try { await api('/partner/reports/problems', { method: 'DELETE' }); toast('Relatórios zerados.'); d.reload(); }
    catch (ex) { toast(errMsg(ex), 'error'); }
  };
  const rank = (title, rows = []) => (
    <div className="card"><div className="card-head"><h2 className="card-title">{title}</h2></div>
      <div className="list">{rows.length ? rows.map((x) => <ListItem key={x.name} left={x.name} right={<b>{x.count}</b>} />) : <p className="muted pad">Sem dados.</p>}</div></div>
  );
  const recent = (r?.recent || []).filter((x) => String(x.deviceCode || '').toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <section className="page">
      <PageHead title="Relatórios">{tab === 'problemas' && r && <button type="button" className="btn" onClick={clear}>Zerar relatórios</button>}</PageHead>
      <Tabs tabs={[['versoes', 'Versões do app'], ['problemas', 'Problemas']]} value={tab} onChange={setTab} />
      {me.distributionRole === 'master' && <label><input type="checkbox" checked={tree} onChange={(e) => setTree(e.target.checked)} /> Incluir aparelhos das minhas revendas</label>}
      <LoadError error={d.error} onRetry={d.reload} />
      {r === null && <Empty icon="server" title="Relatório ainda indisponível" text="O servidor ainda não envia estes dados." />}
      {r && tab === 'versoes' && (
        <DataTable cols={3} head={<><th>Plataforma</th><th>Versão</th><th>Aparelhos</th></>} empty={!r.data?.length && <Empty icon="smartphone" title="Nenhum aparelho informou a versão" />}>
          {(r.data || []).map((x) => <tr key={`${x.platform}-${x.version}`}><td><PlatformName p={x.platform} /></td><td>{x.version}{r.published?.[x.platform] === x.version ? ' (atual)' : ''}</td><td>{x.devices}</td></tr>)}
        </DataTable>
      )}
      {r && tab === 'problemas' && <>
        <div className="stats stats--compact">
          <Stat label="Erros em 14 dias" value={r.stats?.total ?? 0} />
          <Stat label="Aparelhos com erro" value={r.stats?.devices ?? 0} />
        </div>
        {rank('Servidores com mais erros', r.hosts)}
        {rank('Modelos com mais erros', r.models)}
        <label className="control search"><input type="search" placeholder="Buscar pelo código do aparelho" value={q} onChange={(e) => setQ(e.target.value)} /></label>
        <DataTable cols={6} head={<><th>Quando</th><th>Aparelho</th><th>Modelo</th><th>Servidor</th><th>Tipo</th><th>Mensagem</th></>} empty={!recent.length && <Empty icon="circle-check" title="Nenhum erro encontrado" text="Quando um aparelho não reproduzir um canal, filme ou série, o erro aparece aqui." />}>
          {recent.map((x, i) => <tr key={x.id || i}><td>{fmtAgo(x.at)}</td><td>{x.deviceCode}</td><td>{x.model || '—'}</td><td>{x.server || '—'}</td><td>{x.type || '—'}</td><td>{x.message}</td></tr>)}
        </DataTable>
      </>}
    </section>
  );
}
