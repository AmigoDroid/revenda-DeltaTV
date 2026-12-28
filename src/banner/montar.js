/** Da receita (modelo, cor, cena, textos) ao arquivo pronto. Usado pelo editor e pelo gerador aleatório. */
import { FORMATS } from './models.js';
import { duracao, nota } from './blocks.js';
import { luminance, paint, paletteFor, tmdb, toBlob } from './render.js';
import { avaliar, corDe, ctaDe, frasesDe, seloDe, semente } from './smart.js';

/* ---------- imagens ---------- */
export const arquivosDe = (d, bg = 0, po = 0) => ({ fundo: d.backdrops[bg]?.file, cartaz: d.posters[po]?.file || d.poster, limpo: d.posters.find((p, i) => i > 0 && !p.lang && p.h > p.w)?.file, logo: d.logos[0]?.file, cenas: d.backdrops.filter((b, i) => i !== bg && !b.lang).slice(0, 4).map((b) => b.file) });
/** nivel: 'previa' (leve), 'lote' (boa, sem encher a memória) ou 'final' (a maior que existe). */
export async function abrirImagens(f, nivel = 'previa') {
  const g = nivel !== 'previa', k = nivel !== 'lote'; const abre = (n, s) => (n ? tmdb(n, s, k).catch(() => null) : null);
  const [fundo, cartaz, cartazLimpo, logo, ...cenas] = await Promise.all([abre(f.fundo, g ? 'original' : 'w1280'), abre(f.cartaz, nivel === 'final' ? 'original' : 'w780'), abre(f.limpo, g ? 'original' : 'w780'), abre(f.logo, 'w500'), ...f.cenas.map((c) => abre(c, g ? 'w1280' : 'w780'))]);
  if (!cartaz && !fundo) throw new Error('Não consegui abrir as imagens deste título. Confira a internet e tente de novo.');
  return { fundo, cartaz: cartaz || fundo, cartazLimpo, logo, logoLuz: logo ? luminance(logo) : 1, cenas: cenas.filter(Boolean) };
}
export const abrirGrupo = (itens, grande = false, guardar = true) => Promise.all(itens.map(async (t, i) => {
  const cartaz = await tmdb(t.poster, grande && i < 6 ? 'w780' : 'w500', guardar).catch((e) => { if (t.cartaz) return t.cartaz; throw e; }); const fundo = t.backdrop ? await tmdb(t.backdrop, grande ? 'w1280' : 'w780', guardar).catch(() => t.fundo || null) : null; return { ...t, cartaz, fundo };
}));

/* ---------- receita ---------- */
/** Sugestão para o título: o que combina mais com ele. Sempre a mesma para o mesmo título. */
export function sugerir(d, img, formato) {
  const r = semente(d.id), frases = frasesDe(d); const frase = d.tagline && frases[0] === d.tagline ? frases[0] : frases[Math.floor(r() * frases.length)]; const lista = avaliar(d, { img, formato, o: { frase } });
  return { lista, rx: { model: lista[0].model.id, cor: corDe(d, img, r), selo: seloDe(d), cta: ctaDe(d), frase, texto: d.overview ? 'sinopse' : 'frase', nota: !(d.rating && d.rating < 6) } };
}
/** Textos e marca que os modelos leem. `m` = marca da revenda (useMarca). */
export const opcoes = (rx, pref, m) => ({ logo: pref.marca && !!m.mine, nome: pref.marca ? m.nome.trim() : '', contato: pref.marca ? m.contato.trim() : '', cta: (rx.cta || '').trim(), selo: (rx.selo || '').trim(), texto: rx.texto, frase: (rx.frase || '').trim(), titulo: (rx.titulo || '').trim(), dados: pref.dados, logoFilme: pref.logoFilme });
/** Tudo o que paint() precisa. */
export function trabalho({ model, format, d, img, itens, rx, pref, m, corRevenda }) {
  const base = itens ? itens[0].fundo || itens[0].cartaz : img.fundo || img.cartaz;
  return { model, format, d: itens ? null : { ...d, overview: rx.resumo ?? d.overview, rating: rx.nota === false ? null : d.rating }, itens: itens ? itens.slice(0, model.max) : null, img: { ...(img || {}), marca: m.mine?.img, marcaVazada: m.mine?.vazada }, o: { ...opcoes(rx, pref, m), ...(itens ? { titulo: (rx.titulo || '').trim() || model.titulo } : {}) }, pal: paletteFor(rx.cor, base, corRevenda || 'roxo') };
}

/* ---------- arquivo ---------- */
export const slug = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'banner';
/** Refaz o desenho com as imagens grandes. `job` é o da prévia: a cor continua a mesma que a pessoa viu. */
export async function arquivo({ job, files, format = job.format, nivel = 'final' }) {
  const lote = nivel === 'lote'; const img = job.itens ? job.img : { ...job.img, ...(await abrirImagens(files, nivel).catch(() => ({}))) }; const itens = job.itens ? await abrirGrupo(job.itens, true, !lote).catch(() => job.itens) : null;
  const c = document.createElement('canvas'); paint(c, { ...job, format, img, itens }); const blob = await toBlob(c); c.width = 1; c.height = 1; return new File([blob], `${slug(itens ? job.o.titulo : job.d.title)}-${job.model.id}-${format.id}.jpg`, { type: 'image/jpeg' });
}
export function baixar(f) { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60_000); }
export const formatoDe = (id) => FORMATS.find((f) => f.id === id) || FORMATS[0];

const TAGS = { Terror: '#terror', Comédia: '#comedia', Ação: '#acao', 'Ação e aventura': '#acao', Romance: '#romance', Animação: '#animacao', Drama: '#drama', Suspense: '#suspense', 'Ficção científica': '#ficcaocientifica', Documentário: '#documentario', Família: '#familia', Aventura: '#aventura', Crime: '#policial' };
/** Legenda pronta para colar na publicação. */
export function legenda(job) {
  const { d, itens, o, model } = job; const linhas = itens ? [o.titulo, '', ...itens.map((t, i) => `${['ranking', 'podio'].includes(model.id) ? `${i + 1}. ` : '• '}${t.title}${t.year ? ` (${t.year})` : ''}`)]
    : [`${d.title}${d.year ? ` (${d.year})` : ''}`, [d.rating && `⭐ ${nota(d.rating)}`, d.genres.slice(0, 2).join(', '), d.minutes && duracao(d.minutes), d.seasons && `${d.seasons} temporada${d.seasons === 1 ? '' : 's'}`].filter(Boolean).join(' · '), '', o.frase, '', d.overview];
  const fim = [o.cta, o.contato].filter(Boolean).join(': '); const tags = [...new Set(itens ? ['#filmes', '#series'] : [d.type === 'tv' ? '#series' : '#filmes', ...d.genres.map((g) => TAGS[g]).filter(Boolean)])].concat('#dicadehoje').slice(0, 5).join(' ');
  return [...linhas, '', fim, o.nome, '', tags].filter((l) => l != null).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

/* ---------- vários arquivos em um .zip (sem compactar: foto já é compactada) ---------- */
let tabela = null;
function crc(b) { tabela ||= Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; }); let c = 0xffffffff; for (let i = 0; i < b.length; i += 1) c = tabela[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
/** entradas: [[nome, Blob | texto]]. Nomes repetidos ganham número. */
export async function zipar(entradas, nome) {
  const partes = [], centro = [], vistos = new Map(); let pos = 0; const t = new Date(); const hora = (t.getHours() << 11) | (t.getMinutes() << 5) | (t.getSeconds() >> 1), dia = ((t.getFullYear() - 1980) << 9) | ((t.getMonth() + 1) << 5) | t.getDate(); const e = new TextEncoder();
  for (const [n0, v] of entradas) {
    const q = (vistos.get(n0) || 0) + 1; vistos.set(n0, q); const n = e.encode(q > 1 ? n0.replace(/(\.\w+)$/, `-${q}$1`) : n0); const corpo = typeof v === 'string' ? e.encode(v) : new Uint8Array(await v.arrayBuffer()); const s = crc(corpo);
    const cab = (central) => { const h = new DataView(new ArrayBuffer(central ? 46 : 30)); let p = 0; const u32 = (x) => { h.setUint32(p, x, true); p += 4; }, u16 = (x) => { h.setUint16(p, x, true); p += 2; }; u32(central ? 0x02014b50 : 0x04034b50); if (central) u16(20); u16(20); u16(0x0800); u16(0); u16(hora); u16(dia); u32(s); u32(corpo.length); u32(corpo.length); u16(n.length); u16(0); if (central) { u16(0); u16(0); u16(0); u32(0); u32(pos); } return new Uint8Array(h.buffer); };
    centro.push(cab(true), n); partes.push(cab(false), n, corpo); pos += 30 + n.length + corpo.length;
  }
  const tam = centro.reduce((x, y) => x + y.length, 0); const f = new DataView(new ArrayBuffer(22)); f.setUint32(0, 0x06054b50, true); f.setUint16(8, entradas.length, true); f.setUint16(10, entradas.length, true); f.setUint32(12, tam, true); f.setUint32(16, pos, true); return new File([...partes, ...centro, new Uint8Array(f.buffer)], nome, { type: 'application/zip' });
}
