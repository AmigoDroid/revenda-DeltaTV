/** "Personalizar Sistema": imagens e cores do tema dos aplicativos. As regras de cor são as mesmas do servidor. */
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const luminance = (hex) => {
  const [r, g, b] = rgb(hex).map((v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return r * 0.2126 + g * 0.7152 + b * 0.0722;
};
const contrast = (a, b) => { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
/** Mistura t (0 a 1) de b em a (a mesma conta do app). */
export const mix = (a, b, t) => { const y = rgb(b); return `rgb(${rgb(a).map((v, i) => Math.trunc(v * (1 - t) + y[i] * t)).join(', ')})`; };
export const rgba = (hex, alpha) => `rgba(${rgb(hex).join(', ')}, ${alpha})`;

/** Mensagem do problema de leitura, ou null. */
export function colorProblem(c) {
  for (const [key, label] of [['background', 'do fundo'], ['panel', 'do menu'], ['card', 'dos cartões']]) {
    if (contrast(c[key], '#FFFFFF') < 6) return `Escolha uma cor mais escura para a cor ${label}: os ícones do app são claros.`;
    if (contrast(c.text, c[key]) < 4.5) return `O texto fica difícil de ler sobre a cor ${label}. Escolha um texto mais claro.`;
  }
  if (c.cursor && (contrast(c.cursor, c.background) < 3 || contrast(c.cursor, c.card) < 2.5)) return 'O cursor quase não aparece sobre o fundo e os cartões. Escolha uma cor mais clara para ele.';
  if (contrast(c.text, c.accent) < 2.5) return 'O texto dos botões fica difícil de ler sobre a cor de destaque. Escolha um tom mais escuro.';
  return null;
}

const none = { accent: null, background: null, panel: null, card: null, text: null, cursor: null };
/* Paletas prontas. Calculadas com a mesma claridade em cada papel (fundo < menu < cartão < destaque < cursor), para todas terem a mesma
   leitura: texto branco no botão com contraste de 4,5 ou mais, e cursor bem visível sobre os cartões. */
export const PALETTE_GROUPS = [
  ['Uma cor', [
    ['Padrão', none],
    ['Roxo', { accent: '#864BF7', background: '#090818', panel: '#111024', card: '#1E1D36', text: null, cursor: '#C0B0FE' }],
    ['Violeta', { accent: '#9D40E8', background: '#0C0716', panel: '#160E22', card: '#241B34', text: null, cursor: '#D1A9FF' }],
    ['Índigo', { accent: '#5862E8', background: '#060819', panel: '#0E1124', card: '#1A1E37', text: null, cursor: '#ABB9FE' }],
    ['Azul', { accent: '#2C6BE7', background: '#040A19', panel: '#091224', card: '#142037', text: null, cursor: '#91C1FF' }],
    ['Azul-céu', { accent: '#0277B0', background: '#020B16', panel: '#051421', card: '#0E2232', text: null, cursor: '#69CAFF' }],
    ['Ciano', { accent: '#017D93', background: '#000C12', panel: '#01161D', card: '#07252D', text: null, cursor: '#2AD5E5' }],
    ['Turquesa', { accent: '#077F7A', background: '#000D0D', panel: '#011717', card: '#072626', text: null, cursor: '#37D8C9' }],
    ['Esmeralda', { accent: '#08825A', background: '#010E08', panel: '#041710', card: '#0D261D', text: null, cursor: '#30DE97' }],
    ['Verde', { accent: '#048322', background: '#040D05', panel: '#09160C', card: '#142518', text: null, cursor: '#59DE65' }],
    ['Oliva', { accent: '#6A7912', background: '#0A0B03', panel: '#121408', card: '#202213', text: null, cursor: '#B5CB33' }],
    ['Dourado', { accent: '#9A6804', background: '#0F0903', panel: '#181108', card: '#271F13', text: null, cursor: '#EDB417' }],
    ['Laranja', { accent: '#BE4E03', background: '#110804', panel: '#1B0F0A', card: '#2B1C16', text: null, cursor: '#FFA666' }],
    ['Vermelho', { accent: '#DA2A2A', background: '#130606', panel: '#1E0D0D', card: '#2F1919', text: null, cursor: '#FE7871' }],
    ['Vinho', { accent: '#C64161', background: '#140508', panel: '#1F0C11', card: '#31181E', text: null, cursor: '#FE748F' }],
    ['Rosa', { accent: '#CF2A7F', background: '#13050C', panel: '#1E0C15', card: '#2F1823', text: null, cursor: '#FD6BB9' }],
    ['Magenta', { accent: '#C030BA', background: '#110612', panel: '#1B0C1C', card: '#2B192C', text: null, cursor: '#FF8DF6' }],
  ]],
  ['Duas cores', [
    ['Noite dourada', { accent: '#406FCA', background: '#040A17', panel: '#091223', card: '#152035', text: null, cursor: '#EDB417' }],
    ['Neon', { accent: '#9445EF', background: '#080818', panel: '#0F1024', card: '#1C1D36', text: null, cursor: '#06D8D9' }],
    ['Pôr do sol', { accent: '#D03930', background: '#0F0615', panel: '#180D20', card: '#271A31', text: null, cursor: '#FEA849' }],
    ['Oceano', { accent: '#017AAA', background: '#010B18', panel: '#041424', card: '#0D2236', text: null, cursor: '#04DEAE' }],
    ['Floresta', { accent: '#1C8246', background: '#010D08', panel: '#05170F', card: '#0E261C', text: null, cursor: '#C5C605' }],
    ['Vulcão', { accent: '#D03A2A', background: '#0F0808', panel: '#191010', card: '#291D1D', text: null, cursor: '#FFA659' }],
    ['Aurora', { accent: '#008164', background: '#070918', panel: '#0E1124', card: '#1A1E36', text: null, cursor: '#EC98FF' }],
    ['Realeza', { accent: '#8C51DA', background: '#0A0718', panel: '#130F23', card: '#201C35', text: null, cursor: '#EAB532' }],
  ]],
  ['Neutras', [
    ['Grafite', { accent: '#677183', background: '#080A0E', panel: '#101317', card: '#1E2126', text: null, cursor: '#B3BED2' }],
    ['Preto e azul', { accent: '#0B6DE5', background: '#000000', panel: '#0E0E0E', card: '#1C1C1C', text: null, cursor: '#89C3FE' }],
    ['Preto e vermelho', { accent: '#DA2A2A', background: '#000000', panel: '#0E0E0E', card: '#1C1C1C', text: null, cursor: '#FE796D' }],
    ['Preto e verde', { accent: '#05843C', background: '#000000', panel: '#0E0E0E', card: '#1C1C1C', text: null, cursor: '#3CE074' }],
    ['Preto e dourado', { accent: '#966A01', background: '#000000', panel: '#0E0E0E', card: '#1C1C1C', text: null, cursor: '#E8B616' }],
    ['Preto e branco', { accent: '#727272', background: '#000000', panel: '#0E0E0E', card: '#1C1C1C', text: null, cursor: '#F5F5F5' }],
  ]],
];

/** Cores rápidas do cursor (todas visíveis sobre qualquer paleta pronta). */
export const CURSORS = [['Branco', '#F5F5F5'], ['Dourado', '#EDB417'], ['Laranja', '#FFA666'], ['Coral', '#FF7B70'], ['Rosa', '#FF98CA'],
  ['Lilás', '#C0B0FE'], ['Azul', '#91C1FF'], ['Ciano', '#2AD5E5'], ['Verde-água', '#04DEAE'], ['Verde', '#59DE65'], ['Limão', '#C5C605']];

const MAX = 900 * 1024;
const toBlob = (canvas, type, quality) => new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Não foi possível preparar a imagem.'))), type, quality));

/** Parte da logo que tem desenho: tira a margem transparente, senão ela ficaria minúscula no espaço fixo do app. */
function visibleArea(img) {
  const k = Math.min(1, 1000 / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * k)), h = Math.max(1, Math.round(img.naturalHeight * k));
  const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
  const c = canvas.getContext('2d', { willReadFrequently: true }); c.drawImage(img, 0, 0, w, h);
  const { data } = c.getImageData(0, 0, w, h);
  let x1 = w, y1 = h, x2 = -1, y2 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (data[(y * w + x) * 4 + 3] > 12) { if (x < x1) x1 = x; if (x > x2) x2 = x; if (y < y1) y1 = y; if (y > y2) y2 = y; }
  if (x2 < 0) throw new Error('Esta logo está totalmente transparente. Escolha outra.');
  const x = Math.floor(x1 / k), y = Math.floor(y1 / k);
  return { x, y, w: Math.min(img.naturalWidth, Math.ceil((x2 + 1) / k)) - x, h: Math.min(img.naturalHeight, Math.ceil((y2 + 1) / k)) - y };
}

/** Reduz a imagem no navegador antes de enviar. A logo continua PNG (mantém a transparência); o fundo vira JPEG. */
export async function prepareThemeImage(file, kind) {
  if (!file || !/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error('Escolha uma imagem JPG, PNG ou WebP.');
  if (file.size > 25 * 1024 * 1024) throw new Error('A imagem é muito grande. Escolha uma de até 25 MB.');
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('Não foi possível abrir esta imagem. Tente outra.'));
      i.src = url;
    });
    const logo = kind === 'logo';
    const area = logo ? visibleArea(img) : { x: 0, y: 0, w: img.naturalWidth, h: img.naturalHeight };
    const longest = Math.max(area.w, area.h);
    if (longest < (logo ? 32 : 320)) throw new Error(`Imagem pequena demais: use pelo menos ${logo ? 32 : 320} pixels.`);
    let side = Math.min(longest, logo ? 800 : 1920);
    for (let quality = 0.88; ; quality -= 0.12, side = Math.round(side * 0.82)) {
      const k = side / longest;
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(area.w * k));
      canvas.height = Math.max(1, Math.round(area.h * k));
      const c = canvas.getContext('2d');
      if (!logo) { c.fillStyle = '#000'; c.fillRect(0, 0, canvas.width, canvas.height); }
      c.imageSmoothingQuality = 'high';
      c.drawImage(img, area.x, area.y, area.w, area.h, 0, 0, canvas.width, canvas.height);
      const blob = await toBlob(canvas, logo ? 'image/png' : 'image/jpeg', Math.max(quality, 0.5));
      if (blob.size <= MAX) return blob;
      if (side < 200) throw new Error('Não foi possível reduzir esta imagem. Tente outra.');
    }
  } finally { URL.revokeObjectURL(url); }
}
