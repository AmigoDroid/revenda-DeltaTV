import { DEVICES } from '../apps-data.js';
import icone from '../assets/deltatv-icone.jpg';

/** Os aparelhos com ícone. `selected` marca o guia aberto; `counts` mostra quantos estão ativos. */
export default function DeviceGrid({ selected, onPick, counts }) {
  return (
    <div className="dv-grid">
      {DEVICES.map((d) => {
        const active = counts ? d.counts.reduce((sum, id) => sum + (counts[id]?.active || 0), 0) : 0;
        return (
          <button type="button" key={d.id} className={`dv-card ${selected === d.id ? 'is-on' : ''}`} aria-pressed={selected === undefined ? undefined : selected === d.id} onClick={() => onPick(d.id)}>
            <span className="dv-ic"><img src={icone} alt="" /></span>
            <b>{d.title}</b>
            <small>{d.subtitle}</small>
            <span className="dv-tag">{d.status}</span>
            {active > 0 && <span className="dv-count">{active} {active === 1 ? 'ativo' : 'ativos'}</span>}
          </button>
        );
      })}
    </div>
  );
}
