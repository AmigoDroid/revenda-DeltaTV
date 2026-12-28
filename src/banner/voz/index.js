/**
 * Narração do vídeo. O servidor diz a pronúncia; a voz é criada aqui no aparelho, sem custo por uso e sem mandar som para ninguém.
 * A voz (uns 20 MB com o programa que a roda) só baixa quando alguém escolhe uma; depois fica guardada pelo navegador.
 */
import { rp } from '../../api.js';
import { encaixar, roteiro } from './roteiro.js';

/** A mesma voz em três tons: é a que se entende melhor nos testes. ritmo: tamanho de cada som (maior = mais devagar); tom: abaixo de 1 deixa a voz mais grossa. */
export const VOZES = [
  { id: 'locutor', nome: 'Locutor', desc: 'Clara e animada', ritmo: 1.1, tom: 1 },
  { id: 'grave', nome: 'Voz grave', desc: 'Clima de cinema', ritmo: 1.09, tom: 0.92 },
  { id: 'trailer', nome: 'Voz de trailer', desc: 'Bem grossa, com eco', ritmo: 1.07, tom: 0.84, eco: true },
];
const SR = 22050; let trabalhador = null, conta = 0, folga = 0; const espera = new Map(), ouvintes = new Set(), sons = new Map(), lidos = new Map();
export const aoBaixarVoz = (fn) => { ouvintes.add(fn); return () => ouvintes.delete(fn); };
export const vozSuportada = () => typeof Worker !== 'undefined' && typeof DecompressionStream !== 'undefined' && typeof WebAssembly !== 'undefined' && typeof BigInt64Array !== 'undefined';
function pedir(dados) {
  if (!trabalhador) { trabalhador = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }); trabalhador.onmessage = ({ data }) => { if (data.baixando != null) { ouvintes.forEach((f) => f(data.baixando)); return; } const e = espera.get(data.id); espera.delete(data.id); if (e) { if (data.erro) e.no(new Error(data.erro)); else e.ok(data.som); } }; trabalhador.onerror = () => { const l = [...espera.values()]; espera.clear(); trabalhador?.terminate(); trabalhador = null; l.forEach((e) => e.no(new Error('A narração não funcionou neste aparelho.'))); }; }
  clearTimeout(folga); folga = setTimeout(() => { if (!espera.size) { trabalhador?.terminate(); trabalhador = null; } }, 120_000); const id = ++conta; return new Promise((ok, no) => { espera.set(id, { ok, no }); trabalhador.postMessage({ id, ...dados }); });
}
/** Tira o silêncio das pontas, para a fala entrar na hora certa. */
function aparar(x) { const lim = 0.006; let a = 0, b = x.length - 1; while (a < b && Math.abs(x[a]) < lim) a += 1; while (b > a && Math.abs(x[b]) < lim) b -= 1; return x.slice(Math.max(0, a - 1000), Math.min(x.length, b + 1800)); }
async function pronuncia(partes) {
  const k = (p) => `${p.ingles ? 1 : 0}${p.texto}`; const falta = [...new Map(partes.filter((p) => !lidos.has(k(p))).map((p) => [k(p), p])).values()]; for (let i = 0; i < falta.length; i += 16) { const lote = falta.slice(i, i + 16); const r = await rp('/banners/fala', { method: 'POST', body: { textos: lote.map((p) => ({ texto: p.texto.slice(0, 400), ingles: !!p.ingles })) } }); lote.forEach((p, j) => lidos.set(k(p), r.fonemas[j] || '')); if (lidos.size > 300) lidos.delete(lidos.keys().next().value); }
  return partes.map((p) => lidos.get(k(p)) || '');
}
const criar = (v, fonemas, pressa) => { const ritmo = Math.round((v.ritmo * v.tom * 1000) / pressa) / 1000, k = `${ritmo}|${fonemas}`; if (!sons.has(k)) { const p = pedir({ fonemas, ritmo }).then(aparar); sons.set(k, p); p.catch(() => sons.delete(k)); if (sons.size > 90) sons.delete(sons.keys().next().value); } return sons.get(k); };

/** Fala tudo e encaixa no vídeo. Devolve o plano (tempos das cenas, legendas) com o som de cada fala. avisar(feitas, total). */
export async function narrar({ voz, avisar = () => {}, sinal, ...dados }) {
  const v = VOZES.find((x) => x.id === voz) || VOZES[0], cenas = roteiro(dados); const partes = cenas.flatMap((c) => c.diz), sotaque = await pronuncia(partes); sinal?.throwIfAborted(); let n = 0; for (const c of cenas) { c.fonemas = c.diz.map(() => sotaque[n++]).filter(Boolean).join(' '); if (!c.fonemas) c.diz = []; }
  const falam = cenas.filter((c) => c.diz.length); let feitas = 0; const segundos = (x) => x.length / SR / v.tom; for (const c of falam) { const x = await criar(v, c.fonemas, 1); sinal?.throwIfAborted(); c.dur = segundos(x); feitas += 1; avisar(feitas, falam.length); }
  const plano = encaixar(cenas); const usadas = new Map(falam.map((c) => [c.diz, c])); for (const f of plano.falas) { f.som = await criar(v, usadas.get(f.diz).fonemas, plano.ritmo); sinal?.throwIfAborted(); f.dur = segundos(f.som); } return { ...plano, tom: v.tom, eco: !!v.eco, chave: `${v.id}|${plano.ritmo}|${plano.falas.map((f) => `${f.t.toFixed(2)}${usadas.get(f.diz).fonemas}`).join()}` };
}

/** Junta a voz com a trilha: a música abaixa enquanto a voz fala e volta nas pausas. */
export async function mixarVoz(plano, trilha, dur = 30) {
  const F = 48000, C = new OfflineAudioContext(2, F * dur, F); const filtro = (type, frequency, gain = 0, Q = 0.8) => { const f = C.createBiquadFilter(); f.type = type; f.frequency.value = frequency; f.gain.value = gain; f.Q.value = Q; return f; }; const liga = (...n) => n.reduce((a, b) => (a.connect(b), b));
  const entrada = C.createGain(), comp = C.createDynamicsCompressor(); comp.threshold.value = -24; comp.ratio.value = 3.2; comp.attack.value = 0.004; comp.release.value = 0.16; const volume = C.createGain(); volume.gain.value = 1; liga(entrada, filtro('highpass', 70), filtro('lowshelf', 170, plano.eco ? 4 : 2), filtro('peaking', 380, -2), filtro('peaking', 3300, 3.5), filtro('highshelf', 8500, 2), comp, volume, C.destination);
  { const m = Math.round(F * (plano.eco ? 1.1 : 0.35)), ir = C.createBuffer(2, m, F); let s = 77; for (let ch = 0; ch < 2; ch += 1) { const x = ir.getChannelData(ch); for (let i = 0; i < m; i += 1) { s = (s * 16807) % 2147483647; x[i] = ((s / 2147483647) * 2 - 1) * (1 - i / m) ** 3; } } const eco = C.createConvolver(); eco.buffer = ir; const g = C.createGain(); g.gain.value = plano.eco ? 0.16 : 0.05; liga(volume, eco, g, C.destination); }
  for (const f of plano.falas) { const b = C.createBuffer(1, f.som.length, SR); b.copyToChannel(f.som, 0); let soma = 0, q = 0; for (const x of f.som) if (Math.abs(x) > 0.02) { soma += x * x; q += 1; } const g = C.createGain(); g.gain.value = Math.min(6, 0.17 / Math.sqrt(soma / Math.max(1, q))); const s = C.createBufferSource(); s.buffer = b; s.playbackRate.value = plano.tom; liga(s, g, entrada); s.start(f.t); }
  if (trilha) { const s = C.createBufferSource(); s.buffer = trilha; const g = C.createGain(), BAIXO = 0.24; g.gain.setValueAtTime(1, 0); const juntas = []; for (const f of plano.falas) { const u = juntas.at(-1); if (u && f.t - u[1] < 0.95) u[1] = f.t + f.dur; else juntas.push([f.t, f.t + f.dur]); } for (const [a, b] of juntas) { const ini = Math.max(0, a - 0.22); g.gain.setValueAtTime(1, ini); g.gain.linearRampToValueAtTime(BAIXO, Math.max(ini + 0.02, a)); g.gain.setValueAtTime(BAIXO, b); g.gain.linearRampToValueAtTime(1, b + 0.5); } liga(s, g, C.destination); s.start(); }
  const r = await C.startRendering(); let pico = 0; const canais = [r.getChannelData(0), r.getChannelData(1)]; for (const x of canais) for (let i = 0; i < x.length; i += 1) { const v = Math.abs(x[i]); if (v > pico) pico = v; } const k = pico > 1.35 ? 1.35 / pico : 1; for (const x of canais) for (let i = 0; i < x.length; i += 1) x[i] = 0.92 * Math.tanh((x[i] * k) / 0.92); return r;
}
