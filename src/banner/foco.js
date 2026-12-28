/**
 * Leitura da imagem: onde está o assunto (pessoa, rosto, objeto), quanto ela é clara, colorida e cheia de detalhe.
 * Serve para enquadrar sem cortar o personagem e para escolher a melhor cena. Tudo no aparelho, em uma miniatura.
 */
const kept = new WeakMap(); const COLS = 48;
export function ler(img) {
  if (kept.has(img)) return kept.get(img);
  const rows = Math.max(8, Math.min(96, Math.round(COLS * (img.height / img.width)))); const k = document.createElement('canvas'); k.width = COLS; k.height = rows; const c = k.getContext('2d', { willReadFrequently: true }); c.imageSmoothingQuality = 'high'; c.drawImage(img, 0, 0, COLS, rows); const { data } = c.getImageData(0, 0, COLS, rows);
  const n = COLS * rows, lum = new Float32Array(n), sat = new Float32Array(n), pele = new Float32Array(n); let mr = 0, mg = 0, mb = 0;
  for (let i = 0; i < n; i += 1) { const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2]; mr += r; mg += g; mb += b; lum[i] = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; sat[i] = (Math.max(r, g, b) - Math.min(r, g, b)) / 255; const cb = 128 - 0.169 * r - 0.331 * g + 0.5 * b, cr = 128 + 0.5 * r - 0.419 * g - 0.081 * b; pele[i] = cb > 80 && cb < 124 && cr > 136 && cr < 168 && lum[i] > 0.16 && lum[i] < 0.86 ? 1 : 0; }
  mr /= n; mg /= n; mb /= n; const col = new Float32Array(COLS), lin = new Float32Array(rows); let total = 0, luz = 0, cor = 0; const muita = pele.reduce((a, v) => a + v, 0) / n > 0.4; // cena toda alaranjada não é pele
  for (let y = 0; y < rows; y += 1) for (let x = 0; x < COLS; x += 1) {
    const i = y * COLS + x; let viz = 0, q = 0; for (let dy = -3; dy <= 3; dy += 3) for (let dx = -3; dx <= 3; dx += 3) { const yy = y + dy, xx = x + dx; if (yy >= 0 && yy < rows && xx >= 0 && xx < COLS) { viz += lum[yy * COLS + xx]; q += 1; } }
    const borda = x && y ? Math.abs(lum[i] - lum[i - 1]) + Math.abs(lum[i] - lum[i - COLS]) : 0; const longe = Math.hypot(data[i * 4] - mr, data[i * 4 + 1] - mg, data[i * 4 + 2] - mb) / 255;
    const s = (borda * 1.6 + Math.abs(lum[i] - viz / q) * 1.4 + longe * 0.35 + (muita ? 0 : pele[i] * 0.4)) * (y > rows * 0.92 ? 0.4 : 1); col[x] += s; lin[y] += s; total += s; luz += lum[i]; cor += sat[i];
  }
  /** Melhor posição de uma janela que mostra `parte` (0 a 1) do lado: o assunto fica perto do centro dela. */
  const melhor = (v, parte) => { const N = v.length, w = Math.max(1, Math.round(N * parte)); if (w >= N) return 0.5; const media = v.reduce((a, b) => a + b, 0) / N; let top = -Infinity, at = 0; for (let o = 0; o <= N - w; o += 1) { const m = o + (w - 1) / 2; let s = 0; for (let i = o; i < o + w; i += 1) s += Math.max(0, v[i] - media * 0.7) * Math.exp(-(((i - m) / (w * 0.42)) ** 2)); s *= 1 - 0.18 * Math.abs(m / (N - 1) - 0.5); if (s > top) { top = s; at = o; } } return at / (N - w); };
  const parcela = (v, a, b) => { let s = 0; for (let i = Math.floor(v.length * a); i < Math.floor(v.length * b); i += 1) s += v[i]; return total ? s / total : 0; };
  const memo = new Map(); const r = { luz: luz / n, cor: cor / n, detalhe: total / n, esquerda: parcela(col, 0, 0.45), alto: parcela(lin, 0, 0.6), x: (parte) => { const p = Math.round(parte * 40) / 40; if (!memo.has(p)) memo.set(p, melhor(col, p)); return memo.get(p); } };
  kept.set(img, r); return r;
}
/** Nota de uma cena para o formato: exposição boa, cor, e o assunto onde o texto não vai cobrir. */
export function valorDaCena(img, { deitado }) {
  const f = ler(img); const luz = 1 - Math.min(1, Math.abs(f.luz - 0.36) / 0.4); const detalhe = 1 - Math.min(1, Math.abs(f.detalhe - 0.2) / 0.25);
  return luz * 2.2 + Math.min(1, f.cor / 0.4) * 1.4 + detalhe + (deitado ? (0.5 - f.esquerda) * 5 : (f.alto - 0.55) * 3);
}
