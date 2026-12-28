/**
 * O que a voz fala e quando. O resumo sai do começo da sinopse oficial, que conta de onde a história parte, e para antes de qualquer frase
 * que entregue o que acontece depois. A pessoa sempre vê o texto e pode trocar.
 */
import { nota } from '../blocks.js';
import { frasesDe } from '../smart.js';

export const RESUMO_MAX = 235; // letras: cabe nos 30 segundos com nome, nota e chamada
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
export function paraNarrar(d, menos = '') { let r = resumo(d); for (const f of frasesDe(d)) { if (r.length > 110) break; if (f !== menos && !r.includes(f)) r += `${r ? (/[.!?…]$/.test(r) ? ' ' : '. ') : ''}${f}`; } return r; }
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
const falar = (t) => (/[.!?…,;:]$/.test(t) ? t : `${t},`);
const frase = (t) => (/[.!?…]$/.test(t.trim()) ? t.trim() : `${t.trim()}.`);
const ORDEM = ['', 'Primeiro', 'Segundo', 'Terceiro', 'Quarto', 'Quinto', 'Sexto', 'Sétimo'];

/**
 * Cenas do vídeo na ordem em que aparecem, cada uma com o que a voz diz nela.
 * papel: igual ao de montarFilme; min: tempo mínimo na tela; diz: [{ texto, ingles }]; vale: quanto faz falta (o menor sai primeiro se não couber).
 */
export function roteiro({ d, itens, o, texto, rapido }) {
  const chamada = { papel: 'fim', min: 3.4, vale: 9, diz: [{ texto: [o.cta && frase(o.cta), o.nome && frase(o.nome)].filter(Boolean).join(' ') || 'Assista agora.' }] };
  if (itens) { const conta = emContagem(o.titulo), n = itens.length; const L = itens.map((x, i) => [x, conta ? i + 1 : 0]); if (conta) L.reverse(); return [{ papel: 'titulo', min: 2.8, vale: 8, diz: [{ texto: frase(o.titulo || 'Escolha o seu') }] }, ...L.map(([x, p]) => ({ papel: 'item', min: 2.2, vale: 9, diz: [...(p ? [{ texto: n > 5 ? `${ORDEM[p]}.` : `${ORDEM[p]} lugar.` }] : []), { texto: frase(x.title), ingles: !!x.ingles }] })), chamada]; }
  const gancho = (o.frase || '').trim(); const legs = legendas(texto ?? paraNarrar(d, gancho)); const dados = [o.dados && d.rating >= 7 && `Nota ${nota(d.rating)} do público.`, o.dados && d.seasons > 1 && `São ${d.seasons} temporadas.`].filter(Boolean).join(' ');
  return [{ papel: 'abre', min: 2.4, vale: 2, mostra: gancho, diz: gancho && gancho.length <= 80 ? [{ texto: frase(gancho) }] : [] }, { papel: 'titulo', min: 2.6, vale: 8, diz: [{ texto: frase(d.title), ingles: !!d.ingles }] }, ...legs.map((t, i) => ({ papel: 'foto', min: 2.4, vale: 7 - i * 0.1, mostra: mostrar(t, i === legs.length - 1), diz: [{ texto: falar(t) }] })), ...Array.from({ length: Math.max(0, 3 - legs.length) }, () => ({ papel: 'foto', min: 2.2, vale: 0.5, mostra: '', diz: [] })), { papel: 'dados', min: 3, vale: 1, diz: dados ? [{ texto: dados }] : [] }, ...(rapido ? [{ papel: 'montagem', min: 1.6, vale: 0, diz: [] }] : []), chamada];
}

const ENTRADA = 0.5, FOLGA = 0.3; export const PRESSA_MAX = 1.16;
const precisa = (c, r = 1) => Math.max(c.min, c.dur ? (c.papel === 'abre' ? 0.25 : ENTRADA) + c.dur / r + FOLGA : 0);
/**
 * Encaixa as falas no tempo do vídeo. cenas: as do roteiro, com `dur` (segundos da fala em ritmo normal).
 * Se não couber: fala um pouco mais rápido; depois tira a nota, a frase de abertura e, em último caso, o fim do resumo.
 */
export function encaixar(cenas, total = 30) {
  let L = cenas.map((c) => ({ ...c })), cortou = false; const soma = (r) => L.reduce((s, c) => s + precisa(c, r), 0);
  while (soma(PRESSA_MAX) > total) { const alvo = L.filter((c) => c.vale < 8 && (c.dur || c.papel === 'foto' || c.papel === 'montagem')).sort((a, b) => a.vale - b.vale)[0]; if (!alvo) break; if (alvo.papel === 'foto') { cortou ||= alvo.diz.length > 0; L = L.filter((c) => c !== alvo); } else if (alvo.papel === 'montagem') L = L.filter((c) => c !== alvo); else { alvo.dur = 0; alvo.diz = []; } }
  let ritmo = 1; while (ritmo < PRESSA_MAX && soma(ritmo) > total) ritmo += 0.01; ritmo = Math.min(PRESSA_MAX, ritmo); const t = L.map((c) => precisa(c, ritmo)); let sobra = total - t.reduce((a, b) => a + b, 0); if (sobra < 0) { const k = total / (total - sobra); t.forEach((v, i) => { t[i] = v * k; }); sobra = 0; }
  const peso = { fim: 1.6, titulo: 1.2, abre: 0.8, dados: 1, montagem: 0.4, item: 1, foto: 1 }; const pt = L.reduce((s, c) => s + peso[c.papel], 0); L.forEach((c, i) => { t[i] += (sobra * peso[c.papel]) / pt; }); let ini = 0; const falas = []; L.forEach((c, i) => { if (c.diz.length) falas.push({ t: ini + (c.papel === 'abre' ? 0.25 : ENTRADA), diz: c.diz, dur: c.dur / ritmo }); ini += t[i]; });
  return { ritmo, cortou, falas, tempos: t, papeis: L.map((c) => c.papel), gancho: L.find((c) => c.papel === 'abre')?.mostra || '', legs: L.filter((c) => c.papel === 'foto').map((c) => c.mostra) };
}
