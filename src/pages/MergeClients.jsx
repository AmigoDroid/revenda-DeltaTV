import { useState } from 'react';
import { day, money } from '../format.js';
import { Icon } from '../icons.jsx';
import { rp } from '../api.js';
import { Callout, LoadError, notifyChanged, useLoad, useUi } from '../ui.jsx';

/**
 * Juntar cadastros repetidos num cliente só (cliente com várias TVs).
 * A revenda escolhe de qual cadastro ficam os dados (nome, WhatsApp, valor e vencimento); as TVs de todos passam para ele.
 */
const macsOf = (c) => c.macs || (c.devices?.length ? c.devices.map((d) => d.mac) : [c.mac]);

function MergeGroup({ clients, reason, onDone }) {
  const { toast } = useUi();
  const [keep, setKeep] = useState(clients[0].id);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const total = clients.reduce((n, c) => n + macsOf(c).length, 0);
  const go = async () => {
    setBusy(true); setError('');
    try {
      await rp('/clients/merge', { method: 'POST', body: { keepId: keep, ids: clients.map((c) => c.id) } });
      toast(`Cadastros juntados: ${clients.find((c) => c.id === keep)?.name} agora tem ${total} ${total > 1 ? 'aparelhos' : 'aparelho'}.`);
      notifyChanged();
      onDone?.();
    } catch (e) { setError(e.message); setBusy(false); }
  };
  return (
    <section className="mg-group">
      {reason && <span className="mg-why"><Icon name={reason === 'phone' ? 'phone' : 'user'} className="icon--xs" />{reason === 'phone' ? 'Mesmo WhatsApp' : 'Mesmo nome'}</span>}
      <p className="muted mg-hint">Escolha de qual cadastro ficam os dados. As TVs de todos passam para ele.</p>
      {clients.map((c) => (
        <label key={c.id} className={`mg-row${keep === c.id ? ' is-on' : ''}`}>
          <input type="radio" name={`keep-${clients[0].id}`} checked={keep === c.id} onChange={() => setKeep(c.id)} />
          <span className="mg-main">
            <b>{c.name}</b>
            <small>{c.phone || 'Sem WhatsApp'} · {c.priceCents != null ? money(c.priceCents) : 'sem valor'} · {c.isTrial ? 'em teste' : c.dueDate ? `vence ${day(c.dueDate)}` : 'sem vencimento'}</small>
            <span className="mg-macs">{macsOf(c).map((m) => <span key={m} className="mono">{m}</span>)}</span>
          </span>
        </label>
      ))}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="btn-row" style={{ justifyContent: 'flex-end' }}>
        <button type="button" className="btn primary" disabled={busy} onClick={go}><Icon name="users" className="icon--sm" />{busy ? 'Juntando…' : `Juntar em 1 cliente (${total} ${total > 1 ? 'aparelhos' : 'aparelho'})`}</button>
      </div>
    </section>
  );
}

function Suggestions({ close }) {
  const load = useLoad(() => rp('/clients/duplicates'));
  const [gone, setGone] = useState(new Set());
  if (load.error) return <LoadError load={load} />;
  if (!load.data) return <p className="muted">Procurando cadastros repetidos…</p>;
  const list = load.data.data.filter((g) => !gone.has(g.clients.map((c) => c.id).join()));
  if (!list.length) return (
    <div className="stack">
      <Callout>Nenhum cadastro repetido encontrado (mesmo WhatsApp ou mesmo nome). Para juntar outros, marque os clientes na lista e use <b>Juntar marcados</b>.</Callout>
      <div className="btn-row" style={{ justifyContent: 'flex-end' }}><button type="button" className="btn" onClick={close}>Fechar</button></div>
    </div>
  );
  return (
    <div className="stack">
      <p className="muted" style={{ margin: 0 }}>{list.length} {list.length > 1 ? 'grupos de cadastros parecem' : 'grupo de cadastros parece'} ser do mesmo cliente. Confira antes de juntar.</p>
      {list.map((g) => {
        const key = g.clients.map((c) => c.id).join();
        return <MergeGroup key={key} clients={g.clients} reason={g.reason} onDone={() => setGone((s) => new Set(s).add(key))} />;
      })}
    </div>
  );
}

export function useMerge() {
  const { openDrawer } = useUi();
  return {
    suggestions: () => openDrawer({
      kicker: 'Clientes', title: 'Juntar cadastros repetidos',
      meta: 'Cliente com várias TVs: um cadastro só, com um vencimento e um valor para todas.',
      body: ({ close }) => <Suggestions close={close} />,
    }),
    // clientes marcados na lista (linhas da API de clientes)
    selected: (rows) => openDrawer({
      kicker: 'Clientes', title: 'Juntar marcados em 1 cliente',
      meta: `${rows.length} cadastros marcados`,
      body: ({ close }) => <MergeGroup clients={rows.map((c) => ({ id: c.clientId, name: c.name, phone: c.phone, priceCents: c.priceCents, dueDate: c.dueDate, isTrial: c.isTrial, macs: macsOf(c) }))} onDone={close} />,
    }),
  };
}
