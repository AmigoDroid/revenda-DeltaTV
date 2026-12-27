import neey from '../assets/paineis/neey.png';
import { Icon } from '../icons.jsx';

// Para pôr o logotipo de outro painel: salve a imagem quadrada em src/assets/paineis e acrescente aqui.
const LOGO = { neey };
// Sem logotipo: um desenho do que aquele tipo é, com a cor dele.
const DRAWN = {
  login: [345, 'list-video'], xui: [32, 'server'], xtream: [205, 'monitor'], sigma: [160, 'Σ'], sigma_login: [160, 'Σ'], activation: [262, 'zap'],
  client_api: [290, 'key-round'], chatbot: [135, 'message-circle'], custom: [222, 'sliders-horizontal'], navegador: [200, 'monitor'],
};

/** Ícone de um painel IPTV pelo tipo dele. Só enfeite: o nome sempre aparece ao lado. */
export default function PanelIcon({ type, size = 44 }) {
  if (LOGO[type]) return <span className="pi" style={{ '--pi': `${size}px` }} aria-hidden="true"><img src={LOGO[type]} alt="" /></span>;
  const [hue, mark] = DRAWN[type] || [222, 'layers'];
  return <span className="pi pi-drawn" style={{ '--pi': `${size}px`, '--h': hue }} aria-hidden="true">{mark.length === 1 ? <b>{mark}</b> : <Icon name={mark} />}</span>;
}
