/** Junta tudo: fontes, imagens do TMDB e o desenho no canvas. */
import anton from '../assets/banner/anton.woff2?url';
import bebas from '../assets/banner/bebas.woff2?url';
import montserrat from '../assets/banner/montserrat.woff2?url';
import playfair from '../assets/banner/playfair.woff2?url';
import { rpBlob } from '../api.js';
import { FONTS, hexToHsl, luminance, mainColor, palette } from './draw.js';
import { area } from './base.js';

let fonts = null;
export const loadFonts = () => fonts ||= Promise.all([[FONTS.anton, anton, '400'], [FONTS.bebas, bebas, '400'], [FONTS.mont, montserrat, '100 900'], [FONTS.play, playfair, '400 900']]
  .map(async ([name, url, weight]) => { const f = new FontFace(name, `url(${url})`, { weight }); document.fonts.add(await f.load()); })).catch((e) => { fonts = null; throw e; });

/* ---------- imagens ---------- */
const DIRECT = 'https://image.tmdb.org/t/p'; export const thumb = (file, size = 'w342') => `${DIRECT}/${size}/${file}`;
const MAX = 140; const kept = new Map(); let direct = true; // direto do TMDB; se este navegador não alcança, passa pelo nosso servidor
async function open(blob) { const url = URL.createObjectURL(blob); try { const i = new Image(); i.src = url; await i.decode(); return i; } finally { setTimeout(() => URL.revokeObjectURL(url), 30_000); } }
async function fetchImage(file, size) {
  if (direct) { try { const r = await fetch(thumb(file, size), { mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(20_000) }); if (r.ok) return open(await r.blob()); if (r.status !== 404) direct = false; } catch { direct = false; } }
  return open(await rpBlob(`/banners/image/${size === 'original' ? 'w1280' : /^w(154|300)$/.test(size) ? 'w342' : size}/${file}`));
}
/** Imagem pronta para o canvas, guardada para trocar de modelo sem baixar de novo. */
export function tmdb(file, size, guardar = true) {
  const key = `${size}/${file}`; if (kept.has(key)) { const v = kept.get(key); kept.delete(key); kept.set(key, v); return v; }
  const p = fetchImage(file, size); if (!guardar) return p; kept.set(key, p); p.catch(() => kept.delete(key)); if (kept.size > MAX) kept.delete(kept.keys().next().value); return p;
}
export const openUrl = async (url) => { const r = await fetch(url, { credentials: 'omit' }); if (!r.ok) throw new Error('imagem'); return open(await r.blob()); };
/** A logo da revenda tem fundo transparente? Então entra solta, sem a caixinha. */
export function isCutout(img) { const k = document.createElement('canvas'); k.width = 24; k.height = 24; const c = k.getContext('2d', { willReadFrequently: true }); c.drawImage(img, 0, 0, 24, 24); const { data } = c.getImageData(0, 0, 24, 24); if ([0, 23, 552, 575].filter((i) => data[i * 4 + 3] < 40).length >= 3) return true; let vazio = 0; for (let i = 3; i < data.length; i += 4) if (data[i] < 90) vazio += 1; return vazio > 86; } // cantos vazios, ou mais de 15% da imagem (logo recortada rente às letras)
export { luminance };

/* ---------- cor ---------- */
export const TONS = { roxo: '#7c3aed', azul: '#2563eb', ciano: '#06b6d4', verde: '#16a34a', dourado: '#eab308', laranja: '#f97316', vermelho: '#dc2626', rosa: '#db2777' };
/** cor: 'auto' (tirada da imagem), 'revenda' ou um dos TONS. */
export function paletteFor(cor, img, daRevenda = 'roxo') {
  const t = cor === 'auto' ? img && (img.cor ??= mainColor(img) || false) : null;
  return palette(t || hexToHsl(TONS[cor === 'auto' || cor === 'revenda' ? daRevenda : cor] || TONS.roxo));
}

/** Desenha um banner. `largura`: tamanho em pixels da saída (a prévia pequena usa o mesmo desenho). */
export function paint(canvas, { model, format, d, itens, img, o, pal, largura = format.w }) {
  const k = largura / format.w; canvas.width = Math.round(format.w * k); canvas.height = Math.round(format.h * k); const c = canvas.getContext('2d'); c.setTransform(k, 0, 0, k, 0, 0);
  model.draw({ c, W: format.w, H: format.h, d, itens, img: img || {}, o, pal, ...area(format.w, format.h) }); return canvas;
}
export const toBlob = (canvas, type = 'image/jpeg') => new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error('Não consegui gerar a imagem neste aparelho. Tente outro formato.'))), type, 0.93));
