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
  if (contrast(c.text, c.accent) < 2.5) return 'O texto dos botões fica difícil de ler sobre a cor de destaque. Escolha um tom mais escuro.';
  return null;
}

const none = { accent: null, background: null, panel: null, card: null, text: null };
export const PALETTES = [
  ['Padrão', none],
  ['Azul', { accent: '#2563EB', background: '#07101F', panel: '#0C1830', card: '#12213F', text: null }],
  ['Ciano', { accent: '#0E7490', background: '#06141A', panel: '#0B1F27', card: '#112B35', text: null }],
  ['Verde', { accent: '#047857', background: '#06140F', panel: '#0B2018', card: '#112C22', text: null }],
  ['Vermelho', { accent: '#C81E1E', background: '#140808', panel: '#1F0D0D', card: '#2B1313', text: null }],
  ['Dourado', { accent: '#A16207', background: '#120E06', panel: '#1D170B', card: '#292011', text: null }],
  ['Rosa', { accent: '#BE185D', background: '#15070F', panel: '#210C18', card: '#2E1222', text: null }],
  ['Preto', { accent: '#4B5563', background: '#000000', panel: '#0B0B0D', card: '#17171A', text: null }],
];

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
