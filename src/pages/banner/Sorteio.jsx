/** Gerador aleatório: sorteia títulos, monta um banner diferente para cada um e entrega todos prontos. */
import { useMemo, useRef, useState } from 'react';
import { rp } from '../../api.js';
import { Icon } from '../../icons.jsx';
import { Callout, useUi } from '../../ui.jsx';
import { MULTI, SINGLE } from '../../banner/models.js';
import { abrirGrupo, abrirImagens, arquivo, arquivosDe, baixar, formatoDe, legenda, sugerir, trabalho, zipar } from '../../banner/montar.js';
import { chamadaDe, corDe, frasesDe, melhorCena, modelosDeGrupo, sortearModelo } from '../../banner/smart.js';
import { Canvas, Formatos, GENEROS, LISTS, Switch, read, write } from './partes.jsx';

const VISTOS = 'banner-sorteados'; const rnd = (n) => Math.floor(Math.random() * n); const um = (l) => l[rnd(l.length)];
const misturar = (l) => { const a = [...l]; for (let i = a.length - 1; i > 0; i -= 1) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const chave = (t) => `${t.type}${t.id}`;

/** Títulos sorteados do TMDB, sem repetir os que já saíram há pouco. */
async function titulos({ tipo, tema, quantos }) {
  const tipos = ['movie', 'tv'].filter((t) => (tipo === 'misto' || tipo === t) && (tema === 'tudo' || [...LISTS[t], ...GENEROS[t]].some(([k]) => k === tema))); const vistos = new Set(read(VISTOS) || []); const achados = new Map(), velhos = new Map(); let erro = null;
  for (let volta = 0; volta < 6 && achados.size < quantos * 1.5; volta += 1) {
    const type = tipos[volta % tipos.length], list = tema === 'tudo' ? um(['alta', 'populares', 'avaliados', um(GENEROS[type])[0]]) : tema; const page = volta > 3 ? volta - 3 : 1 + rnd(list === 'cinema' || list === 'breve' ? 2 : 5);
    try { const r = await rp('/banners/catalog', { query: { type, list, page } }); for (const t of r.data) if (t.backdrop) (vistos.has(chave(t)) ? velhos : achados).set(chave(t), t); } catch (e) { erro = e; if (volta > 1) break; }
  }
  const l = [...misturar([...achados.values()]), ...misturar([...velhos.values()])]; if (!l.length) throw erro || new Error('Não achei títulos com estas opções. Tente outro tema.'); return l;
}

function Cartao({ item, format, pref, m, onBaixar, onEditar, onRefazer, busy }) {
  const job = useMemo(() => (item.rx ? trabalho({ model: [...SINGLE, ...MULTI].find((x) => x.id === item.rx.model), format, d: item.d, img: item.img, itens: item.itens, rx: item.rx, pref, m, corRevenda: m.cor }) : null), [item, format, pref, m]); item.job = job;
  return <article className="bn-card"><button type="button" className="bn-art" disabled={!job} onClick={() => onEditar(item)} aria-label={`Editar o banner ${item.nome || ''}`}>{item.erro ? <span className="bn-noimg">Não consegui montar este. Toque em Refazer.</span> : job ? <Canvas job={job} largura={format.w > format.h ? 640 : 480} lento label={`Banner de ${item.nome}, modelo ${job.model.name}`} /> : <span className="skeleton" style={{ aspectRatio: `${format.w} / ${format.h}` }} />}</button>
    <div className="bn-cap"><b>{item.nome || 'Sorteando…'}</b><small>{job?.model.name || '\u00a0'}</small></div>
    <div className="bn-card-acts"><button type="button" className="btn small primary" disabled={!job || busy} onClick={() => onBaixar(item)}><Icon name="download" className="icon--sm" />Baixar</button><button type="button" className="btn small" disabled={!job} onClick={() => onEditar(item)}>Editar</button><button type="button" className="btn small ghost" disabled={busy || (!job && !item.erro)} aria-label="Refazer este banner" title="Outro modelo para o mesmo título" onClick={() => onRefazer(item)}><Icon name="refresh-cw" className="icon--sm" /></button></div></article>;
}

export function Sorteio({ pref, set, m, fontes, onEditar }) {
  const { toast } = useUi(); const [tipo, setTipo] = useState('misto'); const [tema, setTema] = useState('tudo'); const [quantos, setQuantos] = useState(8); const [listas, setListas] = useState(true); const [itens, setItens] = useState([]); const [fase, setFase] = useState(''); const [erro, setErro] = useState(''); const vez = useRef(0); const usados = useRef(new Set()); const format = formatoDe(pref.formato);
  const temas = useMemo(() => { const t = tipo === 'misto' ? ['movie', 'tv'] : [tipo]; const v = new Map([['tudo', 'De tudo um pouco']]); for (const k of t) for (const [id, l] of [...LISTS[k], ...GENEROS[k]]) if (!v.has(id)) v.set(id, l); return [...v]; }, [tipo]);
  const trocarTipo = (t) => { setTipo(t); if (tema !== 'tudo' && t !== 'misto' && ![...LISTS[t], ...GENEROS[t]].some(([k]) => k === tema)) setTema('tudo'); };
  const mudar = (id, p) => setItens((l) => l.map((x) => (x.id === id ? { ...x, ...p } : x)));

  /** Um título: melhor cena, modelo que combina (sem repetir), cor e textos com um pouco de sorte. */
  const montarUm = async (t) => {
    const d = await rp(`/banners/title/${t.type}/${t.id}`); const bg = await melhorCena(d, format.id, 1.6); const files = arquivosDe(d, bg, 0), img = await abrirImagens(files); const { lista, rx } = sugerir(d, img, format.id); const escolha = sortearModelo(lista, usados.current); usados.current.add(escolha.model.id); if (usados.current.size > SINGLE.length - 5) usados.current.clear();
    return { nome: d.title, d, img, files, titulo: t, itens: null, rx: { ...rx, bg, po: 0, model: escolha.model.id, cor: corDe(d, img, Math.random, true), frase: um(frasesDe(d)), texto: d.overview && Math.random() < 0.55 ? 'sinopse' : 'frase' } };
  };
  const montarLista = async (l) => { const its = await abrirGrupo(l); const pode = modelosDeGrupo(l.length).filter((x) => !usados.current.has(x.id)); const model = um(pode.length ? pode : modelosDeGrupo(l.length)); usados.current.add(model.id); const titulo = chamadaDe(model, l, tema); return { nome: titulo, itens: its, d: null, img: null, rx: { model: model.id, cor: corDe({ genres: [] }, { fundo: its[0].fundo }, Math.random, true), selo: '', cta: pref.cta ?? 'Assista agora', titulo } }; };

  const gerar = async () => {
    const eu = ++vez.current; setErro(''); setFase('sorteando'); usados.current.clear(); const base = Array.from({ length: quantos }, (_, i) => ({ id: `${eu}-${i}` })); setItens(base);
    try {
      const nl = listas ? Math.floor(quantos / 4) : 0; const fonte = await titulos({ tipo, tema, quantos: quantos + nl * 4 }); if (eu !== vez.current) return; const usou = []; const tirar = (n = 1) => { const x = fonte.splice(0, n); usou.push(...x.map(chave)); return x; };
      const onde = new Set(misturar(base.map((_, i) => i).slice(1)).slice(0, nl)); const plano = base.map((b, i) => ({ b, lista: onde.has(i) && fonte.length >= quantos + 5 ? tirar(um([3, 4, 5, 5, 7])) : null })); let k = 0;
      const trabalhador = async () => {
        while (k < plano.length) { const { b, lista } = plano[k]; k += 1; let p = null; for (let vezes = 0; !p && vezes < 3; vezes += 1) { try { if (lista && !vezes) p = await montarLista(lista); else { const [t] = tirar(); if (!t) break; p = await montarUm(t); } } catch (e) { if (e?.status === 429) await new Promise((r) => setTimeout(r, 2500)); } if (eu !== vez.current) return; } if (p) mudar(b.id, p); else mudar(b.id, { erro: true, nome: 'Não deu certo' }); }
      };
      await Promise.all([trabalhador(), trabalhador(), trabalhador()]); write(VISTOS, [...usou, ...(read(VISTOS) || [])].slice(0, 200));
    } catch (e) { if (eu === vez.current) { setErro(e.message); setItens([]); } } finally { if (eu === vez.current) setFase(''); }
  };
  const refazer = async (x) => { try { if (x.itens) { const pode = modelosDeGrupo(x.itens.length).filter((y) => y.id !== x.rx.model); const model = um(pode.length ? pode : modelosDeGrupo(x.itens.length)); const titulo = chamadaDe(model, x.itens, tema); mudar(x.id, { nome: titulo, rx: { ...x.rx, model: model.id, titulo, cor: corDe({ genres: [] }, { fundo: x.itens[0].fundo }, Math.random, true) } }); return; } if (!x.titulo) { const [t] = await titulos({ tipo, tema, quantos: 4 }); mudar(x.id, { ...(await montarUm(t)), erro: false }); return; } mudar(x.id, await montarUm(x.titulo)); } catch (e) { toast(e.message, 'bad'); } };
  const um1 = async (x) => { setFase('baixando'); try { baixar(await arquivo({ job: x.job, files: x.files })); toast('Banner baixado.'); } catch (e) { toast(e.message, 'bad'); } finally { setFase(''); } };
  const prontos = itens.filter((x) => x.rx); const [feito, setFeito] = useState(0);
  const todos = async () => {
    setFase('baixando'); setFeito(0); try { const entradas = [], textos = []; for (const x of prontos) { const f = await arquivo({ job: x.job, files: x.files, nivel: 'lote' }); entradas.push([f.name, f]); textos.push(`${f.name}\n\n${legenda(x.job)}`); setFeito((n) => n + 1); }
      baixar(await zipar([...entradas, ['legendas.txt', `\ufeff${textos.join('\n\n----------------------------------------\n\n')}`.replace(/\n/g, '\r\n')]], `banners-${format.id}.zip`)); toast(`${entradas.length} banners baixados em um arquivo .zip, com as legendas.`); } catch (e) { toast(e.message || 'Não consegui juntar os banners.', 'bad'); } finally { setFase(''); }
  };
  const ocupado = !!fase;

  return <div className="bn-sorteio">
    <p className="muted bn-intro">O painel sorteia os títulos, lê o gênero, a nota e as imagens de cada um e monta um banner diferente para cada. Toque em um banner para ajustar.</p>
    <div className="bn-opts">
      <div className="bn-find"><div className="bn-seg" role="group" aria-label="Tipo">{[['misto', 'Filmes e séries'], ['movie', 'Filmes'], ['tv', 'Séries']].map(([k, l]) => <button key={k} type="button" aria-pressed={tipo === k} onClick={() => trocarTipo(k)}>{l}</button>)}</div><Formatos value={format.id} onChange={(formato) => set({ formato })} /></div>
      <div className="bn-chips" role="group" aria-label="Tema">{temas.map(([k, l]) => <button key={k} type="button" aria-pressed={tema === k} onClick={() => setTema(k)}>{l}</button>)}</div>
      <div className="bn-find bn-go"><label className="bn-qt">Quantos <select value={quantos} onChange={(e) => setQuantos(Number(e.target.value))}>{[4, 8, 12].map((n) => <option key={n} value={n}>{n} banners</option>)}</select></label><Switch label="Misturar listas (Top 5, agenda, pódio)" checked={listas} onChange={setListas} /><Switch label="Com a minha marca" checked={pref.marca} onChange={(marca) => set({ marca })} />
        <button type="button" className="btn primary bn-big" disabled={ocupado || !fontes} onClick={gerar}><Icon name="shuffle" />{fase === 'sorteando' ? 'Montando…' : itens.length ? 'Gerar outros' : 'Gerar banners'}</button></div>
    </div>
    {erro && <Callout tone="danger" icon="circle-alert">{erro}</Callout>}
    {itens.length > 0 && <><div className="bn-picks is-bar"><span aria-live="polite">{fase === 'baixando' && feito ? `Preparando ${feito} de ${prontos.length}…` : fase === 'sorteando' ? `${prontos.length} de ${itens.length} prontos` : `${prontos.length} banners prontos`}</span><button type="button" className="btn small primary" disabled={ocupado || !prontos.length} onClick={todos}><Icon name="download" className="icon--sm" />Baixar todos (.zip)</button></div>
      <div className={`bn-cards is-${format.id}`}>{itens.map((x) => <Cartao key={x.id} item={x} format={format} pref={pref} m={m} busy={ocupado} onBaixar={um1} onEditar={onEditar} onRefazer={refazer} />)}</div></>}
  </div>;
}
