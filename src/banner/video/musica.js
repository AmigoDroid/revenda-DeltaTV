/**
 * Trilha do vídeo, criada na hora com síntese de som: não usa gravação de ninguém, então não há direito autoral para reclamar.
 * Cada clima tem harmonia, instrumentos e batida próprios; os golpes caem nos cortes das cenas.
 */
export const MUSICAS = [['epico', 'Épica'], ['tensao', 'Suspense'], ['animado', 'Animada'], ['eletronico', 'Eletrônica'], ['suave', 'Calma']];
const hz = (n) => 440 * 2 ** ((n - 69) / 12); const SR = 48000;

const T = 4096; let onda1 = null; const seno = () => { if (!onda1) { onda1 = new Float32Array(T + 1); for (let i = 0; i <= T; i += 1) onda1[i] = Math.sin((i / T) * 2 * Math.PI); } return onda1; };
/** Degrau suavizado: tira o chiado agudo das ondas serra e quadrada. */
const blep = (f, d) => { if (f < d) { const x = f / d; return x + x - x * x - 1; } if (f > 1 - d) { const x = (f - 1) / d; return x * x + x + x + 1; } return 0; };

export async function compor({ tipo, rapido, cortes, titulo, final, dur = 30 }) {
  let s = 20260 + tipo.length * 77; const sorte = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; const N0 = SR * dur, tab = seno();
  const seco = [new Float32Array(N0), new Float32Array(N0)], envio = [new Float32Array(N0), new Float32Array(N0)]; const chiado = new Float32Array(SR * 2); for (let i = 0; i < chiado.length; i += 1) chiado[i] = sorte() * 2 - 1;
  /** Escreve um som direto na trilha: gera(i) dá a amostra; o envelope sobe em `a`, segura e solta em `r`. */
  const escreve = (t, d, v, a, r, pan, molhado, gera) => { const i0 = Math.round(t * SR), n = Math.min(Math.round(d * SR), N0 - i0); if (i0 < 0 || n < 8) return; const na = Math.max(1, Math.round(a * SR)), nr = Math.max(1, Math.round(r * SR)), sobe = (v / 0.0001) ** (1 / na), desce = (0.0001 / v) ** (1 / nr), ini = Math.max(na, n - nr); let e = 0.0001; const an = ((pan + 1) * Math.PI) / 4, L = Math.cos(an), R = Math.sin(an); const [sl, sr] = seco, [el, er] = envio; for (let i = 0; i < n; i += 1) { if (i < na) e *= sobe; else if (i >= ini) e *= desce; const x = gera(i, n) * e, j = i0 + i; sl[j] += x * L; sr[j] += x * R; if (molhado) { el[j] += x * L * molhado; er[j] += x * R * molhado; } } };
  /** Filtro de dois polos; o corte pode deslizar de f0 a f1. */
  const filtro = (f0, f1, q, n, modo) => { let a = 0, b = 0, g = 0, k = 1 / q, h = 0; const raz = f1 ? f1 / f0 : 1; return (x, i) => { if (i % 32 === 0) { g = Math.tan(Math.PI * Math.min(0.45, (f0 * raz ** (i / n)) / SR)); h = 1 / (1 + g * (g + k)); } const v3 = x - b, v1 = h * (a + g * v3), v2 = b + g * v1; a = 2 * v1 - a; b = 2 * v2 - b; return modo === 'bandpass' ? v1 * k : modo === 'highpass' ? x - k * v1 - v2 : v2; }; };
  const nota = (n, t, d, { onda = 'sine', v = 0.1, a = 0.01, r = 0.1, lp = 0, lp2 = 0, det = 0, pan = 0, molhado = 0.3, q = 0.7 } = {}) => { if (t >= dur || t < 0) return; d = Math.min(d, dur - t); if (d < a + 0.02) return; const dp = (hz(n) * 2 ** (det / 1200)) / SR; let f = 0.0; const flt = lp ? filtro(lp, lp2, 10 ** (q / 20), d * SR, 'lowpass') : null; escreve(t, d, v, a, Math.min(r, d - a), pan, molhado, (i) => { f += dp; if (f >= 1) f -= 1; let x; if (onda === 'sine') x = tab[(f * T) | 0]; else if (onda === 'triangle') x = 1 - 4 * Math.abs(((f + 0.75) % 1) - 0.5); else if (onda === 'sawtooth') x = 2 * f - 1 - blep(f, dp); else x = (f < 0.5 ? 1 : -1) + blep(f, dp) - blep((f + 0.5) % 1, dp); return flt ? flt(x, i) : x; }); };
  const sopro = (t, d, { v = 0.2, tipoF = 'bandpass', f0 = 800, f1 = 0, q = 0.8, a = 0.002, r = 0, pan = 0, molhado = 0.15 }) => { if (t >= dur || t < 0) return; d = Math.min(d, dur - t); if (d < a + 0.01) return; let p = Math.floor(sorte() * chiado.length); const flt = filtro(f0, f1, tipoF === 'bandpass' ? q : 10 ** (q / 20), d * SR, tipoF); escreve(t, d, v, a, r || d - a, pan, molhado, (i) => { p += 1; if (p >= chiado.length) p = 0; return flt(chiado[p], i); }); };
  const grave = (t, { de = 130, para = 46, d = 0.36, v = 0.9, molhado = 0 } = {}) => { if (t >= dur || t < 0) return; let f = 0; const m = d * 0.35 * SR, raz = para / de; escreve(t, Math.min(d, dur - t), v, 0.0015, d - 0.0015, 0, molhado, (i) => { f += (de * raz ** Math.min(1, i / m)) / SR; if (f >= 1) f -= 1; return tab[(f * T) | 0] * 1.41; }); };
  const bumbo = (t, v = 0.8) => grave(t, { v }); const palma = (t, v = 0.3) => { sopro(t, 0.2, { v, f0: 1700, q: 0.7 }); sopro(t + 0.012, 0.13, { v: v * 0.6, f0: 2600 }); }; const prato = (t, v = 0.09, d = 0.05) => sopro(t, d, { v, tipoF: 'highpass', f0: 7600, pan: 0.25, molhado: 0.05 });
  const estrondo = (t, v = 1) => { grave(t, { de: 92, para: 30, d: 2.4, v: v * 0.95, molhado: 0.5 }); sopro(t, 1.3, { v: v * 0.42, tipoF: 'lowpass', f0: 1500, f1: 90, molhado: 0.7 }); }; const subida = (t0, t1, v = 0.16) => { if (t0 < 0) return; sopro(t0, t1 - t0, { v, f0: 260, f1: 6800, q: 1.4, a: (t1 - t0) * 0.93, r: 0.05, molhado: 0.4 }); };
  const acorde = (ns, t, d, p) => ns.forEach((n, i) => { for (const [k, x] of [[-1, -7], [1, 7]]) nota(n, t, d, { ...p, det: x + i, pan: k * (0.25 + i * 0.13) }); });

  const b = tipo === 'animado' || tipo === 'eletronico' ? 0.5 : rapido ? (tipo === 'epico' ? 0.5 : 1) : 0.75; const compasso = b * 4, N = Math.ceil(dur / compasso); const cair = final + Math.min(2.6, (dur - final) * 0.6); // depois disso a música descansa
  const fila = []; const cada = (passo, fn, de = 0, ate = dur) => { for (let i = Math.round(de / passo); i * passo < ate - 0.01; i += 1) fila.push(() => fn(i * passo, i)); };

  if (tipo === 'epico') {
    const H = [[45, 57, 60, 64], [41, 57, 60, 65], [48, 55, 60, 64], [43, 55, 59, 62]];
    for (let i = 0; i < N; i += 1) { const t = i * compasso, h = H[i % 4], v = t < titulo ? 0.5 : 1; acorde(h.slice(1), t, compasso + 0.3, { onda: 'sawtooth', v: 0.05 * v, a: 0.3, r: 0.4, lp: 900, lp2: t < titulo ? 1100 : 2200, molhado: 0.5 }); nota(h[0], t, compasso + 0.3, { onda: 'sawtooth', v: 0.12 * v, a: 0.05, r: 0.35, lp: 420, molhado: 0.15 }); nota(h[0] - 12, t, compasso + 0.3, { v: 0.12 * v, a: 0.05, r: 0.35, molhado: 0 }); }
    cada(b / 2, (t, i) => { const h = H[Math.floor(t / compasso) % 4]; nota(h[1 + (i % 3)] + (i % 8 > 5 ? 12 : 0), t, b * 0.42, { onda: 'sawtooth', v: i % 4 ? 0.065 : 0.1, a: 0.006, r: 0.08, lp: 1900, lp2: 600, pan: i % 2 ? 0.35 : -0.35, molhado: 0.35 }); }, titulo, cair);
    cada(compasso, (t) => { grave(t, { de: 105, para: 48, d: 0.75, v: 0.62, molhado: 0.4 }); sopro(t, 0.25, { v: 0.12, tipoF: 'lowpass', f0: 900, molhado: 0.4 }); for (const k of [2, 3, 3.5]) grave(t + k * b, { de: 120, para: 62, d: 0.4, v: k === 2 ? 0.44 : 0.3, molhado: 0.4 }); }, titulo, cair);
  } else if (tipo === 'tensao') {
    for (let t = 0; t < dur; t += 6) { nota(38, t, 7, { onda: 'sawtooth', v: 0.1, a: 1, r: 1.2, lp: 260, lp2: 420 }); nota(26, t, 7, { v: 0.13, a: 0.9, r: 1.2, molhado: 0 }); for (const [n, p] of [[62, -0.5], [63, 0.5], [69, 0]]) nota(n, t + 0.4, 6.4, { onda: 'triangle', v: 0.036 + (t / dur) * 0.03, a: 2.6, r: 2, pan: p, det: sorte() * 16 - 8, molhado: 0.9 }); }
    cada(b * 2, (t) => { grave(t, { de: 74, para: 42, d: 0.3, v: 0.6 }); grave(t + 0.24, { de: 66, para: 40, d: 0.26, v: 0.36 }); }, 0, cair); cada(b, (t, i) => { if (sorte() < 0.42) nota([74, 75, 81, 86, 87][Math.floor(sorte() * 5)] + (i % 3 ? 0 : 12), t + (sorte() < 0.3 ? b / 2 : 0), 1.7, { v: 0.1, a: 0.004, r: 1.6, pan: sorte() * 1.4 - 0.7, molhado: 1 }); }, 1.5, cair); cada(b / 4, (t) => prato(t, 0.03 + (t / dur) * 0.05, 0.03), titulo + 4, cair); for (const t of cortes.slice(1)) subida(t - Math.min(1.4, b * 1.6), t, 0.09);
  } else if (tipo === 'animado') {
    const H = [[48, 60, 64, 67], [43, 59, 62, 67], [45, 60, 64, 69], [41, 60, 65, 69]];
    for (let i = 0; i < N; i += 1) { const t = i * 2, h = H[i % 4]; acorde(h.slice(1), t, 1.9, { onda: 'triangle', v: 0.055, a: 0.02, r: 0.5, molhado: 0.25 }); for (const k of [0, 0.75, 1, 1.75]) nota(h[0] - 12, t + k, 0.3, { onda: 'triangle', v: 0.2, a: 0.008, r: 0.12, lp: 900, molhado: 0 }); }
    const M = [0, 2, 3, 2, 1, 3, 2, 3]; cada(0.25, (t, i) => { const h = H[Math.floor(t / 2) % 4]; if (i % 8 === 5 && sorte() < 0.5) return; nota(h[1 + (M[i % 8] % 3)] + (M[i % 8] === 3 ? 24 : 12), t, 0.36, { onda: 'triangle', v: i % 4 ? 0.18 : 0.24, a: 0.003, r: 0.3, pan: i % 2 ? 0.3 : -0.3 }); nota(h[1 + (M[i % 8] % 3)] + 24, t, 0.12, { v: 0.06, a: 0.002, r: 0.1, molhado: 0.4 }); }, 0, cair);
    cada(0.5, (t, i) => { if (i % 2 === 0) bumbo(t, 0.5); else palma(t, 0.3); }, titulo > 1 ? 1 : 0, cair); cada(0.25, (t, i) => prato(t, i % 2 ? 0.07 : 0.035), 1, cair);
  } else if (tipo === 'eletronico') {
    const H = [[45, 57, 60, 64], [41, 57, 60, 65], [48, 55, 60, 64], [43, 55, 59, 62]];
    for (let i = 0; i < N; i += 1) { const t = i * 2, h = H[i % 4]; acorde(h.slice(1), t, 2.1, { onda: 'sawtooth', v: 0.05, a: 0.1, r: 0.4, lp: t < titulo ? 600 : 1400, molhado: 0.4 }); } cada(0.25, (t) => { const h = H[Math.floor(t / 2) % 4]; nota(h[0] - 12, t, 0.22, { onda: 'sawtooth', v: 0.15, a: 0.004, r: 0.08, lp: 1300, lp2: 220, q: 3, molhado: 0 }); }, 0, cair);
    cada(0.125, (t, i) => { const h = H[Math.floor(t / 2) % 4]; const n = h[1 + (i % 3)] + (Math.floor(i / 3) % 2 ? 24 : 12); nota(n, t, 0.16, { onda: 'square', v: 0.075, a: 0.003, r: 0.1, lp: 1200 + 1500 * Math.sin((t / dur) * Math.PI), pan: Math.sin(i) * 0.5, molhado: 0.35 }); nota(n, t + 0.375, 0.12, { onda: 'square', v: 0.028, a: 0.003, r: 0.08, lp: 1500, pan: -Math.sin(i) * 0.6, molhado: 0.5 }); }, titulo / 2, cair);
    cada(0.5, (t, i) => { bumbo(t, 0.56); if (i % 2) { palma(t, 0.26); } prato(t + 0.25, 0.1, 0.08); }, titulo, cair);
  } else {
    const H = [[48, 55, 64, 67, 71], [45, 57, 60, 64, 67], [41, 57, 60, 65, 69], [43, 55, 59, 62, 69]]; const tecla = (n, t, v, pan) => { nota(n, t, 2.6, { v, a: 0.005, r: 2.5, pan, molhado: 0.5 }); nota(n + 12, t, 1.3, { v: v * 0.3, a: 0.004, r: 1.2, pan, molhado: 0.5 }); nota(n + 19, t, 0.7, { v: v * 0.1, a: 0.003, r: 0.6, pan, molhado: 0.5 }); };
    for (let i = 0; i < N; i += 1) { const t = i * compasso, h = H[i % 4]; tecla(h[0], t, 0.2, -0.2); acorde(h.slice(1, 4), t, compasso + 0.6, { v: 0.02, a: 0.9, r: 0.9, molhado: 0.6 }); nota(h[0] - 12, t, compasso + 0.5, { v: 0.07, a: 0.12, r: 0.6, molhado: 0.1 }); } const P = [1, 3, 4, 2, 3, 4, 3, 2]; cada(b / 2, (t, i) => { const h = H[Math.floor(t / compasso) % 4]; if (i % 8 === 0 || (t < titulo && i % 2)) return; tecla(h[P[i % 8]] + (i % 16 > 11 ? 12 : 0), t + sorte() * 0.012, 0.09 + (i % 4 === 0 ? 0.03 : 0), 0.25 - (i % 3) * 0.2); }, 0, cair + 0.5);
  }
  const forte = tipo === 'suave' ? 0.25 : tipo === 'animado' ? 0.42 : 0.95; estrondo(titulo, forte); estrondo(final, forte); subida(titulo - 1.4, titulo, 0.13 * (0.4 + forte)); subida(final - 1.9, final, 0.15 * (0.4 + forte)); if (tipo !== 'suave') for (const t of cortes) if (t > 0 && t !== titulo && t !== final) { grave(t, { de: 100, para: 44, d: 0.7, v: 0.34 * forte + 0.1, molhado: 0.3 }); sopro(Math.max(0, t - 0.22), 0.44, { v: 0.07, f0: 1100, f1: 3600, a: 0.2, molhado: 0.4 }); }
  let vez = performance.now(); for (const f of fila) { f(); if (performance.now() - vez > 24) { await new Promise((r) => setTimeout(r, 0)); vez = performance.now(); } }
  return acabar(await mixar(seco, envio, sorte), dur, 0.2);
}
/** Eco de sala e compressor: a parte que o navegador faz melhor. */
async function mixar(seco, envio, sorte) {
  const n = seco[0].length, C = new OfflineAudioContext(2, n, SR); const comp = C.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 3.5; comp.attack.value = 0.006; comp.release.value = 0.22; comp.connect(C.destination); const fonte = (d) => { const b = C.createBuffer(2, n, SR); b.copyToChannel(d[0], 0); b.copyToChannel(d[1], 1); const x = C.createBufferSource(); x.buffer = b; x.start(); return x; };
  const m = Math.round(SR * 2.4), ir = C.createBuffer(2, m, SR); for (let ch = 0; ch < 2; ch += 1) { const d = ir.getChannelData(ch); for (let i = 0; i < m; i += 1) d[i] = (sorte() * 2 - 1) * (1 - i / m) ** 2.6; } const eco = C.createConvolver(); eco.buffer = ir; const sala = C.createGain(); sala.gain.value = 0.34; const g = C.createGain(); g.gain.value = 0.8; fonte(seco).connect(g); fonte(envio).connect(eco).connect(sala).connect(g); g.connect(comp); return C.startRendering();
}
/** Volume no ponto, entrada limpa e saída suave. */
function acabar(buf, dur, alvo = 0) {
  const n = buf.length, fim = SR * 1.5, C = [0, 1].map((c) => buf.getChannelData(Math.min(c, buf.numberOfChannels - 1))); let pico = 0, soma = 0, q = 0; for (const d of C) for (let i = 0; i < n; i += 1) { const v = Math.abs(d[i]); if (v > pico) pico = v; if (v > 0.02) { soma += v * v; q += 1; } } const rms = Math.sqrt(soma / Math.max(1, q)); const k = !pico ? 1 : alvo ? Math.min(alvo / rms, (0.89 / pico) * 2.4) : 0.89 / pico;
  for (let ch = 0; ch < buf.numberOfChannels; ch += 1) { const d = buf.getChannelData(ch); for (let i = 0; i < n; i += 1) { const x = d[i] * k; d[i] = (alvo ? 0.89 * Math.tanh(x / 0.89) : x) * Math.min(1, i / 480, (dur * SR - i) / fim); } } return buf; // tanh: aumenta o volume sem estourar
}
/** Música da própria pessoa: os primeiros 30 segundos, já no formato do vídeo. */
export async function abrirMusica(arquivo, dur = 30) {
  const tmp = new OfflineAudioContext(2, SR, SR); let dec; try { dec = await tmp.decodeAudioData(await arquivo.arrayBuffer()); } catch { throw new Error('Não consegui abrir esta música. Use um arquivo MP3 ou M4A.'); }
  const C = new OfflineAudioContext(2, SR * dur, SR); const s = C.createBufferSource(); s.buffer = dec; s.loop = dec.duration < dur; s.connect(C.destination); s.start(); return acabar(await C.startRendering(), dur);
}
