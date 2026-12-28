/**
 * Peças de desenho dos banners (canvas 2D). Tudo em pixels do banner final; a prévia usa o mesmo desenho com escala.
 * Só recursos que o Safari do iPhone também tem: o desfoque é feito reduzindo e ampliando a imagem, sem ctx.filter.
 */
import { ler } from './foco.js';

export const FONTS = { anton: 'BannerAnton', bebas: 'BannerBebas', mont: 'BannerMontserrat', play: 'BannerPlayfair' };
const FALL = { anton: 'Impact, sans-serif', bebas: 'Impact, sans-serif', mont: 'Geist, Inter, sans-serif', play: 'Georgia, serif' };
export const setFont = (c, f, size, weight = 400) => { c.font = `${weight} ${size}px ${FONTS[f]}, ${FALL[f]}`; };

/* ---------- cor ---------- */
export const hsl = (h, s, l, a = 1) => `hsla(${Math.round(h)}, ${Math.round(s)}%, ${Math.round(l)}%, ${a})`;
export function hexToHsl(hex) {
  const n = parseInt(hex.slice(1), 16); const [r, g, b] = [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, l = (mx + mn) / 2;
  const h = !d ? 0 : mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h * 60, d ? (100 * d) / (1 - Math.abs(2 * l - 1)) : 0, l * 100];
}
/** Do tom principal saem o fundo escuro, o claro e o texto que se lê em cima do botão. */
export function palette([h, s, l]) {
  const amber = h > 38 && h < 95; const L = Math.max(amber ? 50 : 46, Math.min(amber ? 58 : 60, l)); const S = Math.min(92, Math.max(s, s < 12 ? 0 : 62)); const light = amber || (h > 95 && h < 190 && L > 47) || s < 12;
  return { h, s: S, a: hsl(h, S, L), a2: hsl(h + 24, S, Math.max(34, L - 12)), hi: hsl(h, Math.min(95, S + 6), 74), deep: hsl(h, S * 0.62, 7.5), mid: hsl(h, S * 0.6, 17), on: light ? hsl(h, 60, 9) : '#fff', deepA: (a) => hsl(h, S * 0.62, 7.5, a), aA: (a) => hsl(h, S, L, a), midA: (a) => hsl(h, S * 0.6, 17, a) };
}
const work = (w, h) => { const k = document.createElement('canvas'); k.width = Math.max(1, Math.round(w)); k.height = Math.max(1, Math.round(h)); return k; };
/** Cor viva que mais aparece na imagem, ou null se ela é quase cinza. */
export function mainColor(img) {
  const k = work(56, 56 * (img.height / img.width)); const c = k.getContext('2d', { willReadFrequently: true }); c.drawImage(img, 0, 0, k.width, k.height); const { data } = c.getImageData(0, 0, k.width, k.height); const bin = Array.from({ length: 24 }, () => [0, 0, 0, 0]);
  for (let i = 0; i < data.length; i += 4) { const [h, s, l] = hexToHsl(`#${((1 << 24) | (data[i] << 16) | (data[i + 1] << 8) | data[i + 2]).toString(16).slice(1)}`); if (s < 22 || l < 14 || l > 90) continue; const w = (s / 100) ** 1.4 * (1 - Math.abs(l - 52) / 60); if (w <= 0) continue; const b = bin[Math.floor(h / 15) % 24]; b[0] += w; b[1] += h * w; b[2] += s * w; b[3] += l * w; }
  const soma = (i) => bin[i][0] + 0.5 * (bin[(i + 1) % 24][0] + bin[(i + 23) % 24][0]); let top = 0; for (let i = 1; i < 24; i += 1) if (soma(i) > soma(top)) top = i;
  const b = bin[top]; return b[0] < k.width * k.height * 0.006 ? null : [b[1] / b[0], Math.max(66, b[2] / b[0]), 54];
}
/** Claridade média do que está pintado: a logo escura do filme some no fundo escuro. */
export function luminance(img) {
  const k = work(80, Math.max(8, 80 * (img.height / img.width))); const c = k.getContext('2d', { willReadFrequently: true }); c.drawImage(img, 0, 0, k.width, k.height); const { data } = c.getImageData(0, 0, k.width, k.height); let n = 0, t = 0;
  for (let i = 0; i < data.length; i += 4) { const a = data[i + 3] / 255; n += a; t += a * (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255; } return n ? t / n : 1;
}
export function tint(img, color) { const k = work(img.width, img.height); const c = k.getContext('2d'); c.drawImage(img, 0, 0); c.globalCompositeOperation = 'source-in'; c.fillStyle = color; c.fillRect(0, 0, k.width, k.height); return k; }

/* ---------- formas ---------- */
export function rr(c, x, y, w, h, r = 0) { const [a, b, d, e] = Array.isArray(r) ? r : [r, r, r, r]; const m = Math.min(w, h) / 2; const [p, q, s, t] = [a, b, d, e].map((v) => Math.min(v, m)); c.beginPath(); c.moveTo(x + p, y); c.lineTo(x + w - q, y); c.arcTo(x + w, y, x + w, y + q, q); c.lineTo(x + w, y + h - s); c.arcTo(x + w, y + h, x + w - s, y + h, s); c.lineTo(x + t, y + h); c.arcTo(x, y + h, x, y + h - t, t); c.lineTo(x, y + p); c.arcTo(x, y, x + p, y, p); c.closePath(); }
export const poly = (c, pts) => { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); };
export function linear(c, x0, y0, x1, y1, stops) { const g = c.createLinearGradient(x0, y0, x1, y1); stops.forEach(([p, v]) => g.addColorStop(p, v)); return g; }
export function radial(c, x, y, r, stops) { const g = c.createRadialGradient(x, y, 0, x, y, r); stops.forEach(([p, v]) => g.addColorStop(p, v)); return g; }
/** Preenche o quadro com a imagem, sem deformar. fy menor = mostra mais o alto (rostos). */
export function cover(c, img, x, y, w, h, { fx = null, fy = 0.3, zoom = 1 } = {}) {
  const k = Math.max(w / img.width, h / img.height) * zoom; const sw = w / k, sh = h / k; fx ??= sw < img.width * 0.94 ? ler(img).x(sw / img.width) : 0.5; // corte lateral: segue o assunto da imagem
  c.imageSmoothingQuality = 'high'; c.drawImage(img, (img.width - sw) * fx, (img.height - sh) * fy, sw, sh, x, y, w, h);
}
/** Imagem desfocada de verdade, ampliada em etapas para não aparecer quadriculado. */
export function blurred(c, img, x, y, w, h, { forca = 1, fy = 0.35 } = {}) {
  let k = work(Math.max(12, 44 / forca), Math.max(12, (44 / forca) * (h / w))); let d = k.getContext('2d'); d.imageSmoothingQuality = 'high'; cover(d, img, 0, 0, k.width, k.height, { fy });
  for (let i = 0; i < 3; i += 1) { const n = work(k.width * 2, k.height * 2); d = n.getContext('2d'); d.imageSmoothingQuality = 'high'; d.drawImage(k, 0, 0, n.width, n.height); d.globalAlpha = 0.5; d.drawImage(k, -1, -1, n.width + 2, n.height + 2); k = n; }
  c.imageSmoothingQuality = 'high'; c.drawImage(k, x, y, w, h);
}
export function shadow(c, blur, dy, color, fn) { c.save(); c.shadowColor = color; const m = c.getTransform(), k = Math.hypot(m.a, m.b); c.shadowBlur = blur * k; c.shadowOffsetY = dy * k; fn(); c.restore(); }
/** Quadro com a imagem dentro, cantos redondos, sombra e filete. */
export function frame(c, img, x, y, w, h, { r = 26, sombra = 60, cor = 'rgba(0,0,0,.6)', filete = 'rgba(255,255,255,.22)', fy = 0.3, larg = 2 } = {}) {
  if (sombra) shadow(c, sombra, sombra * 0.4, cor, () => { rr(c, x, y, w, h, r); c.fillStyle = '#111'; c.fill(); });
  c.save(); rr(c, x, y, w, h, r); c.clip(); cover(c, img, x, y, w, h, { fy }); c.restore(); if (filete) { rr(c, x + larg / 2, y + larg / 2, w - larg, h - larg, r); c.strokeStyle = filete; c.lineWidth = larg; c.stroke(); }
}
/** Grão leve: tira o aspecto liso dos degradês. */
let noise = null;
export function grain(c, W, H, a = 0.05) {
  if (!noise) { noise = work(220, 220); const d = noise.getContext('2d'); const im = d.createImageData(220, 220); let s = 7; for (let i = 0; i < im.data.length; i += 4) { s = (s * 16807) % 2147483647; const v = s % 255; im.data[i] = v; im.data[i + 1] = v; im.data[i + 2] = v; im.data[i + 3] = 255; } d.putImageData(im, 0, 0); }
  c.save(); c.globalAlpha = a; c.globalCompositeOperation = 'overlay'; c.fillStyle = c.createPattern(noise, 'repeat'); c.fillRect(0, 0, W, H); c.restore();
}

/* ---------- texto ---------- */
export const wide = (c, s, track = 0) => { if (!track) return c.measureText(s).width; let w = 0; for (const ch of s) w += c.measureText(ch).width + track; return Math.max(0, w - track); };
/** Escreve com espaço entre letras (o canvas do iPhone não tem letterSpacing). */
export function say(c, s, x, y, { align = 'left', track = 0, stroke = 0 } = {}) {
  c.textBaseline = 'alphabetic'; c.textAlign = 'left'; const w = wide(c, s, track); let at = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x; const put = (t, px) => (stroke ? c.strokeText(t, px, y) : c.fillText(t, px, y)); if (stroke) { c.lineWidth = stroke; c.lineJoin = 'round'; }
  if (!track) { put(s, at); return w; } for (const ch of s) { put(ch, at); at += c.measureText(ch).width + track; } return w;
}
export function wrap(c, s, w, max = 99, track = 0) {
  const out = []; let line = ''; const words = s.split(/[ \n\t]+/).filter(Boolean);
  for (let i = 0; i < words.length; i += 1) { const t = line ? `${line} ${words[i]}` : words[i]; if (!line || wide(c, t, track) <= w) { line = t; continue; } out.push(line); line = words[i]; if (out.length === max) { let l = out[max - 1]; while (l && wide(c, `${l}…`, track) > w) l = l.replace(/\s*\S+$/, ''); out[max - 1] = `${l.replace(/[\s,;:.–-]+$/, '')}…`; return out; } }
  if (line) out.push(line); return out;
}
/** Maior tamanho em que o texto cabe na largura, na quantidade de linhas e na altura. Prefere linhas de tamanho parecido. */
export function fit(c, s, { w, font, weight = 400, max, min = 30, lines = 3, lead = 1, h = Infinity, track = 0 }) {
  for (let size = max; ; size -= 2) {
    setFont(c, font, size, weight); const t = track * size; const words = s.split(/\s+/); const solta = words.some((x) => wide(c, x, t) > w);
    if (!solta || size <= min) { let ls = wrap(c, s, w, 99, t); if ((ls.length <= lines && ls.length * size * lead <= h) || size <= min) { if (ls.length > lines) ls = wrap(c, s, w, lines, t); else if (ls.length > 1) { let lo = w * 0.4, hi = w; for (let i = 0; i < 9; i += 1) { const m = (lo + hi) / 2; if (words.every((x) => wide(c, x, t) <= m) && wrap(c, s, m, 99, t).length <= ls.length) hi = m; else lo = m; } ls = wrap(c, s, hi, 99, t); } return { size, lines: ls, track: t, w: Math.max(...ls.map((l) => wide(c, l, t))) }; } }
  }
}
/* ---------- ícones simples ---------- */
export function star(c, x, y, r, fill) { c.beginPath(); for (let i = 0; i < 10; i += 1) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.45 : r; c.lineTo(x + q * Math.cos(a), y + q * Math.sin(a)); } c.closePath(); c.fillStyle = fill; c.fill(); }
export function play(c, x, y, r, fill) { c.beginPath(); c.moveTo(x - r * 0.62, y - r * 0.86); c.lineTo(x + r * 0.9, y); c.lineTo(x - r * 0.62, y + r * 0.86); c.closePath(); c.fillStyle = fill; c.lineJoin = 'round'; c.strokeStyle = fill; c.lineWidth = r * 0.28; c.stroke(); c.fill(); }
export function chat(c, x, y, r, color) { c.save(); c.strokeStyle = color; c.lineWidth = r * 0.24; c.lineJoin = 'round'; c.lineCap = 'round'; c.beginPath(); c.arc(x, y, r * 0.86, Math.PI * 0.78, Math.PI * 2.62); c.lineTo(x - r * 0.98, y + r * 0.98); c.closePath(); c.stroke(); c.fillStyle = color; for (const d of [-0.36, 0, 0.36]) { c.beginPath(); c.arc(x + d * r, y, r * 0.11, 0, 7); c.fill(); } c.restore(); }
