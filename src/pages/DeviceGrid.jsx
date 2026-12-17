import { DEVICES } from '../apps-data.js';
import arte from '../assets/deltatv-arte.png';

const SYMBOLS = {
  android: <><rect x="10" y="4" width="20" height="32" rx="5" /><path d="M18 31h4" /></>,
  tvbox: <><rect x="4" y="10" width="32" height="21" rx="5" /><path d="m17 16 8 5-8 5z" fill="currentColor" /></>,
  screen: <><rect x="4" y="6" width="32" height="23" rx="3" /><path d="M20 29v6m-9 0h18" /></>,
};

/** Os aparelhos com ícone. `selected` marca o guia aberto; `counts` mostra quantos estão ativos. */
export default function DeviceGrid({ selected, onPick, counts }) {
  return (
    <div className="dv-grid">
      {DEVICES.map((d) => {
        const active = counts ? d.counts.reduce((sum, id) => sum + (counts[id]?.active || 0), 0) : 0;
        return (
          <button type="button" key={d.id} className={`dv-card ${selected === d.id ? 'is-on' : ''}`} aria-pressed={selected === undefined ? undefined : selected === d.id} onClick={() => onPick(d.id)}>
            <span className="dv-ic">
              {d.id === 'roku' ? <img src={arte} alt="" />
                : <svg viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">{SYMBOLS[d.id] || SYMBOLS.screen}</svg>}
            </span>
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
