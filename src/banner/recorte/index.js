/**
 * Recorte de personagens para o vídeo em 3D: diz se a imagem recorta bem e separa a foto em planos (personagem e fundo).
 * Os arquivos (uns 19 MB) só são baixados na primeira vez que alguém precisa; o resultado de cada imagem fica guardado no aparelho.
 */
let trabalhador = null, conta = 0, folga = 0; const espera = new Map(); const ouvintes = new Set(); const kept = new Map(); export const NOTA_BOA = 0.62;
export const aoBaixar = (fn) => { ouvintes.add(fn); return () => ouvintes.delete(fn); };
export const suportado = () => typeof Worker !== 'undefined' && typeof DecompressionStream !== 'undefined' && typeof WebAssembly !== 'undefined';
function pedir(tarefa, dados, donos) {
  if (!trabalhador) { trabalhador = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }); trabalhador.onmessage = ({ data }) => { if (data.baixando != null) { ouvintes.forEach((f) => f(data.baixando)); return; } const e = espera.get(data.id); espera.delete(data.id); if (e) { if (data.erro) e.no(new Error(data.erro)); else e.ok(data); } }; trabalhador.onerror = () => { const l = [...espera.values()]; espera.clear(); trabalhador?.terminate(); trabalhador = null; l.forEach((e) => e.no(new Error('Recorte indisponível neste aparelho.'))); }; }
  clearTimeout(folga); folga = setTimeout(() => { if (!espera.size) { trabalhador?.terminate(); trabalhador = null; } }, 120_000); /* parado há 2 minutos: devolve a memória */ const id = ++conta; return new Promise((ok, no) => { espera.set(id, { ok, no }); trabalhador.postMessage({ id, tarefa, ...dados }, donos); });
}
const pixels = (img, w, h) => { const k = document.createElement('canvas'); k.width = w; k.height = h; const c = k.getContext('2d', { willReadFrequently: true }); c.imageSmoothingQuality = 'high'; c.drawImage(img, 0, 0, w, h); return { px: c.getImageData(0, 0, w, h).data, w, h }; };

/* ---------- guardados no aparelho ---------- */
const banco = () => new Promise((ok) => { try { const r = indexedDB.open('banner-recortes', 1); r.onupgradeneeded = () => r.result.createObjectStore('r'); r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); r.onblocked = () => ok(null); } catch { ok(null); } }); let db = null;
const loja = async (modo, fn) => { const d = await (db ||= banco()); if (!d) return null; return new Promise((ok) => { try { const q = fn(d.transaction('r', modo).objectStore('r')); q.onsuccess = () => ok(q.result ?? null); q.onerror = () => ok(null); } catch { ok(null); } }); };

/** Mede e recorta uma imagem do TMDB. `file` identifica; `img` já aberta. */
export function analisar(file, img) {
  if (kept.has(file)) return kept.get(file);
  const p = (async () => { const pronto = await loja('readonly', (s) => s.get(file)); if (pronto?.v === 1) return pronto; const prop = img.width / img.height, lado = 512 * 512, w = Math.max(256, Math.min(832, 32 * Math.round(Math.sqrt(lado * prop) / 32))), h = Math.max(256, Math.min(832, 32 * Math.round(Math.sqrt(lado / prop) / 32))); const a = pixels(img, w, h), b = pixels(img, 320, 320); const r = await pedir('recortar', { p: a, g: b, prop }, [a.px.buffer, b.px.buffer]); const v = { v: 1, info: r.info, mascara: r.mascara }; loja('readwrite', (s) => s.put(v, file)); return v; })();
  kept.set(file, p); p.catch(() => kept.delete(file)); if (kept.size > 80) kept.delete(kept.keys().next().value); return p;
}
const quadro = ({ px, w, h }) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; cv.getContext('2d').putImageData(new ImageData(px, w, h), 0, 0); return cv; };
/**
 * Separa a foto em planos. reg = parte da foto que interessa (0 a 1); largura = pixels que ela vai ocupar.
 * Devolve { figura, foto, tampa }: o personagem solto, o pedaço original e o remendo que cobre o lugar dele no fundo.
 */
export async function separar(img, analise, { reg, largura }) {
  const sw = reg.w * img.width, sh = reg.h * img.height, w = Math.max(64, Math.round(Math.min(largura, sw * 1.1, 1500))), h = Math.max(64, Math.round((w * sh) / sw)); const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c = cv.getContext('2d', { willReadFrequently: true }); c.imageSmoothingQuality = 'high'; c.drawImage(img, reg.x * img.width, reg.y * img.height, sw, sh, 0, 0, w, h); const d = c.getImageData(0, 0, w, h).data;
  const r = await pedir('refinar', { px: d, w, h, mascara: analise.mascara, pessoa: analise.info.pessoa, reg, fundo: true }, [d.buffer]); return { foto: cv, figura: quadro(r), tampa: quadro(r.tampa) };
}
