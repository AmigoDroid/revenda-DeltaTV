/**
 * Transforma o filme em MP4 no próprio aparelho, mais rápido que o tempo real (WebCodecs). Só entra na página quando alguém gera um vídeo.
 * Navegador antigo, sem WebCodecs: grava a tela em tempo real (30 segundos).
 */
import { AudioBufferSource, BufferTarget, CanvasSource, Mp4OutputFormat, Output, canEncodeAudio, canEncodeVideo } from 'mediabunny';
import { QPS } from './filme.js';

const LIMITE = 50; // segundos: o vídeo tem que ficar pronto em 1 minuto
/** Qualidades, da melhor para a mais leve: [parte da largura, quadros por segundo]. */
const PERFIS = [[1, 30], [2 / 3, 30], [2 / 3, 24], [1 / 2, 24]]; const custo = ([k, q]) => (0.22 + 0.78 * k * k) * (q / 30); const CHAVE = 'banner-video-perfil';
const lembrado = () => { try { return Math.min(PERFIS.length - 1, Math.max(0, Number(localStorage.getItem(CHAVE)) || 0)); } catch { return 0; } }; const lembrar = (n) => { try { localStorage.setItem(CHAVE, String(n)); } catch { /* sem memória, mede de novo */ } };
const respiro = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });
const taxa = (l, a, q) => Math.round(Math.max(1.5e6, Math.min(4.6e6, l * a * q * 0.066))); // 1080×1920 ≈ 4,1 Mbps: até uns 16 MB em 30 s
const par = (v) => Math.round(v / 2) * 2;

/** criar(largura) devolve o filme pronto naquela largura. avisar(0..1). Devolve { blob, largura, altura, segundos }. */
export async function gerar({ criar, largura, audio, avisar = () => {}, sinal }) {
  const inicio = performance.now(), passou = () => (performance.now() - inicio) / 1000; const serve = async (f, q) => typeof VideoEncoder !== 'undefined' && canEncodeVideo('avc', { width: f.largura, height: f.altura, bitrate: taxa(f.largura, f.altura, q) }).catch(() => false);
  if (typeof VideoEncoder === 'undefined') return { ...(await gravarAoVivo({ filme: await criar(par(largura * 2 / 3)), audio, avisar, sinal })), segundos: passou() };
  for (let n = lembrado(), vez = 0; n < PERFIS.length; vez += 1) {
    const [k, q] = PERFIS[n], t0 = passou(); const filme = await criar(par(largura * k)); const preparo = passou() - t0; if (!(await serve(filme, q))) { if (n < PERFIS.length - 1) { n += 1; continue; } return { ...(await gravarAoVivo({ filme, audio, avisar, sinal })), segundos: passou() }; }
    /** Depois de alguns quadros: cabe no prazo? Se não, qual qualidade cabe? A primeira medida é otimista (o começo é sempre mais lento). */
    const mede = (medida, falta, cedo) => { const porQuadro = medida * (cedo ? 0.78 : 1); if (n === PERFIS.length - 1 || vez > 1 || passou() + porQuadro * falta <= LIMITE) return null; const base = porQuadro / custo(PERFIS[n]) * (q / 30); for (let m = n + 1; m < PERFIS.length; m += 1) if (passou() + preparo * 0.7 + base * custo(PERFIS[m]) * 30 * filme.dur <= LIMITE + 4) return m; return PERFIS.length - 1; };
    const r = await codificar({ filme, qps: q, audio, avisar, sinal, mede }); if (typeof r === 'number') { n = r; lembrar(n); continue; } if (n === 0 || passou() > LIMITE * 0.55) lembrar(n); else lembrar(n - 1); // sobrou tempo: na próxima tenta uma qualidade acima
    return { blob: r, largura: filme.largura, altura: filme.altura, segundos: passou() };
  }
  throw new Error('Este aparelho não conseguiu gerar o vídeo. Tente em outro celular ou no computador.');
}
async function codificar({ filme, qps, audio, avisar, sinal, mede }) {
  const { largura: l, altura: a, dur } = filme; const cv = document.createElement('canvas'); cv.width = l; cv.height = a; const c = cv.getContext('2d', { alpha: false }); const saida = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
  const video = new CanvasSource(cv, { codec: 'avc', bitrate: taxa(l, a, qps), keyFrameInterval: 2 }); saida.addVideoTrack(video, { frameRate: qps }); let som = null;
  if (audio) { if (!(await canEncodeAudio('aac', { numberOfChannels: 2, sampleRate: 48000, bitrate: 128e3 }).catch(() => false))) (await import('@mediabunny/aac-encoder')).registerAacEncoder(); som = new AudioBufferSource({ codec: 'aac', bitrate: 128e3 }); saida.addAudioTrack(som); }
  try {
    await saida.start(); const cantando = som ? som.add(audio).then(() => som.close()) : null; cantando?.catch(() => {}); const n = dur * qps; let t0 = 0;
    for (let i = 0; i < n; i += 1) {
      sinal?.throwIfAborted(); filme.quadro(c, i / qps); await video.add(i / qps, 1 / qps); if (i % 3 === 0) { avisar(i / n); await respiro(); }
      if (i === 8) t0 = performance.now(); if (i === 26 || i === 110) { const novo = mede((performance.now() - t0) / 1000 / (i - 8), n - i, i === 26); if (novo != null) { await saida.cancel(); return novo; } }
    }
    video.close(); await cantando; await saida.finalize(); avisar(1); return new Blob([saida.target.buffer], { type: 'video/mp4' });
  } catch (e) { if (saida.state !== 'canceled') await saida.cancel().catch(() => {}); throw e; } finally { cv.width = 1; cv.height = 1; }
}
async function gravarAoVivo({ filme, audio, avisar, sinal }) {
  const tipo = typeof MediaRecorder === 'undefined' ? null : ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find((m) => MediaRecorder.isTypeSupported(m)); const cv = document.createElement('canvas'); cv.width = filme.largura; cv.height = filme.altura;
  if (!tipo || !cv.captureStream) throw new Error('Este navegador não consegue gerar vídeo. Atualize o Chrome (ou o iPhone) e tente de novo.');
  const c = cv.getContext('2d', { alpha: false }); filme.quadro(c, 0); const fluxo = cv.captureStream(QPS); let ctx = null, fonte = null; if (audio) { ctx = new AudioContext(); await ctx.resume(); const d = ctx.createMediaStreamDestination(); fonte = ctx.createBufferSource(); fonte.buffer = audio; fonte.connect(d); fluxo.addTrack(d.stream.getAudioTracks()[0]); }
  const partes = []; const g = new MediaRecorder(fluxo, { mimeType: tipo, videoBitsPerSecond: taxa(filme.largura, filme.altura, QPS) }); g.ondataavailable = (e) => e.data.size && partes.push(e.data); const fim = new Promise((ok, no) => { g.onstop = ok; g.onerror = () => no(new Error('A gravação parou. Tente de novo.')); }); g.start(1000); fonte?.start(); const t0 = performance.now();
  try { await new Promise((ok, no) => { const passo = () => { const t = (performance.now() - t0) / 1000; if (sinal?.aborted) return no(sinal.reason); filme.quadro(c, Math.min(t, filme.dur)); avisar(Math.min(1, t / filme.dur)); return t < filme.dur ? requestAnimationFrame(passo) : ok(); }; passo(); }); } finally { if (g.state !== 'inactive') g.stop(); await fim.catch(() => {}); fluxo.getTracks().forEach((x) => x.stop()); await ctx?.close(); }
  return { blob: new Blob(partes, { type: tipo.split(';')[0] }), largura: filme.largura, altura: filme.altura };
}
