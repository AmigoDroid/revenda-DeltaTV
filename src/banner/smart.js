/**
 * A "inteligência" do gerador: lê gênero, nota, data, nome e imagens do título e decide modelo, cor, cena, selo, botão e frase.
 * São regras nossas, no próprio aparelho: não usa IA paga, não manda dado para fora e responde na hora.
 */
import { MULTI, SINGLE } from './models.js';
import { futura } from './modelos-filme.js';
import { ler, valorDaCena } from './foco.js';
import { TONS, tmdb } from './render.js';

/** Clima do título. g = gêneros do TMDB; m = quanto cada modelo combina; cor = tons quando a imagem é sem cor. */
const CLIMAS = [
  { id: 'terror', nome: 'terror', g: ['Terror'], cor: ['vermelho', 'roxo'], m: { vhs: 8, duotom: 5, frase: 5, letras: 4, jornal: 4, cinema: 4, pelicula: 2, gibi: -8, celular: -2, galeria: -2 }, cta: ['Assista se tiver coragem', 'Assista agora'], frases: ['Você vai dormir de luz acesa.', 'Não assista sozinho.', 'Apague a luz. Se tiver coragem.', 'Tem barulho que é melhor não investigar.', 'O medo já está na sala.', 'Hoje ninguém dorme.'] },
  { id: 'infantil', nome: 'para a família', g: ['Animação', 'Família', 'Infantil'], cor: ['ciano', 'dourado', 'rosa', 'verde'], m: { gibi: 8, estreia: 5, fotos: 5, celular: 3, faixas: 4, poster: 3, vhs: -9, jornal: -4, duotom: -2 }, cta: ['Assista em família', 'Chame a criançada'], frases: ['Diversão para a casa inteira.', 'Prepare a pipoca e chame a criançada.', 'A sessão pipoca de hoje já tem dono.', 'Para rir junto, do menor ao maior.', 'Hoje o sofá vai ficar pequeno.'] },
  { id: 'comedia', nome: 'comédia', g: ['Comédia'], cor: ['dourado', 'laranja', 'rosa'], m: { gibi: 6, estreia: 6, fotos: 5, celular: 4, ingresso: 4, faixas: 2, vhs: -4, jornal: 1 }, cta: ['Venha rir', 'Assista agora'], frases: ['Pode rir alto, o vizinho entende.', 'Seu dia estava precisando disso.', 'Risada garantida no sofá.', 'Bom humor sem hora para acabar.', 'Aperte o play e esqueça o resto.'] },
  { id: 'romance', nome: 'romance', g: ['Romance', 'Novela'], cor: ['rosa', 'vermelho', 'roxo'], m: { fotos: 7, revista: 5, galeria: 5, frase: 5, vidro: 4, cinema: 3, vhs: -8, gibi: -3, jornal: -2 }, cta: ['Assista a dois', 'Assista agora'], frases: ['Chame quem você ama.', 'Tem história que a gente sente.', 'Separe o lencinho.', 'Uma boa desculpa para ficar juntinho.', 'Para assistir de mãos dadas.'] },
  { id: 'ficcao', nome: 'ficção', g: ['Ficção científica', 'Ficção e fantasia'], cor: ['ciano', 'roxo', 'azul'], m: { neon: 8, faixas: 5, duotom: 5, vidro: 5, cinema: 4, notificacao: 3, celular: 2, jornal: -2, revista: -1 }, frases: ['O futuro chegou na sua tela.', 'E se fosse verdade?', 'Prepare-se para sair deste mundo.', 'A realidade é só o começo.', 'Depois deste, nada parece igual.'] },
  { id: 'fantasia', nome: 'fantasia', g: ['Fantasia'], cor: ['roxo', 'azul', 'dourado'], m: { cinema: 6, letras: 5, faixas: 4, vidro: 4, galeria: 3, poster: 3, jornal: -2 }, frases: ['Entre em outro mundo sem sair do sofá.', 'A magia começa quando a luz apaga.', 'Algumas portas só abrem uma vez.', 'Grandes histórias pedem uma tela grande.'] },
  { id: 'crime', nome: 'crime e suspense', g: ['Crime', 'Mistério', 'Suspense'], cor: ['azul', 'vermelho', 'dourado'], m: { jornal: 8, duotom: 5, pelicula: 4, frase: 5, cinema: 4, letras: 3, vhs: 3, gibi: -5 }, cta: ['Descubra agora', 'Assista agora'], frases: ['Todo mundo esconde alguma coisa.', 'Você vai desconfiar de todos.', 'A resposta estava na sua frente.', 'Ninguém é inocente até o fim.', 'Preste atenção nos detalhes.'] },
  { id: 'acao', nome: 'ação', g: ['Ação', 'Ação e aventura', 'Aventura', 'Guerra', 'Guerra e política', 'Faroeste'], cor: ['laranja', 'vermelho', 'azul'], m: { diagonal: 7, pelicula: 5, estreia: 5, faixas: 4, duotom: 4, letras: 4, gibi: 3, sala: 2, galeria: -2, revista: -2 }, frases: ['Segure firme no sofá.', 'Não dá nem tempo de piscar.', 'Aperte o cinto e o play.', 'Adrenalina do começo ao fim.', 'Respire fundo antes de começar.'] },
  { id: 'documentario', nome: 'história real', g: ['Documentário', 'História', 'Notícias', 'Entrevistas', 'Reality'], cor: ['dourado', 'azul'], m: { jornal: 7, revista: 6, fotos: 5, galeria: 4, frase: 3, neon: -5, gibi: -5, vhs: 1 }, frases: ['A realidade também surpreende.', 'Uma história que merece ser vista.', 'Você vai querer contar para alguém.', 'Tem coisa que só vendo para crer.'] },
  { id: 'musica', nome: 'música', g: ['Música'], cor: ['rosa', 'roxo', 'ciano'], m: { neon: 7, duotom: 6, letras: 4, estreia: 4, fotos: 3 }, frases: ['Aumente o volume.', 'Hoje o show é na sua sala.', 'Para ouvir com o corpo inteiro.'] },
  { id: 'drama', nome: 'drama', g: ['Drama'], cor: ['azul', 'dourado', 'roxo'], m: { revista: 5, cinema: 5, galeria: 4, frase: 5, vidro: 4, fotos: 3, letras: 2, gibi: -7, estreia: -1 }, frases: ['Uma história para levar com você.', 'Do tipo que fica na cabeça.', 'Vai mexer com você.', 'Tem silêncio que diz tudo.', 'Assista com o coração aberto.'] },
  { id: 'geral', nome: 'entretenimento', g: [], cor: ['roxo', 'azul', 'laranja'], m: { cinema: 5, poster: 4, vidro: 4, celular: 3, sala: 3, ingresso: 3 }, frases: ['A sua próxima história está aqui.', 'Hoje a sessão é no seu sofá.', 'Escolha o lugar e aperte o play.', 'Prepare a pipoca.'] },
];
/** Estilo e trilha do vídeo que combinam com o título. */
const VIDEO = { terror: ['trailer', 'tensao'], infantil: ['dinamico', 'animado'], comedia: ['dinamico', 'animado'], romance: ['elegante', 'suave'], ficcao: ['neon', 'eletronico'], fantasia: ['trailer', 'epico'], crime: ['trailer', 'tensao'], acao: ['trailer', 'epico'], documentario: ['elegante', 'suave'], musica: ['neon', 'eletronico'], drama: ['elegante', 'suave'], geral: ['trailer', 'epico'] };
export function videoDe(d) { const c = climaDe(d.genres), n = dias(d); const [estilo, musica] = VIDEO[c.id]; return n > 365 * 22 && ['terror', 'acao', 'crime', 'ficcao'].includes(c.id) ? { estilo: 'vhs', musica: c.id === 'ficcao' ? 'eletronico' : musica } : { estilo, musica }; }
/** O gênero mais marcante manda: um terror com drama é terror; uma animação de ação é para a família. */
export const climaDe = (generos = []) => CLIMAS.find((c) => c.g.some((g) => generos.includes(g))) || CLIMAS.at(-1);

/** Frase pronta nossa, de qualquer gênero (não é a oficial do título nem escrita pela pessoa). */
export const frasePronta = (f) => CLIMAS.some((c) => c.frases.includes(f));

const dias = (d) => (d.date ? Math.round((Date.now() - Date.parse(`${d.date}T12:00:00`)) / 86_400_000) : null);
const um = (l, r) => l[Math.floor(r() * l.length)];
/** Sorteio sempre igual para o mesmo título: a sugestão não muda a cada visita. */
export const semente = (n) => { let s = (Number(n) || 7) * 48271 % 2147483647 || 7; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; };

export function seloDe(d) {
  const n = dias(d); if (n == null) return ''; if (n < 0) { const [, m, dd] = d.date.split('-'); return n > -60 ? `Estreia ${dd}/${m}` : 'Em breve'; }
  if (n < 120) return 'Lançamento'; if (d.rating >= 8) return 'Imperdível'; if (n > 365 * 25) return 'Clássico'; if (d.type === 'tv' && d.seasons >= 3) return 'Para maratonar'; return d.rating >= 7 ? 'Vale a pena' : 'Dica de hoje';
}
export const ctaDe = (d, r = semente(d.id)) => (futura(d) ? 'Ative o lembrete' : um(climaDe(d.genres).cta || ['Assista agora'], r));
/** Frases que combinam com o título; a oficial do filme vem primeiro quando existe em português. */
export const frasesDe = (d) => [...(d.tagline && d.tagline.length <= 90 ? [d.tagline] : []), ...climaDe(d.genres).frases];

/** Nota de cada modelo para este título. `img` = imagens já abertas; `o` = textos; devolve do melhor para o pior, com os motivos. */
export function avaliar(d, { img = {}, formato = 'feed', o = {} } = {}) {
  const clima = climaDe(d.genres), n = dias(d), nome = d.title.length, luz = img.fundo ? ler(img.fundo).luz : 0.3, cenas = d.backdrops?.length || 0; const tall = formato === 'stories', wide = formato === 'horizontal';
  return SINGLE.map((model) => {
    const por = []; let v = 3; const mais = (cond, x, motivo) => { if (cond) { v += x; if (motivo && x > 2) por.push([x, motivo]); } }; const is = (...ids) => ids.includes(model.id);
    const c = clima.m[model.id] || 0; mais(true, c, c > 2 && `é ${clima.id === 'infantil' || clima.id === 'documentario' ? 'uma ' : ''}${clima.id === 'infantil' ? 'atração para a família' : clima.nome}`);
    mais(is('avaliacao') && d.rating >= 7.8, 7, `tem nota ${String(d.rating).replace('.', ',')}`); mais(is('avaliacao') && d.rating < 7, -20); mais(is('data') && n < 0, 12, 'ainda vai estrear'); mais(is('estreia') && n != null && n < 60, 3, 'é novidade'); mais(is('vhs') && n > 365 * 22, 6, `é de ${d.year}`); mais(is('jornal') && n > 365 * 40, 3); mais(is('sala', 'celular') && d.type === 'tv', 2);
    mais(is('letras') && nome <= 14, 5, 'tem nome curto'); mais(is('duotom') && nome <= 16, 3, 'tem nome curto'); mais(is('letras', 'duotom', 'gibi') && nome > 24, -6); mais(is('ingresso') && nome > 30, -3);
    mais(!d.backdrops?.length && !is('poster', 'cartaz', 'galeria', 'celular', 'ingresso', 'estreia'), -9); mais(is('poster', 'galeria') && !d.backdrops?.length, 5); mais(is('pelicula', 'fotos') && cenas >= 5, 2); mais(is('cinema', 'neon', 'vidro') && d.logos?.length, 1.5); mais(!d.overview && is('revista', 'jornal'), -7);
    mais(luz < 0.2 && is('duotom', 'jornal', 'faixas'), -3); mais(luz < 0.2 && is('neon', 'vhs', 'frase'), 2); mais(luz > 0.5 && is('letras', 'neon'), -2);
    mais(tall && is('notificacao'), 5, 'o formato é stories'); mais(tall && is('celular', 'pelicula', 'fotos'), 2); mais(wide && is('diagonal', 'cinema', 'pelicula', 'sala'), 2); mais(wide && is('cartaz'), -3); mais(is('cartaz'), -2);
    const nao = model.precisa?.(d, o) || ''; return { model, nota: nao ? -99 : v, nao, por: por.sort((a, b) => b[0] - a[0]).map(([, m]) => m).slice(0, 2) };
  }).sort((a, b) => b.nota - a.nota);
}
/** Escolhe um modelo com sorte: os que combinam mais saem mais, e `usados` evita repetir. */
export function sortearModelo(lista, usados = new Set(), r = Math.random) {
  const novos = lista.filter((x) => x.nota > 0 && !usados.has(x.model.id)); const de = novos.length ? novos : lista.filter((x) => x.nota > -90); const p = de.map((x) => Math.exp(Math.min(14, x.nota) / 3.2)); let k = r() * p.reduce((a, b) => a + b, 0); return de[p.findIndex((v) => (k -= v) <= 0)] || de[0];
}
/** Cor: a da própria imagem quando ela tem uma cor viva; senão a do clima. */
export function corDe(d, img, r, variar = false) { const tem = img?.fundo && ler(img.fundo).cor > 0.12; if (tem && (!variar || r() < 0.55)) return 'auto'; return variar && r() < 0.25 ? um(Object.keys(TONS), r) : um(climaDe(d.genres).cor, r); }

/** Posição da melhor cena do TMDB para o formato. Olha só miniaturas e desiste rápido se a internet estiver lenta. */
export async function melhorCena(d, formato, variar = 0) {
  const L = d.backdrops.filter((b) => !b.lang).slice(0, 8); if (L.length < 2) return 0; const deitado = formato === 'horizontal';
  const notas = Promise.all(L.map((b, i) => tmdb(b.file, 'w300').then((img) => valorDaCena(img, { deitado }) - i * 0.12 + Math.random() * variar, () => -9)));
  const r = await Promise.race([notas, new Promise((ok) => setTimeout(ok, 5000, null))]); if (!r) return 0; const melhor = r.indexOf(Math.max(...r)); return Math.max(0, d.backdrops.findIndex((b) => b.file === L[melhor].file));
}

/** Título do banner de vários, conforme o que há na lista. */
export function chamadaDe(model, itens, genero) { const n = Math.min(itens.length, model.max); const de = { terror: 'Noite de terror', comedia: 'Sessão de comédia', acao: 'Maratona de ação', romance: 'Para assistir a dois', animacao: 'Sessão pipoca', familia: 'Sessão em família', infantil: 'Para a criançada', ficcao: 'Maratona de ficção', suspense: 'Noite de suspense', crime: 'Quem é o culpado?', documentario: 'Histórias reais' }[genero]; if (model.id === 'ranking') return `Top ${n} da semana`; return de && ['mural', 'prateleira', 'trio', 'fatias'].includes(model.id) ? de : model.titulo; }
export const modelosDeGrupo = (n) => MULTI.filter((m) => n >= m.min && (m.id !== 'duelo' || n === 2));
