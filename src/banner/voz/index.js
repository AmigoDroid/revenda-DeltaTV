/**
 * Narração do vídeo. Há dois tipos de voz:
 * - do aparelho: criada aqui, de graça; o servidor só diz a pronúncia. Baixa uns 20 MB na primeira vez e fica guardada pelo navegador.
 * - natural: criada no nosso servidor, se foi instalada lá (npm run voz:instalar no backend). Chega pronta, sem baixar nada no aparelho.
 */
import { rp } from '../../api.js';
import { encaixar, pausas, PRESSA_MAX, ritmoPara, roteiro } from './roteiro.js';

/** A mesma voz em três tons: é a que se entende melhor nos testes. ritmo: tamanho de cada som (maior = mais devagar); tom: abaixo de 1 deixa a voz mais grossa; letras: quantas fala por segundo. */
export const VOZES = [
  { id: 'locutor', nome: 'Locutor', desc: 'Clara e animada', ritmo: 1.1, tom: 1, letras: 17.4 },
  { id: 'grave', nome: 'Voz grave', desc: 'Clima de cinema', ritmo: 1.09, tom: 0.92, letras: 16.8 },
  { id: 'trailer', nome: 'Voz de trailer', desc: 'Bem grossa, com eco', ritmo: 1.07, tom: 0.84, eco: true, letras: 16.2 },
];
/** Vozes naturais que este servidor oferece ([] quando não foram instaladas ou o servidor é antigo). */
export const vozesNaturais = () => rp('/banners/vozes').then((r) => (r?.vozes || []).map((v) => ({ tom: 1, letras: 15, ...v, natural: true, taxa: r.taxa })), () => []);
const TAXA = 22050; let trabalhador = null, conta = 0, folga = 0; const espera = new Map(), ouvintes = new Set(), sons = new Map(), lidos = new Map();
export const aoBaixarVoz = (fn) => { ouvintes.add(fn); return () => ouvintes.delete(fn); };
export const vozSuportada = () => typeof Worker !== 'undefined' && typeof DecompressionStream !== 'undefined' && typeof WebAssembly !== 'undefined' && typeof BigInt64Array !== 'undefined';
function pedir(dados) {
  if (!trabalhador) { trabalhador = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }); trabalhador.onmessage = ({ data }) => { if (data.baixando != null) { ouvintes.forEach((f) => f(data.baixando)); return; } const e = espera.get(data.id); espera.delete(data.id); if (e) { if (data.erro) e.no(new Error(data.erro)); else e.ok(data.som); } }; trabalhador.onerror = () => { const l = [...espera.values()]; espera.clear(); trabalhador?.terminate(); trabalhador = null; l.forEach((e) => e.no(new Error('A narração não funcionou neste aparelho.'))); }; }
  clearTimeout(folga); folga = setTimeout(() => { if (!espera.size) { trabalhador?.terminate(); trabalhador = null; } }, 120_000); const id = ++conta; return new Promise((ok, no) => { espera.set(id, { ok, no }); trabalhador.postMessage({ id, ...dados }); });
}
/** Tira o silêncio das pontas, para a fala entrar na hora certa. */
function aparar(x, sr = TAXA) { const lim = 0.006; let a = 0, b = x.length - 1; while (a < b && Math.abs(x[a]) < lim) a += 1; while (b > a && Math.abs(x[b]) < lim) b -= 1; return x.slice(Math.max(0, a - Math.round(sr * 0.045)), Math.min(x.length, b + Math.round(sr * 0.08))); }
async function pronuncia(partes) {
  const k = (p) => `${p.ingles ? 1 : 0}${p.texto}`; const falta = [...new Map(partes.filter((p) => !lidos.has(k(p))).map((p) => [k(p), p])).values()]; for (let i = 0; i < falta.length; i += 16) { const lote = falta.slice(i, i + 16); const r = await rp('/banners/fala', { method: 'POST', body: { textos: lote.map((p) => ({ texto: p.texto.slice(0, 400), ingles: !!p.ingles })) } }); lote.forEach((p, j) => lidos.set(k(p), r.fonemas[j] || '')); if (lidos.size > 300) lidos.delete(lidos.keys().next().value); }
  return partes.map((p) => lidos.get(k(p)) || '');
}
function guardar(k, fazer) { if (!sons.has(k)) { const p = fazer(); sons.set(k, p); p.catch(() => sons.delete(k)); if (sons.size > 60) sons.delete(sons.keys().next().value); } return sons.get(k); }
async function daRede(v, partes, ritmo) { const b = await rp('/banners/voz', { method: 'POST', blob: true, body: { voz: v.id, velocidade: ritmo, partes: partes.map((p) => ({ texto: p.texto.slice(0, 420), ingles: !!p.ingles })) } }); const x = new Int16Array(await b.arrayBuffer()); return aparar(Float32Array.from(x, (n) => n / 32768), v.taxa); }
/** O som de uma fala inteira (uma ou mais partes seguidas), no ritmo pedido. */
async function dizer(v, partes, ritmo0) { const ritmo = Math.round(ritmo0 * 100) / 100; if (v.natural) return guardar(`${v.id}|${ritmo}|${JSON.stringify(partes)}`, () => daRede(v, partes, ritmo)); const fonemas = (await pronuncia(partes)).filter(Boolean).join(' '), tam = Math.round((v.ritmo * v.tom * 1000) / ritmo) / 1000; return fonemas ? guardar(`${tam}|${fonemas}`, () => pedir({ fonemas, ritmo: tam }).then(aparar)) : null; }

/** Fala tudo e encaixa no vídeo. voz: item de VOZES ou de vozesNaturais(). Devolve o plano (tempos das cenas, legendas) com o som de cada fala. avisar(feitas, total). */
export async function narrar({ voz: v, avisar = () => {}, sinal, ...dados }) {
  const cenas = roteiro(dados), taxa = v.taxa || TAXA; const grupos = []; for (const c of cenas) { if (!c.diz.length) continue; const u = grupos.at(-1); if (c.bloco && u?.[0].bloco) u.push(c); else grupos.push([c]); } grupos.forEach((g, i) => g.forEach((c) => { c.grupo = i; }));
  const partesDe = (g) => (g[0].bloco ? [{ texto: g.map((c) => c.diz[0].texto).join(' ') }] : g[0].diz); const textoDe = (c) => c.diz.map((p) => p.texto).join(' ');
  for (const c of cenas) { c.dur = c.diz.length ? textoDe(c).length / v.letras + 0.1 : 0; c.para = c.dur; c.volta = 0; } let ritmo = ritmoPara(cenas); const soms = []; const naTela = (s) => s / v.tom;
  for (let volta = 0; volta < 2; volta += 1) {
    for (const [i, g] of grupos.entries()) {
      if (!volta) avisar(i, grupos.length); const som = await dizer(v, partesDe(g), ritmo); sinal?.throwIfAborted(); soms[i] = som; if (!som) { g.forEach((c) => { c.diz = []; c.dur = 0; }); continue; } const total = som.length / taxa, P = pausas(som, taxa, g.map(textoDe));
      g.forEach((c, k) => { const ini = k ? P[k - 1].corta : 0, fim = P[k]?.corta ?? total; c.dur = naTela(fim - ini); c.para = naTela((P[k]?.para ?? total) - ini); c.volta = k ? naTela(P[k - 1].volta - ini) : 0; });
    }
    // A conta inicial costuma acertar; só fala de novo se faltar tempo de verdade
    const falta = encaixar(cenas, Math.max(1, PRESSA_MAX / ritmo)).ritmo; if (falta <= 1.03 || volta) break; ritmo = Math.min(PRESSA_MAX, ritmo * falta);
  }
  const plano = encaixar(cenas, 1.03); for (const f of plano.falas) f.som = soms[f.grupo]; return { ...plano, taxa, natural: !!v.natural, tom: v.tom * plano.ritmo, eco: !!v.eco, chave: JSON.stringify([v.id, ritmo, plano.ritmo, plano.falas.map((f) => [f.t.toFixed(2), f.dur.toFixed(2)]), grupos.map(partesDe)]) };
}

/** Junta a voz com a trilha: a música abaixa enquanto a voz fala e volta nas pausas. */
export async function mixarVoz(plano, trilha, dur = 30) {
  const F = 48000, C = new OfflineAudioContext(2, F * dur, F); const filtro = (type, frequency, gain = 0, Q = 0.8) => { const f = C.createBiquadFilter(); f.type = type; f.frequency.value = frequency; f.gain.value = gain; f.Q.value = Q; return f; }; const liga = (...n) => n.reduce((a, b) => (a.connect(b), b));
  const entrada = C.createGain(), comp = C.createDynamicsCompressor(); comp.threshold.value = -24; comp.ratio.value = 3.2; comp.attack.value = 0.004; comp.release.value = 0.16; const volume = C.createGain(); volume.gain.value = 1; liga(entrada, filtro('highpass', 70), ...(plano.natural ? [filtro('lowshelf', 160, plano.eco ? 2.5 : 1), filtro('peaking', 350, -1.5), filtro('peaking', 3400, 1.5), filtro('highshelf', 8000, 1.5)] : [filtro('lowshelf', 170, plano.eco ? 4 : 2), filtro('peaking', 380, -2), filtro('peaking', 3300, 3.5), filtro('highshelf', 8500, 2)]), comp, volume, C.destination);
  { const m = Math.round(F * (plano.eco ? 1.1 : 0.35)), ir = C.createBuffer(2, m, F); let s = 77; for (let ch = 0; ch < 2; ch += 1) { const x = ir.getChannelData(ch); for (let i = 0; i < m; i += 1) { s = (s * 16807) % 2147483647; x[i] = ((s / 2147483647) * 2 - 1) * (1 - i / m) ** 3; } } const eco = C.createConvolver(); eco.buffer = ir; const g = C.createGain(); g.gain.value = plano.eco ? (plano.natural ? 0.1 : 0.16) : 0.04; liga(volume, eco, g, C.destination); }
  for (const f of plano.falas) { const b = C.createBuffer(1, f.som.length, plano.taxa); b.copyToChannel(f.som, 0); let soma = 0, q = 0; for (const x of f.som) if (Math.abs(x) > 0.02) { soma += x * x; q += 1; } const g = C.createGain(); g.gain.value = Math.min(6, 0.17 / Math.sqrt(soma / Math.max(1, q))); const s = C.createBufferSource(); s.buffer = b; s.playbackRate.value = plano.tom; const sai = C.createGain(); liga(s, g, sai, entrada); s.start(f.t); /* resumo encurtado: para na pausa */ if (f.dur < b.duration / plano.tom - 0.15) { sai.gain.setValueAtTime(1, f.t + f.dur - 0.05); sai.gain.linearRampToValueAtTime(0, f.t + f.dur); s.stop(f.t + f.dur + 0.02); } }
  if (trilha) { const s = C.createBufferSource(); s.buffer = trilha; const g = C.createGain(), BAIXO = 0.24; g.gain.setValueAtTime(1, 0); const juntas = []; for (const f of plano.falas) { const u = juntas.at(-1); if (u && f.t - u[1] < 0.95) u[1] = f.t + f.dur; else juntas.push([f.t, f.t + f.dur]); } for (const [a, b] of juntas) { const ini = Math.max(0, a - 0.22); g.gain.setValueAtTime(1, ini); g.gain.linearRampToValueAtTime(BAIXO, Math.max(ini + 0.02, a)); g.gain.setValueAtTime(BAIXO, b); g.gain.linearRampToValueAtTime(1, b + 0.5); } liga(s, g, C.destination); s.start(); }
  const r = await C.startRendering(); let pico = 0; const canais = [r.getChannelData(0), r.getChannelData(1)]; for (const x of canais) for (let i = 0; i < x.length; i += 1) { const v = Math.abs(x[i]); if (v > pico) pico = v; } const k = pico > 1.35 ? 1.35 / pico : 1; for (const x of canais) for (let i = 0; i < x.length; i += 1) x[i] = 0.92 * Math.tanh((x[i] * k) / 0.92); return r;
}
