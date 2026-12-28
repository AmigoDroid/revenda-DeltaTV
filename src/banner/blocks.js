/** Blocos que os modelos empilham: título, dados, sinopse, selo, botão e marca da revenda. Cada um sabe o próprio tamanho antes de ser desenhado. */
import { chat, cover, fit, play, rr, say, setFont, star, tint, wide, wrap } from './draw.js';

export const AGE = { L: '#0c9f4a', AL: '#0c9f4a', 10: '#1187c9', 12: '#e8b900', 14: '#ea7a12', 16: '#d81f2a', 18: '#141414' };
export const nota = (v) => Number(v).toFixed(1).replace('.', ',');
export const duracao = (m) => (m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? String(m % 60).padStart(2, '0') : ''}` : `${m}min`);
const at = (align, x, w, bw) => (align === 'center' ? x + (w - bw) / 2 : align === 'right' ? x + w - bw : x);

/** Empilha os blocos e devolve [topo, fim]. `base`: y do fim (cresce para cima); senão `y` é o topo. */
export function pilha(S, blocks, { x, w, y = null, base = null, align = 'left' }) {
  const list = blocks.filter(Boolean); const h = list.reduce((n, b, i) => n + b.h + (i < list.length - 1 ? b.mb ?? 24 : 0), 0); let py = base == null ? y : base - h; const top = py;
  for (const b of list) { b.draw(at(align, x, w, b.w), py); py += b.h + (b.mb ?? 24); } return [top, top + h];
}
export const altura = (blocks) => blocks.filter(Boolean).reduce((n, b, i, l) => n + b.h + (i < l.length - 1 ? b.mb ?? 24 : 0), 0);

export function titulo(S, { w, maxH = 300, font = 'mont', weight = 900, color = '#fff', align = 'left', lines = 3, max = 120, min = 40, upper = font !== 'play', lead = null, mb = 22, claro = false, logo = true, glow = null, texto = null }) {
  const { c, o, img, d } = S;
  if (logo && o.logoFilme && img.logo && !texto) { // logo oficial do filme; escura em fundo escuro (ou branca em fundo claro) é pintada
    const L = img.logo; const k = Math.min(w / L.width, maxH / L.height, 3); const lw = L.width * k, lh = L.height * k; const pic = !claro && img.logoLuz < 0.3 ? img.logoClara ||= tint(L, '#fff') : claro && img.logoLuz > 0.62 ? img.logoEscura ||= tint(L, '#17131f') : L;
    return { w: lw, h: lh, mb: mb + 8, draw: (x, y) => { c.save(); if (!claro) { const m = c.getTransform(), z = Math.hypot(m.a, m.b); c.shadowColor = glow || 'rgba(0,0,0,.55)'; c.shadowBlur = 28 * z; } c.imageSmoothingQuality = 'high'; c.drawImage(pic, x, y, lw, lh); c.restore(); } };
  }
  const s = upper ? (texto || d.title).toLocaleUpperCase('pt-BR') : texto || d.title; const L = lead ?? (font === 'anton' ? 1.08 : font === 'bebas' ? 0.94 : font === 'play' ? 1.06 : 1.0); const f = fit(c, s, { w, font, weight, max, min, lines, lead: L, h: maxH, track: font === 'mont' ? -0.02 : 0 });
  const cap = font === 'play' ? 0.78 : font === 'anton' ? 0.86 : 0.72; const ac = font === 'anton' && /[ÁÀÂÃÉÊÍÓÔÕÚ]/.test(f.lines[0]) ? f.size * 0.12 : 0; const h = ac + (f.lines.length - 1) * f.size * L + f.size * cap; // acento alto não encosta no que está em cima
  return { w: f.w, h, mb: mb + f.size * 0.1, size: f.size, draw: (x, y) => { c.save(); if (glow) { const m = c.getTransform(); c.shadowColor = glow; c.shadowBlur = 42 * Math.hypot(m.a, m.b); } setFont(c, font, f.size, weight); c.fillStyle = color; f.lines.forEach((l, i) => say(c, l, at(align, x, f.w, wide(c, l, f.track)), y + ac + f.size * cap + i * f.size * L, { track: f.track })); c.restore(); } };
}

export function texto(S, s, { w, size = 32, weight = 500, font = 'mont', color = 'rgba(255,255,255,.86)', lines = 3, lead = 1.42, align = 'left', track = 0, upper = false, mb }) {
  if (!s) return null; const { c } = S; setFont(c, font, size, weight); const ls = wrap(c, upper ? s.toLocaleUpperCase('pt-BR') : s, w, lines, track); const bw = Math.max(...ls.map((l) => wide(c, l, track)));
  return { w: bw, h: size * 0.76 + (ls.length - 1) * size * lead + size * 0.12, mb, draw: (x, y) => { setFont(c, font, size, weight); c.fillStyle = color; ls.forEach((l, i) => say(c, l, at(align, x, bw, wide(c, l, track)), y + size * 0.76 + i * size * lead, { track })); } };
}
/** Texto de apoio: a frase de efeito (maior e curta) ou a sinopse, conforme a escolha. */
export const sinopse = (S, p) => (S.o.texto === 'frase' ? texto(S, S.o.frase, { ...p, size: Math.round((p.size || 32) * 1.14), weight: 700, lines: 2, lead: 1.28 }) : S.o.texto === 'sinopse' && S.d.overview ? texto(S, S.d.overview, p) : null);

/** Nota, classificação, ano, duração e gêneros numa linha só; o que não couber sai do fim. */
export function dados(S, { w, size = 30, color = '#fff', claro = false, align = 'left', mb = 24, sem = [] }) {
  const { c, o, d, pal } = S; if (!o.dados) return null; const soft = claro ? 'rgba(23,19,31,.72)' : 'rgba(255,255,255,.88)'; const items = []; const t = (s, bold) => { setFont(c, 'mont', size, bold ? 800 : 600); return wide(c, s); };
  if (d.rating && !sem.includes('nota')) { const s = nota(d.rating); items.push([size * 1.25 + t(s, true), (x, y) => { star(c, x + size * 0.48, y, size * 0.52, claro ? pal.a2 : '#ffc83d'); setFont(c, 'mont', size, 800); c.fillStyle = color; say(c, s, x + size * 1.25, y + size * 0.35); }]); }
  if (d.age) { const b = size * 1.34; items.push([b, (x, y) => { rr(c, x, y - b / 2, b, b, size * 0.26); c.fillStyle = AGE[d.age] || '#444'; c.fill(); if (d.age === '18') { c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 2; c.stroke(); } setFont(c, 'mont', size * 0.74, 800); c.fillStyle = d.age === '12' ? '#201800' : '#fff'; say(c, d.age === 'AL' ? 'L' : d.age, x + b / 2, y + size * 0.27, { align: 'center' }); }]); }
  const plain = (s) => items.push([t(s), (x, y) => { setFont(c, 'mont', size, 600); c.fillStyle = soft; say(c, s, x, y + size * 0.35); }]);
  if (d.year) plain(d.year); if (d.minutes) plain(duracao(d.minutes)); if (d.seasons) plain(d.seasons === 1 ? '1 temporada' : `${d.seasons} temporadas`); for (const g of (d.genres || []).slice(0, 3)) plain(g);
  const gap = size * 0.72; const total = () => items.reduce((n, [q], i) => n + q + (i ? gap : 0), 0); while (items.length > 1 && total() > w) items.pop(); if (!items.length) return null;
  return { w: total(), h: size * 1.34, mb, draw: (x, y) => { let px = x; items.forEach(([q, f], i) => { if (i) { c.beginPath(); c.arc(px - gap / 2, y + size * 0.67, size * 0.07, 0, 7); c.fillStyle = soft; c.fill(); } f(px, y + size * 0.67); px += q + gap; }); } };
}

export function selo(S, { size = 27, fill = null, color = null, r = 999, font = 'mont', mb = 26, texto: s = S.o.selo, borda = null }) {
  if (!s) return null; const { c, pal } = S; const v = s.toLocaleUpperCase('pt-BR'); const tr = size * 0.09; setFont(c, font, size, 800); const tw = wide(c, v, tr); const h = size * 2.05, w = tw + size * 1.9;
  return { w, h, mb, draw: (x, y) => { rr(c, x, y, w, h, r); if (fill !== 'none') { c.fillStyle = fill || pal.a; c.fill(); } if (borda) { c.strokeStyle = borda; c.lineWidth = 3; c.stroke(); } setFont(c, font, size, 800); c.fillStyle = color || pal.on; say(c, v, x + size * 0.95, y + h / 2 + size * 0.355, { track: tr }); } };
}
export function botao(S, { size = 34, fill = null, color = null, r = 999, icone = true, mb = 30, maxW = 9999 }) {
  const { c, o, pal } = S; if (!o.cta) return null; let z = size; setFont(c, 'mont', z, 800); while (z > 20 && wide(c, o.cta) + z * (icone ? 3.4 : 2.2) > maxW) { z -= 1; setFont(c, 'mont', z, 800); } const tw = wide(c, o.cta); const h = z * 2.35, w = tw + z * (icone ? 3.4 : 2.2);
  return { w, h, mb, draw: (x, y) => { rr(c, x, y, w, h, r); c.fillStyle = fill || pal.a; c.fill(); const ink = color || pal.on; if (icone) play(c, x + z * 1.32, y + h / 2, z * 0.42, ink); setFont(c, 'mont', z, 800); c.fillStyle = ink; say(c, o.cta, x + z * (icone ? 2.25 : 1.1), y + h / 2 + z * 0.35); } };
}
/** Logo, nome e contato da revenda. Some inteiro quando a pessoa escolhe sem marca. */
export function marca(S, { size = 84, claro = false, align = 'left', mb = 28, maxW = 620, nome = true }) {
  const { c, o, img } = S; const L = o.logo && img.marca; const n = nome && o.nome ? o.nome : ''; const f = o.contato || ''; if (!L && !n && !f) return null; const ink = claro ? '#17131f' : '#fff', soft = claro ? 'rgba(23,19,31,.7)' : 'rgba(255,255,255,.82)';
  const ratio = L ? L.width / L.height : 1; const larga = ratio > 1.7; const lw = L ? Math.min(size * (larga ? 1 : 1) * ratio, maxW * (larga ? 0.62 : 0.3)) : 0; const lh = L ? lw / ratio : 0; const vaza = L && img.marcaVazada; const show = larga && L ? '' : n; // logo larga já traz o nome
  let z = size * 0.4, y2 = size * 0.32; const room = maxW - (lw ? lw + size * 0.26 : 0); const medir = () => { setFont(c, 'mont', z, 800); const a = show ? wide(c, show) : 0; setFont(c, 'mont', y2, 600); return Math.max(a, f ? wide(c, f) + y2 * 1.5 : 0); }; while (medir() > room && z > 16) { z *= 0.95; y2 *= 0.95; } const tw = medir(); const w = lw + (lw && tw ? size * 0.26 : 0) + tw;
  return { w, h: Math.max(lh, size * 0.92), mb, draw: (x, y) => { const h = Math.max(lh, size * 0.92), my = y + h / 2; if (L) { const ly = my - lh / 2; if (vaza) { c.imageSmoothingQuality = 'high'; c.drawImage(L, x, ly, lw, lh); } else { c.save(); rr(c, x, ly, lw, lh, size * 0.22); c.clip(); cover(c, L, x, ly, lw, lh, { fy: 0.5 }); c.restore(); rr(c, x, ly, lw, lh, size * 0.22); c.strokeStyle = claro ? 'rgba(23,19,31,.14)' : 'rgba(255,255,255,.24)'; c.lineWidth = 2; c.stroke(); } }
    const tx = x + (lw && tw ? lw + size * 0.26 : 0); const duas = show && f; if (show) { setFont(c, 'mont', z, 800); c.fillStyle = ink; say(c, show, tx, duas ? my - size * 0.06 : my + z * 0.35); } if (f) { const by = duas ? my + size * 0.36 : my + y2 * 0.35; chat(c, tx + y2 * 0.52, by - y2 * 0.34, y2 * 0.5, claro ? S.pal.a2 : S.pal.hi); setFont(c, 'mont', y2, 600); c.fillStyle = soft; say(c, f, tx + y2 * 1.5, by); } } };
}
/** Marca de um lado e botão do outro; se não couber lado a lado, um embaixo do outro. */
export function rodape(S, { w, size = 34, marcaSize = 84, claro = false, align = 'left', fill = null, color = null }) {
  const b = botao(S, { size, fill, color, maxW: w }), m = marca(S, { size: marcaSize, claro, maxW: w }); if (!b || !m) return b || m;
  if (align !== 'center' && b.w + m.w + 36 <= w) { const h = Math.max(b.h, m.h); return { w, h, draw: (x, y) => { m.draw(x, y + (h - m.h) / 2); b.draw(x + w - b.w, y + (h - b.h) / 2); } }; }
  const g = 30; return { w: Math.max(b.w, m.w), h: b.h + g + m.h, draw: (x, y) => { const bw = Math.max(b.w, m.w); b.draw(at(align, x, bw, b.w), y); m.draw(at(align, x, bw, m.w), y + b.h + g); } };
}
