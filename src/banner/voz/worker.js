/** Gera a voz fora da tela principal: recebe os fonemas de cada fala e devolve o som. */
import * as ort from 'onnxruntime-web/wasm';
import motor from '../../assets/recorte/motor.bin?url';
import modelo from '../../assets/voz/voz.bin?url';
import { FONEMAS } from './fonemas.js';

const TOTAL = 19.7e6; let sessao = null, baixado = 0;
async function baixa(url) { const r = await fetch(url); if (!r.ok) throw new Error('Não consegui baixar a voz. Confira a internet e tente de novo.'); const leitor = r.body.getReader(), partes = []; for (;;) { const { done, value } = await leitor.read(); if (done) break; partes.push(value); baixado += value.length; postMessage({ baixando: Math.min(1, baixado / TOTAL) }); } return new Response(new Blob(partes).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); }
const abrir = () => sessao ||= Promise.all([baixa(modelo), baixa(motor)]).then(([m, b]) => { ort.env.wasm.numThreads = 1; ort.env.wasm.wasmBinary = b; return ort.InferenceSession.create(new Uint8Array(m), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' }); }).catch((e) => { sessao = null; baixado = 0; throw e; });
onmessage = async ({ data: { id, fonemas, ritmo } }) => {
  try {
    const s = await abrir(); postMessage({ baixando: 1 }); const ids = [FONEMAS['^'], 0]; for (const c of fonemas) if (FONEMAS[c] != null && c !== '^' && c !== '$') ids.push(FONEMAS[c], 0); ids.push(FONEMAS.$);
    const r = await s.run({ input: new ort.Tensor('int64', BigInt64Array.from(ids, BigInt), [1, ids.length]), input_lengths: new ort.Tensor('int64', BigInt64Array.of(BigInt(ids.length)), [1]), scales: new ort.Tensor('float32', Float32Array.of(0.6, ritmo, 0.7), [3]) });
    const som = Float32Array.from(r[s.outputNames[0]].data); postMessage({ id, som }, [som.buffer]);
  } catch (e) { postMessage({ id, erro: String(e?.message || e) }); }
};
