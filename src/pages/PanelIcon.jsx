import { useEffect, useState } from 'react';
import { knownIcons, panelIcons } from '../sigma-direct.js';
import neey from '../assets/paineis/neey.png';
import { Icon } from '../icons.jsx';

// Para pôr o logotipo de outro painel: salve a imagem quadrada em src/assets/paineis e acrescente aqui.
const LOGO = { neey };
// Sem logotipo: um desenho do que aquele tipo é, com a cor dele.
const DRAWN = {
  login: [345, 'list-video'], deadpool: [0, 'monitor'], xui: [32, 'server'], xtream: [205, 'monitor'], sigma: [160, 'Σ'], sigma_login: [160, 'Σ'], painel_api: [185, 'monitor'], activation: [262, 'zap'],
  client_api: [290, 'key-round'], chatbot: [135, 'message-circle'], custom: [222, 'sliders-horizontal'], navegador: [200, 'monitor'],
};

/** Ícone que o próprio painel publica: o primeiro que carregar. Enquanto não carrega, ou sem nenhum, fica o desenho do tipo. */
function OwnIcon({ host, size, children }) {
  const [list, setList] = useState(() => knownIcons(host) || []); const [n, setN] = useState(0); const [ok, setOk] = useState(false);
  useEffect(() => { let on = true; panelIcons(host).then((l) => { if (on) setList((old) => { if (old.join() === l.join()) return old; setN(0); setOk(false); return l; }); }, () => {}); return () => { on = false; }; }, [host]);
  const img = list[n] && <img src={list[n]} alt="" referrerPolicy="no-referrer" onLoad={() => setOk(true)} onError={() => { setOk(false); setN(n + 1); }} />;
  return <>{!ok && children}{img && <span className="pi pi-own" style={{ '--pi': `${size}px` }} hidden={!ok} aria-hidden="true">{img}</span>}</>;
}

/** O desenho e o endereço de um painel cadastrado. Pela API do DeltaTV, é o ícone do painel da revenda (Sigma ou outro), e não o da ligação. */
export const iconOf = (p) => (p.type === 'painel_api' ? { type: p.panelName === 'sigma' ? 'sigma' : 'painel_api', host: p.host || '' } : { type: p.type });
/** Ícone de um painel IPTV pelo tipo dele. Só enfeite: o nome sempre aparece ao lado. `host`: usa o ícone do próprio painel, se ele tiver. */
export default function PanelIcon({ type, size = 44, host = '' }) {
  if (host) return <OwnIcon key={host} host={host} size={size}><PanelIcon type={type} size={size} /></OwnIcon>;
  if (LOGO[type]) return <span className="pi" style={{ '--pi': `${size}px` }} aria-hidden="true"><img src={LOGO[type]} alt="" /></span>;
  const [hue, mark] = DRAWN[type] || [222, 'layers'];
  return <span className="pi pi-drawn" style={{ '--pi': `${size}px`, '--h': hue }} aria-hidden="true">{mark.length === 1 ? <b>{mark}</b> : <Icon name={mark} />}</span>;
}
