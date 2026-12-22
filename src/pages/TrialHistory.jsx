import { useState } from 'react';
import { rp } from '../api.js';
import { Icon } from '../icons.jsx';
import { Badge, Callout, Empty, LoadError, Pager, useLoad, useUi } from '../ui.jsx';

const when = (iso) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
const phoneText = (p) => {
  const d = String(p || '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '');
  return d.length === 11 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : d.length === 10 ? `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}` : p || '';
};

/**
 * Histórico de testes gerados (QR/painel e WhatsApp). Apagar um teste faz a TV (MAC) ou o WhatsApp voltar a poder
 * ganhar teste — útil quando a revenda excluiu a TV e quer testar de novo. Só os testes desta revenda.
 */
export default function TrialHistory({ initialQuery = '' }) {
  const { form, toast } = useUi();
  const [q, setQ] = useState(initialQuery);
  const [page, setPage] = useState(1);
  const [checks, setChecks] = useState(false);
  const [sel, setSel] = useState(() => new Set());
  const load = useLoad(() => rp('/trials', { query: { q: q.trim() || undefined, page, pageSize: 20, checks: checks ? 'true' : undefined } }), [q, page, checks]);
  const rows = load.data?.data || [];

  const remove = async (ids, label) => {
    if (!ids.length) return;
    if (await form({
      title: ids.length > 1 ? `Apagar ${ids.length} testes?` : 'Apagar teste?', submit: 'Sim, apagar', cancel: 'Não', danger: true,
      text: `Vai apagar: ${label} Some do histórico e a TV/o WhatsApp volta a poder ganhar teste. Não apaga nada no painel IPTV. Não dá para desfazer.`,
      onSubmit: async () => {
        const r = await rp('/trials/delete', { method: 'POST', body: { ids } });
        toast(r.deleted === 1 ? 'Teste apagado.' : `${r.deleted} testes apagados.`);
      },
    })) { setSel(new Set()); load.reload(); }
  };
  const toggle = (id) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const who = (r) => [r.clientName, r.mac, r.phone && phoneText(r.phone)].filter(Boolean).join(' · ') || 'sem identificação';

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <Callout icon="info">Apague o teste de uma TV ou WhatsApp para liberar um <b>novo teste</b> para ele (por exemplo, depois de excluir a TV).</Callout>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <input type="search" placeholder="Buscar MAC, WhatsApp, nome ou usuário" aria-label="Buscar no histórico" value={q}
          onChange={(e) => { setQ(e.target.value); setPage(1); }} style={{ flex: '1 1 240px' }} />
        <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 13 }}>
          <input type="checkbox" checked={checks} onChange={(e) => { setChecks(e.target.checked); setPage(1); }} style={{ width: 16, height: 16, margin: 0 }} />
          Mostrar testes de conexão
        </label>
      </div>
      {sel.size > 0 && (
        <div className="btn-row">
          <button type="button" className="btn danger" onClick={() => remove([...sel], `${sel.size} teste(s) marcado(s).`)}><Icon name="trash-2" />Apagar marcados ({sel.size})</button>
          <button type="button" className="btn ghost" onClick={() => setSel(new Set())}>Desmarcar</button>
        </div>
      )}
      <LoadError load={load} />
      {load.loading && !rows.length && <p className="muted">Carregando…</p>}
      {!load.loading && !load.error && !rows.length && <Empty icon="search-x" title="Nenhum teste encontrado" text={q ? 'Tente buscar só parte do MAC ou do número.' : 'Os testes gerados aparecem aqui.'} />}
      <div style={{ display: 'grid', gap: 8 }}>
        {rows.map((r) => (
          <div key={r.id} className="card" style={{ display: 'flex', gap: 12, alignItems: 'center', padding: '10px 14px' }}>
            <input type="checkbox" aria-label="Marcar" checked={sel.has(r.id)} onChange={() => toggle(r.id)} style={{ width: 16, height: 16, margin: 0, flex: 'none' }} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{who(r)}</div>
              <small className="muted">
                {when(r.createdAt)} · {r.sourceLabel}{r.providerName ? ` · ${r.providerName}` : ''}{r.username ? ` · usuário ${r.username}` : ''}
              </small>
              {r.status !== 'ok' && r.error && <div><small className="muted">{r.error}</small></div>}
            </div>
            <Badge tone={r.status === 'ok' ? 'ok' : 'bad'}>{r.status === 'ok' ? 'Gerado' : 'Falhou'}</Badge>
            <button type="button" className="btn small ghost danger" aria-label="Apagar este teste" onClick={() => remove([r.id], `${who(r)}, ${when(r.createdAt)}.`)}>
              <Icon name="trash-2" className="icon--sm" />Apagar
            </button>
          </div>
        ))}
      </div>
      <Pager meta={load.data?.meta} onPage={setPage} />
    </div>
  );
}
