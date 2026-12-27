import { useEffect, useState } from 'react';
import { rp } from '../api.js';
import { Icon } from '../icons.jsx';
import { Badge, LoadError, useLoad } from '../ui.jsx';

/**
 * DNS que o painel IPTV informa. Ao abrir, os que já estão cadastrados e sem painel entram neste (`join`);
 * os que faltam podem ser cadastrados com um toque. DNS de outro painel só é mostrado.
 */
export default function PanelDns({ panel, onAdd, onChanged }) {
  const load = useLoad(() => (panel.ask || rp)(`/panels/${panel.id}/domains`, { method: 'POST', body: { join: true } }), [panel.id], { live: false });
  const [joined, setJoined] = useState(0);
  useEffect(() => { if (load.data?.joined) { setJoined((n) => n + load.data.joined); onChanged?.(); } }, [load.data]); // eslint-disable-line react-hooks/exhaustive-deps
  if (load.error) return <LoadError load={load} />;
  if (!load.data) return <p className="muted">Buscando os DNS no painel…</p>;
  const { domains } = load.data;
  return (
    <section className="pn-found" aria-label="DNS do painel">
      <b>DNS do painel</b>
      {joined > 0 && <p className="pn-found-ok" role="status"><Icon name="circle-check" className="icon--sm" />{joined === 1 ? '1 DNS que você já tinha entrou neste painel.' : `${joined} DNS que você já tinha entraram neste painel.`}</p>}
      {!domains.length && <p className="muted">O painel não informou nenhum DNS.</p>}
      {domains.map((d) => {
        const here = d.dns.find((x) => x.here); const other = d.dns[0];
        return <div key={d.host} className="pn-found-row">
          <span><b className="mono">{d.host}</b><small>{[d.name, d.isDefault && 'padrão', here && `cadastrado como ${here.name}`].filter(Boolean).join(' · ')}</small></span>
          {here ? <Badge tone="ok">Neste painel</Badge>
            : other ? <Badge tone="warn">{other.panel ? `Em ${other.panel}` : 'Sem painel'}</Badge>
              : <button type="button" className="btn small" onClick={async () => { if (await onAdd({ name: `${panel.name} ${d.name || d.host}`.slice(0, 120), baseUrl: d.suggested })) { load.reload(); await onChanged?.(); } }}><Icon name="plus" className="icon--sm" />Cadastrar</button>}
        </div>;
      })}
      {domains.some((d) => !d.dns.length) && <p className="muted tg-note">Se eles levam ao mesmo servidor, um DNS cadastrado já basta. Cadastre os outros se quiser ter reserva.</p>}
    </section>
  );
}
