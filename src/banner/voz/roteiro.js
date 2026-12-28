/**
 * O que a voz fala e quando. O resumo sai do começo da sinopse oficial, que conta de onde a história parte, e para antes de qualquer frase
 * que entregue o que acontece depois. A pessoa sempre vê o texto e pode trocar.
 */
import { nota } from '../blocks.js';
import { frasesDe } from '../smart.js';

export const RESUMO_MAX = 210; // letras: cabe nos 30 segundos com nome, nota e chamada
/** Entrega o meio ou o fim da história: a frase inteira (e o que vem depois) fica de fora. */
const ENTREGA = /(^|[^\p{L}])(no (final|fim|desfecho)|ao final|por fim|finalmente|reviravolta|na verdade|a verdade (é|era)|revela(m)? (ser|que)|se revela|descobre(m)? (que|a verdade|quem)|acaba(m)? (morrendo|sendo|descobrindo|matando|se )|morre(m|u)?|é (morto|morta|assassinad[oa]|traíd[oa]|capturad[oa])|se sacrifica|trai|traição|consegue(m)? (derrotar|escapar|vencer|salvar|fugir)|derrota(m)?|sobrevive(m)?|anos depois|meses depois|(primeira|segunda|terceira|quarta|quinta|nova|última) temporada|último episódio)(?=$|[^\p{L}])/iu;
/** Entrega tudo mesmo na primeira frase: corta antes. */
const GRAVE = /(^|[^\p{L}])((o|a) (verdadeir[oa] )?(assassin[oa]|culpad[oa]|traidor|traidora|vilão|vilã) (é|era)|morre(m)? no fi(nal|m)|que na verdade (é|era|são)|revela(-se)? ser)(?=$|[^\p{L}])/iu;
const LIGA = new Set(['e', 'que', 'para', 'quando', 'enquanto', 'mas', 'até', 'onde', 'com', 'em', 'de', 'do', 'da', 'por', 'como', 'antes', 'após', 'sem', 'se', 'ou']);
const FORTE = new Set(['e', 'que', 'para', 'quando', 'enquanto', 'mas', 'até', 'onde', 'antes', 'após', 'como', 'sem']); const ARTIGO = /^(o|a|os|as|um|uma|seu|sua|no|na)$/i; const SIGLA = /^(Dr|Dra|Sr|Sra|Srta|Prof|St|Jr|vs|Cap|Gen|Sgt|\p{Lu})\.$/u;

/** Frases inteiras. "Dr. House" e "J. K. Rowling" não terminam frase. */
function frases(s) { const out = []; let u = ''; for (const p of s.split(' ')) { u += (u ? ' ' : '') + p; if (/[.!?…]["”']?$/.test(p) && !SIGLA.test(p)) { out.push(u); u = ''; } } if (u) out.push(u); return out; }
/** Corta uma frase comprida em uma pausa natural, com pelo menos `min` letras. Termina em reticências: fica o suspense. */
function encurtar(f, max, min) {
  let melhor = 0, valor = -1; const ps = f.split(' '); let n = 0; for (let i = 0; i < ps.length - 1; i += 1) { n += ps[i].length + (i ? 1 : 0); if (n > max) break; if (n < min || LIGA.has(ps[i].toLowerCase()) || ARTIGO.test(ps[i])) continue; const prox = ps[i + 1].toLowerCase(); const v = (/[,;:]$/.test(ps[i]) ? 60 : ['quando', 'enquanto', 'mas', 'até', 'antes', 'sem'].includes(prox) ? 45 : ['e', 'que', 'para', 'onde'].includes(prox) ? 20 : -99) + n * 0.35; if (v > valor) { valor = v; melhor = n; } }
  return melhor ? `${f.slice(0, melhor).replace(/[\s,;:]+$/, '')}…` : '';
}
/** Texto pronto para a voz: o resumo e, quando ele é curto (ou não existe em português), frases do clima do título. */
export function paraNarrar(d, menos = '') { let r = resumo(d); for (const f of frasesDe(d)) { if (r.length > 120) break; if (f !== menos && !r.includes(f)) r += `${r ? (/[.!?…]$/.test(r) ? ' ' : '. ') : ''}${f}`; } return r; }
/** Resumo sem spoiler. '' quando não há sinopse em português. */
export function resumo(d) {
  const s = (d?.overview || '').replace(/\s*[([][^)\]]*[)\]]/g, '').replace(/[“”"«»]/g, '').replace(/\s+/g, ' ').replace(/\s+([,.!?])/g, '$1').trim(); if (!s) return ''; const L = frases(s); let a = L[0]; const g = GRAVE.exec(a); if (g) a = encurtar(a, g.index + 1, 30) || encurtar(a, RESUMO_MAX, 30);
  let r = a.length > RESUMO_MAX ? encurtar(a, RESUMO_MAX - 10, 80) || `${a.slice(0, a.lastIndexOf(' ', RESUMO_MAX - 10))}…` : a; if (g || r !== a) return r;
  for (const f of L.slice(1)) { if (ENTREGA.test(f)) break; if (r.length + f.length + 1 <= RESUMO_MAX) { r += ` ${f}`; continue; } const resto = RESUMO_MAX - r.length - 2; const c = resto > 60 ? encurtar(f, resto, 45) : ''; if (c) r += ` ${c}`; break; } return r;
}

/** Divide o resumo em legendas, uma por cena: perto de `ideal` letras cada e, de preferência, em uma pausa da frase. */
export function legendas(s, ideal = 60, max = 4) {
  const ps = s.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean); if (!ps.length) return []; const N = ps.length, pos = [0]; ps.forEach((p, i) => pos.push(pos[i] + p.length + 1)); const fecha = ps.map((p) => /[.!?…]$/.test(p) && !SIGLA.test(p)); const pontos = [0]; fecha.forEach((f, i) => pontos.push(pontos[i] + (f ? 1 : 0)));
  const custo = (i) => { if (i === N || fecha[i - 1]) return 0; const p = ps[i - 1].toLowerCase(), q = ps[i].toLowerCase(); if (/[,;:]$/.test(p)) return 0.05; return SIGLA.test(ps[i - 1]) || LIGA.has(p) || ARTIGO.test(p) ? 3 : FORTE.has(q) ? 0.35 : LIGA.has(q) ? 0.9 : 1.8; };
  const M = Array.from({ length: max + 1 }, () => new Array(N + 1).fill(Infinity)), de = Array.from({ length: max + 1 }, () => new Array(N + 1).fill(0)); M[0][0] = 0; for (let k = 1; k <= max; k += 1) for (let i = k; i <= N; i += 1) for (let j = k - 1; j < i; j += 1) { const v = M[k - 1][j] + ((pos[i] - pos[j] - ideal) / ideal) ** 2 + custo(i) + 0.3 * (pontos[i - 1] - pontos[j]); if (v < M[k][i]) { M[k][i] = v; de[k][i] = j; } }
  let n = 1; for (let k = 2; k <= max; k += 1) if (M[k][N] < M[n][N]) n = k; const out = []; for (let k = n, i = N; k > 0; k -= 1) { const j = de[k][i]; out.unshift(ps.slice(j, i).join(' ')); i = j; } return out;
}
/** Lista com nome de ranking é contada de trás para frente, até o primeiro lugar. */
export const emContagem = (titulo) => /\btop\b|pódio|podio|melhores/i.test(titulo || '');
const mostrar = (t, fim) => { const x = t.replace(/[\s,;:]+$/, ''); return /[.!?…]$/.test(x) ? x : fim ? `${x}.` : `${x}…`; };
const frase = (t) => (/[.!?…]$/.test(t.trim()) ? t.trim() : `${t.trim()}.`);
const ORDEM = ['', 'Primeiro', 'Segundo', 'Terceiro', 'Quarto', 'Quinto', 'Sexto', 'Sétimo'];

/**
 * Cenas do vídeo na ordem em que aparecem, cada uma com o que a voz diz nela.
 * papel: igual ao de montarFilme; min: tempo mínimo na tela; diz: [{ texto, ingles }]; bloco: faz parte do resumo, dito de uma vez só, sem parar entre as cenas; vale: quanto faz falta (o menor sai primeiro se não couber).
 */
export function roteiro({ d, itens, o, texto, rapido }) {
  const chamada = { papel: 'fim', min: 3.4, vale: 9, diz: [{ texto: [o.cta && frase(o.cta), o.nome && frase(o.nome)].filter(Boolean).join(' ') || 'Assista agora.' }] };
  if (itens) { const conta = emContagem(o.titulo), n = itens.length; const L = itens.map((x, i) => [x, conta ? i + 1 : 0]); if (conta) L.reverse(); return [{ papel: 'titulo', min: 2.8, vale: 8, diz: [{ texto: frase(o.titulo || 'Escolha o seu') }] }, ...L.map(([x, p]) => ({ papel: 'item', min: 2.2, vale: 9, diz: [...(p ? [{ texto: n > 5 ? `${ORDEM[p]}.` : `${ORDEM[p]} lugar.` }] : []), { texto: frase(x.title), ingles: !!x.ingles }] })), chamada]; }
  const gancho = (o.frase || '').trim(); const legs = legendas(texto ?? paraNarrar(d, gancho)); const dados = [o.dados && d.rating >= 7 && `Nota ${nota(d.rating)} do público.`, o.dados && d.seasons > 1 && `São ${d.seasons} temporadas.`].filter(Boolean).join(' ');
  return [{ papel: 'abre', min: 2.4, vale: 2, mostra: gancho, diz: gancho && gancho.length <= 80 ? [{ texto: frase(gancho) }] : [] }, { papel: 'titulo', min: 2.6, vale: 8, diz: [{ texto: frase(d.title), ingles: !!d.ingles }] }, ...legs.map((t, i) => ({ papel: 'foto', bloco: true, min: 1.6, vale: 7 - i * 0.1, mostra: mostrar(t, i === legs.length - 1), diz: [{ texto: t }] })), ...Array.from({ length: Math.max(0, 3 - legs.length) }, () => ({ papel: 'foto', min: 2.2, vale: 0.5, mostra: '', diz: [] })), { papel: 'dados', min: 3, vale: 1, diz: dados ? [{ texto: dados }] : [] }, ...(rapido ? [{ papel: 'montagem', min: 1.6, vale: 0, diz: [] }] : []), chamada];
}

/** Peso de um trecho no tempo da fala: letras e as pausas da pontuação. */
const peso = (t) => t.replace(/[^\p{L}\p{N}]/gu, '').length + 3 * (t.match(/[,;:–—]/g) || []).length + 7 * (t.match(/[.!?…]+/g) || []).length;
/** Quando cada palavra é dita, em segundos, sabendo quando o trecho começa e acaba. */
function relogio(texto, ini, fim) { const ps = texto.trim().split(/\s+/).filter(Boolean), v = ps.map((p) => peso(p) + 1.2), soma = v.reduce((a, b) => a + b, 0) - (/[.!?…,;:]$/.test(ps.at(-1) || '') ? 3 : 0); let x = 0; return ps.map((_, i) => { const t = ini + ((fim - ini) * x) / Math.max(1, soma); x += v[i]; return t; }); }
/**
 * Acha na fala contínua as pausas entre um trecho e outro, para a cena trocar ali. Procura o silêncio mais comprido perto do ponto esperado.
 * Devolve, para cada troca, { para, corta, volta } em segundos: a voz parou, a cena troca, a voz volta.
 */
export function pausas(som, sr, textos) {
  const J = Math.round(sr / 100), n = Math.floor(som.length / J), e = new Float32Array(n); for (let i = 0; i < n; i += 1) { let s = 0; for (let k = i * J; k < (i + 1) * J; k += 1) s += som[k] * som[k]; e[i] = Math.sqrt(s / J); }
  const alto = Float32Array.from(e).sort()[Math.floor(n * 0.9)] || 1, quieto = alto * 0.07; const M = textos.length - 1, ac = [0]; textos.forEach((t) => ac.push(ac.at(-1) + peso(t))); const achou = new Array(M).fill(null), pontuado = (k) => /[.!?…,;:]$/.test(textos[k]);
  // Primeiro as pausas de pontuação, que dá para ouvir; elas servem de referência para as trocas no meio da frase
  for (const vez of [true, false]) for (let k = 0; k < M; k += 1) {
    if (pontuado(k) !== vez) continue; let a = k - 1; while (a >= 0 && !achou[a]) a -= 1; let b = k + 1; while (b < M && !achou[b]) b += 1; const ia = a < 0 ? 0 : achou[a].f, ib = b >= M ? n : achou[b].i; const alvo = ia + ((ib - ia) * (ac[k + 1] - ac[a + 1])) / Math.max(1, ac[b + 1 > M ? M + 1 : b + 1] - ac[a + 1]), jan = vez ? 110 : 14; const de = Math.max(ia + 30, Math.round(alvo - jan)), ate = Math.min(ib - 20, Math.round(alvo + jan)); let melhor = null;
    if (vez) for (let i = de; i < ate; i += 1) { if (e[i] > quieto) continue; let f = i; while (f < n && e[f] <= quieto) f += 1; const tam = f - i; if (tam >= 6) { const v = Math.min(tam, 45) - Math.abs((i + f) / 2 - alvo) * 0.3; if (!melhor || v > melhor.v) melhor = { v, i, f }; } i = f; }
    if (!melhor) { let m = Math.max(1, Math.min(n - 2, Math.round(alvo))), mv = Infinity; for (let i = Math.max(1, de); i < Math.min(n - 1, ate); i += 1) { const v = (e[i - 1] + e[i] + e[i + 1]) / alto + Math.abs(i - alvo) * 0.03; if (v < mv) { mv = v; m = i; } } melhor = { i: m, f: m }; } achou[k] = melhor;
  }
  return achou.map((m) => ({ para: m.i / 100, corta: Math.max(m.f - m.i > 3 ? m.i + 2 : m.i, m.f - 35) / 100, volta: m.f / 100 }));
}

const ENTRADA = 0.5, FOLGA = 0.3; export const PRESSA_MAX = 1.18; const CALMA = 0.94;
const inicio = (c) => (c.papel === 'abre' ? 0.25 : ENTRADA);
/** Tempo de tela de que a cena precisa. No meio do resumo, é só o tempo da fala: a voz não para. */
function precisa(L, i, r) { const c = L[i]; if (!c.dur) return c.min; const ant = c.bloco && L[i - 1]?.bloco, prox = c.bloco && L[i + 1]?.bloco; const v = c.dur / r + (ant ? 0 : inicio(c)) + (prox ? 0 : FOLGA); return ant || prox ? v : Math.max(c.min, v); }
const somar = (L, r) => L.reduce((s, _, i) => s + precisa(L, i, r), 0);
/** Ritmo para a fala caber com folga: um pouco mais calma quando sobra tempo, mais rápida quando falta. */
export function ritmoPara(cenas, total = 30) { let r = CALMA; while (r < PRESSA_MAX && somar(cenas, r) > total - (r < 1 ? 2.5 : 0)) r += 0.03; /* passos largos: mudar pouco não obriga a falar tudo de novo */ return Math.min(PRESSA_MAX, r); }
/**
 * Encaixa as falas no tempo do vídeo. cenas: as do roteiro, com `dur` (segundos de fala).
 * Se não couber: fala mais rápido, até `pressa`; depois tira a nota, a frase de abertura e, em último caso, o fim do resumo.
 */
export function encaixar(cenas, pressa = PRESSA_MAX, total = 30) {
  let L = cenas.map((c) => ({ ...c })), cortou = false;
  while (somar(L, pressa) > total) { const alvo = L.filter((c) => c.vale < 8 && (c.dur || c.papel === 'foto' || c.papel === 'montagem')).sort((a, b) => a.vale - b.vale)[0]; if (!alvo) break; if (alvo.papel === 'foto') { cortou ||= alvo.diz.length > 0; L = L.filter((c) => c !== alvo); } else if (alvo.papel === 'montagem') L = L.filter((c) => c !== alvo); else { alvo.dur = 0; alvo.diz = []; } }
  let ritmo = 1; while (ritmo < pressa && somar(L, ritmo) > total) ritmo += 0.005; ritmo = Math.min(pressa, ritmo); const t = L.map((_, i) => precisa(L, i, ritmo)); let sobra = total - t.reduce((a, b) => a + b, 0); if (sobra < 0) { const k = total / (total - sobra); t.forEach((v, i) => { t[i] = v * k; }); sobra = 0; }
  const quer = { fim: 1.6, titulo: 1.2, abre: 0.8, dados: 1, montagem: 0.4, item: 1, foto: 1 }; const pt = L.map((c, i) => (c.bloco && L[i + 1]?.bloco ? 0 : c.bloco ? 0.5 : quer[c.papel])), soma = pt.reduce((a, b) => a + b, 0); L.forEach((c, i) => { t[i] += (sobra * pt[i]) / soma; });
  const falas = []; let ini = 0; L.forEach((c, i) => { const seguida = c.bloco && L[i - 1]?.bloco; c.palavras = c.dur && c.mostra ? relogio(c.mostra, (seguida ? c.volta : inicio(c)) / (seguida ? ritmo : 1), (seguida ? 0 : inicio(c)) + c.para / ritmo) : null; if (c.diz.length) { if (seguida) falas.at(-1).dur += c.dur / ritmo; else falas.push({ t: ini + inicio(c), grupo: c.grupo, dur: c.dur / ritmo }); } ini += t[i]; });
  const fotos = L.filter((c) => c.papel === 'foto'); const abre = L.find((c) => c.papel === 'abre'); return { ritmo, cortou, falas, tempos: t, papeis: L.map((c) => c.papel), gancho: abre?.mostra || '', legs: fotos.map((c) => c.mostra), palavras: { gancho: abre?.palavras, legs: fotos.map((c) => c.palavras) } };
}
