import { devicesWith } from '../apps-data.js';
import icone from '../assets/deltatv-icone.jpg';
import { useStoreApps } from '../store-data.js';

/** Ícone do app na loja (computadores e sistemas novos); se não carregar, o ícone do DeltaTV. */
const DeviceIcon = ({ device }) => (
  <span className="dv-ic">
    <img src={device.app?.iconUrl || icone} alt="" onError={(e) => { if (!e.currentTarget.src.endsWith(icone)) e.currentTarget.src = icone; }} />
  </span>
);

/** Os aparelhos com ícone. `selected` marca o guia aberto; `counts` mostra quantos estão ativos.
 *  Todo sistema publicado na Loja Delta TV entra aqui sozinho. */
export default function DeviceGrid({ selected, onPick, counts }) {
  const devices = devicesWith(useStoreApps());
  return (
    <div className="dv-grid">
      {devices.map((d) => {
        const active = counts ? d.counts.reduce((sum, id) => sum + (counts[id]?.active || 0), 0) : 0;
        return (
          <button type="button" key={d.id} className={`dv-card ${selected === d.id ? 'is-on' : ''}`} aria-pressed={selected === undefined ? undefined : selected === d.id} onClick={() => onPick(d.id)}>
            <DeviceIcon device={d} />
            <b>{d.title}</b>
            <small>{d.subtitle}</small>
            <span className={`dv-tag ${d.store && !d.app && !d.fallback ? 'is-soon' : ''}`}>{d.status}</span>
            {active > 0 && <span className="dv-count">{active} {active === 1 ? 'ativo' : 'ativos'}</span>}
          </button>
        );
      })}
    </div>
  );
}
