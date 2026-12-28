/** Modo Vídeo do gerador: prévia que toca na hora, escolha de estilo e música, e o MP4 gerado no próprio aparelho. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { rp } from '../../api.js';
import { Icon } from '../../icons.jsx';
import { Card, useUi } from '../../ui.jsx';
import { baixar, legenda, slug } from '../../banner/montar.js';
import { tmdb } from '../../banner/render.js';
import { frasesDe, videoDe } from '../../banner/smart.js';
import { DUR, ESTILOS, LISTA_MAX, montarFilme } from '../../banner/video/filme.js';
import { MUSICAS, abrirMusica, compor } from '../../banner/video/musica.js';
import { NOTA_BOA, analisar, aoBaixar, separar, suportado } from '../../banner/recorte/index.js';
import { VOZES, aoBaixarVoz, mixarVoz, narrar, vozSuportada } from '../../banner/voz/index.js';
import { RESUMO_MAX, paraNarrar } from '../../banner/voz/roteiro.js';

const relogio = (t) => `0:${String(Math.floor(t)).padStart(2, '0')}`;
/** A imagem original é grande: se demorar demais, a de 1280 já serve. */
const grande = async (f) => { const o = tmdb(f, 'original', false); o.catch(() => {}); const r = await Promise.race([o.catch(() => null), new Promise((ok) => setTimeout(ok, 9000, null))]); return r || tmdb(f, 'w1280'); };
/** No máximo 3 imagens baixando ao mesmo tempo, na ordem em que o filme usa. */
function emFila(fns) { let andando = 0; const espera = []; const anda = () => { while (andando < 3 && espera.length) { andando += 1; espera.shift()().finally(() => { andando -= 1; anda(); }); } }; const ps = fns.map((fn) => new Promise((ok, no) => { espera.push(() => fn().then(ok, no)); })); ps.forEach((p) => p.catch(() => {})); anda(); return ps.map((p) => () => p); }
/** Cenas do título, a escolhida primeiro. Em pé, os cartazes sem texto entram no meio: ocupam a tela toda sem corte. */
function arquivosDoVideo(d, rx, emPe) {
  const cenas = d.backdrops.filter((b, i) => i !== rx.bg && !b.lang).map((b) => b.file); const L = [d.backdrops[rx.bg]?.file, ...cenas].filter(Boolean).slice(0, 7); if (!L.length) L.push(d.poster);
  if (emPe) { const limpos = d.posters.filter((p, i) => i !== rx.po && !p.lang && p.h > p.w).slice(0, 2).map((p) => p.file); limpos.forEach((f, i) => L.splice(Math.min(L.length, 2 + i * 2), 0, f)); } return L.slice(0, 8);
}

/** Figura pronta para o 3D, ou null se a imagem não recorta bem. */
const figuraDe = (mapa, f) => { const a = mapa?.get(f); return a && a.info.nota >= NOTA_BOA ? { info: a.info, mascara: a.mascara, separar: (img, o) => separar(img, a, o) } : null; };
/** Ordem das cenas no 3D: a escolhida abre (se recortar bem), a melhor com a cabeça inteira leva o título, e as sem personagem ficam por último. */
function ordem3d(files, mapa) { const n = (f) => (figuraDe(mapa, f) ? mapa.get(f).info.nota : 0); const boas = files.filter(n).sort((a, b) => n(b) - n(a)), resto = files.filter((f) => !n(f)); if (!boas.length) return files; const titulo = boas.find((f) => !mapa.get(f).info.cabeca) || boas[0]; const abre = n(files[0]) && files[0] !== titulo ? files[0] : boas.find((f) => f !== titulo) || titulo; return [abre, titulo, ...boas.filter((f) => f !== abre && f !== titulo), ...resto]; }

/** Devolve o palco (prévia e botões) e os cartões de estilo e música. Só trabalha quando `ativo`. */
export function useVideo({ ativo, job, d, itens, rx, format }) {
  const { toast } = useUi(); const lista = itens; const ideal = useMemo(() => (d ? videoDe(d) : { estilo: 'trailer', musica: 'epico' }), [d]); const [escolha, setEscolha] = useState({ estilo: null, musica: null }); const estilo = escolha.estilo || ideal.estilo; const est = ESTILOS.find((e) => e.id === estilo); const musica = escolha.musica || (escolha.estilo && escolha.estilo !== ideal.estilo ? est.musica : ideal.musica);
  const [propria, setPropria] = useState(null); const [filme, setFilme] = useState(null); const [minis, setMinis] = useState({}); const [t, setT] = useState(0); const [tocando, setTocando] = useState(false); const [som, setSom] = useState(false); const [obra, setObra] = useState(null); const [pronto, setPronto] = useState(null); const [erro, setErro] = useState('');
  const tela = useRef(null); const toque = useRef(null); const sons = useRef(new Map()); const abortar = useRef(null); const campo = useRef(null); const deitado = format.w > format.h; const files = useMemo(() => (d && rx ? arquivosDoVideo(d, rx, format.h > format.w * 1.2) : null), [d, rx?.bg, rx?.po, format]); // eslint-disable-line react-hooks/exhaustive-deps

  const [tres, setTres] = useState({ fase: '', mapa: null }); const usa3d = ativo && !!est.figura; const alvos = useMemo(() => (lista ? lista.slice(0, LISTA_MAX).map((x) => x.backdrop).filter(Boolean) : files) || [], [lista, files]); const chave = alvos.join();
  // Cinema 3D: recorta os personagens uma vez por imagem (fica guardado no aparelho)
  useEffect(() => {
    if (!usa3d || !alvos.length) return undefined; if (!suportado()) { setTres({ fase: 'falhou', mapa: null, motivo: 'Este navegador é antigo para o 3D. Atualize o Chrome (ou o iPhone).' }); return undefined; } let on = true; const mapa = new Map(); setTres({ fase: 'recortando', feitos: 0, total: alvos.length, mapa: null }); const solta = aoBaixar((p) => on && setTres((o) => (o.fase === 'recortando' ? { ...o, baixando: p } : o)));
    (async () => { let erro = null; for (const f of alvos) { try { const a = await analisar(f, await tmdb(f, 'w780')); if (!on) return; mapa.set(f, a); } catch (e) { erro = e; if (!mapa.size) break; } if (!on) return; setTres((o) => ({ ...o, feitos: o.feitos + 1 })); if (!lista && [...mapa.values()].filter((x) => x.info.nota >= NOTA_BOA).length >= 5) break; /* cinco figuras boas enchem o vídeo */ } if (!on) return; const boas = [...mapa.values()].filter((a) => a.info.nota >= NOTA_BOA).length; setTres(mapa.size ? { fase: 'pronto', mapa, boas } : { fase: 'falhou', mapa: null, motivo: erro?.message || 'Não consegui preparar o 3D.' }); })();
    return () => { on = false; solta(); };
  }, [usa3d, chave]); // eslint-disable-line react-hooks/exhaustive-deps
  const preparando = usa3d && tres.fase !== 'pronto' && tres.fase !== 'falhou';

  // Narração: a voz fala primeiro; as cenas se ajustam ao tempo dela
  const [voz, setVoz] = useState(''); const [escrito, setEscrito] = useState(null); const [narra, setNarra] = useState({ fase: '', plano: null }); const dj = d ? job?.d : null; const auto = useMemo(() => (dj ? paraNarrar(dj, job.o.frase) : ''), [dj?.overview, dj?.id, job?.o.frase]); const fala = ativo && voz && narra.fase === 'pronta' ? narra.plano : null; useEffect(() => setEscrito(null), [d]);
  const pauta = useMemo(() => (voz && job ? { voz, d: dj ? { title: dj.title, ingles: d.ingles && dj.title === d.title, overview: dj.overview, rating: dj.rating, seasons: dj.seasons, genres: dj.genres, tagline: dj.tagline } : null, itens: lista ? lista.slice(0, LISTA_MAX).map((x) => ({ title: x.title, ingles: x.ingles })) : null, o: { titulo: job.o.titulo, frase: job.o.texto === '' ? '' : job.o.frase, dados: job.o.dados, cta: job.o.cta, nome: job.o.nome }, texto: lista || escrito == null || !escrito.trim() ? undefined : escrito, rapido: est.rapido } : null), [voz, job, d, lista, escrito, est]); const pautaTxt = pauta && JSON.stringify(pauta);
  useEffect(() => {
    if (!ativo || !pautaTxt) { setNarra({ fase: '', plano: null }); return undefined; } if (!vozSuportada()) { setNarra({ fase: 'falhou', plano: null, motivo: 'Este navegador é antigo para a narração. Atualize o Chrome (ou o iPhone).' }); return undefined; } const c = new AbortController(); setNarra((o) => ({ fase: 'falando', plano: o.plano })); const solta = aoBaixarVoz((p) => !c.signal.aborted && setNarra((o) => (o.fase === 'falando' ? { ...o, baixando: p } : o)));
    const h = setTimeout(() => narrar({ ...JSON.parse(pautaTxt), sinal: c.signal, avisar: (feitas, total) => !c.signal.aborted && setNarra((o) => ({ ...o, feitas, total })) }).then((plano) => { if (!c.signal.aborted) setNarra({ fase: 'pronta', plano }); }, (e) => { if (!c.signal.aborted) setNarra({ fase: 'falhou', plano: null, motivo: e?.status === 404 ? 'A narração ainda não está ligada no servidor.' : e?.message || 'Não consegui criar a narração.' }); }), 600); return () => { clearTimeout(h); solta(); c.abort(); };
  }, [ativo, pautaTxt]); // eslint-disable-line react-hooks/exhaustive-deps
  const falando = !!voz && narra.fase === 'falando';
  const arquivos = useMemo(() => (files && usa3d && tres.mapa ? ordem3d(files, tres.mapa) : files), [files, usa3d, tres.mapa]);

  const montar = (largura, est1, sinal, final, mini) => {
    const narrado = mini ? null : fala;
    const mapa = est1 === 'tresd' ? tres.mapa : null; const comFigura = (fn, f) => async () => ({ img: await fn(), figura: figuraDe(mapa, f) }); const L = mapa ? arquivos : files;
    const frases = d ? [rx.frase, ...frasesDe(d)].filter(Boolean) : []; if (lista) return montarFilme({ job: { ...job, itens: (final || lista).map((x) => ({ ...x, figura: x.fundo ? figuraDe(mapa, x.backdrop) : null })) }, estilo: est1, largura, fala: narrado, sinal });
    return montarFilme({ job, fotos: L.map((f, i) => comFigura(final ? final[i] : () => tmdb(f, 'w1280'), f)), cartaz: async () => job.img.cartaz, estilo: est1, largura, frases, fala: narrado, sinal });
  };
  // prévia: remonta um instante depois da última mudança
  useEffect(() => {
    if (!ativo || !job) return undefined; const c = new AbortController(); setPronto(null); const h = setTimeout(() => montar(deitado ? 800 : 460, estilo, c.signal).then((f) => { if (!c.signal.aborted) { setFilme(f); setErro(''); } }, (e) => { if (!c.signal.aborted) setErro(e.message || 'Não consegui montar o vídeo.'); }), filme ? 350 : 0); return () => { clearTimeout(h); c.abort(); };
  }, [ativo, job, estilo, files, usa3d ? tres.mapa : null, fala]); // eslint-disable-line react-hooks/exhaustive-deps
  // miniaturas dos estilos, uma por vez e sem pressa
  useEffect(() => {
    if (!ativo || !job || tocando || obra) return undefined; const c = new AbortController(); const h = setTimeout(async () => { for (const e of ESTILOS) { try { const f = await montar(deitado ? 220 : 130, e.id, c.signal, null, true); if (c.signal.aborted) return; const cv = document.createElement('canvas'); cv.width = f.largura; cv.height = f.altura; f.quadro(cv.getContext('2d'), lista ? f.cortes[1] + 1.8 : f.capa); const u = cv.toDataURL('image/jpeg', 0.8); setMinis((o) => ({ ...o, [e.id]: u })); } catch { if (c.signal.aborted) return; } } }, 900); return () => { clearTimeout(h); c.abort(); };
  }, [ativo, job, files]); // eslint-disable-line react-hooks/exhaustive-deps
  const desenhar = (x) => { const cv = tela.current; if (cv && filme) { if (cv.width !== filme.largura || cv.height !== filme.altura) { cv.width = filme.largura; cv.height = filme.altura; } filme.quadro(cv.getContext('2d', { alpha: false }), x); } };
  useEffect(() => { if (filme && !tocando) desenhar(t || filme.capa); }, [filme, pronto]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Trilha pronta para este vídeo (guardada: trocar de cor não compõe de novo). */
  const trilha = async (f) => { const base = await musicaDe(f); if (!fala) return base; const k = [fala.chave, musica, musica === 'propria' ? propria?.nome : '', f.rapido, ...f.cortes].join(); if (!sons.current.has(k)) { const p = mixarVoz(fala, base, DUR); sons.current.set(k, p); p.catch(() => sons.current.delete(k)); } return sons.current.get(k); };
  const musicaDe = async (f) => { if (musica === 'nenhuma') return null; if (musica === 'propria') return propria?.audio || null; const k = [musica, f.rapido, ...f.cortes].join(); if (!sons.current.has(k)) { const p = compor({ tipo: musica, rapido: f.rapido, cortes: f.cortes, titulo: f.titulo, final: f.final, dur: f.dur }); sons.current.set(k, p); p.catch(() => sons.current.delete(k)); if (sons.current.size > 6) sons.current.delete(sons.current.keys().next().value); } return sons.current.get(k); };
  const parar = () => { const x = toque.current; toque.current = null; if (x) { cancelAnimationFrame(x.raf); try { x.fonte?.stop(); } catch { /* já parou */ } x.ctx?.close().catch(() => {}); } setTocando(false); setSom(false); };
  const tocar = async (de) => {
    parar(); const eu = { raf: 0 }; toque.current = eu; const Ctx = window.AudioContext || window.webkitAudioContext; if (Ctx && (musica !== 'nenhuma' || fala)) { eu.ctx = new Ctx(); eu.ctx.resume().catch(() => {}); } setSom(true); let audio = null; try { audio = await trilha(filme); } catch { /* sem som, mas toca */ } if (toque.current !== eu) { eu.ctx?.close().catch(() => {}); return; } setSom(false); setTocando(true);
    let zero = performance.now() / 1000; let agora = () => performance.now() / 1000 - zero; if (audio && eu.ctx) { eu.fonte = eu.ctx.createBufferSource(); eu.fonte.buffer = audio; eu.fonte.connect(eu.ctx.destination); zero = eu.ctx.currentTime + 0.05; eu.fonte.start(zero, de); agora = () => Math.max(0, eu.ctx.currentTime - zero); }
    let mostrado = -1; const passo = () => { if (toque.current !== eu) return; const x = de + agora(); if (x >= DUR) { parar(); setT(0); desenhar(filme.capa); return; } desenhar(x); if (Math.abs(x - mostrado) > 0.2) { mostrado = x; setT(x); } eu.raf = requestAnimationFrame(passo); }; passo();
  };
  useEffect(() => { if (tocando) tocar(t); }, [filme, musica, propria]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!ativo) { parar(); abortar.current?.abort(); } }, [ativo]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const h = () => document.hidden && parar(); document.addEventListener('visibilitychange', h); return () => { document.removeEventListener('visibilitychange', h); parar(); abortar.current?.abort(); }; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { if (pronto) URL.revokeObjectURL(pronto.url); }, [pronto]);

  const gerar = async () => {
    parar(); const c = new AbortController(); abortar.current = c; setObra({ p: 0, fase: 'Baixando as imagens' }); let luz = null; const nome = lista ? job.o.titulo : job.d.title;
    try {
      await rp('/banners/video', { method: 'POST', body: { titulo: nome.slice(0, 160) || 'Vídeo', estilo, formato: format.id } }); luz = await navigator.wakeLock?.request('screen').catch(() => null); const fotos = lista ? await Promise.all(emFila(lista.slice(0, LISTA_MAX).map((x) => async () => ({ ...x, fundo: x.backdrop ? await grande(x.backdrop).catch(() => x.fundo) : x.fundo }))).map((f) => f())) : emFila((usa3d ? arquivos : files).map((f) => () => grande(f)));
      const [{ gerar: fazer }, audio] = await Promise.all([import('../../banner/video/gerar.js'), trilha(filme)]); const t0 = performance.now(); let ini = 0;
      const r = await fazer({ criar: (l) => montar(l, estilo, c.signal, fotos), largura: format.w, audio, sinal: c.signal, avisar: (p) => { if (!ini || p === 0) ini = performance.now(); const seg = (performance.now() - ini) / 1000; setObra({ p, fase: 'Gerando o vídeo', falta: p > 0.06 ? Math.max(1, Math.round((seg / p) * (1 - p))) : null }); } });
      const f = new File([r.blob], `${slug(nome)}-video-${estilo}-${format.id}.${r.blob.type.includes('mp4') ? 'mp4' : 'webm'}`, { type: r.blob.type }); const capa = document.createElement('canvas'); capa.width = filme.largura; capa.height = filme.altura; filme.quadro(capa.getContext('2d'), filme.capa); setPronto({ f, url: URL.createObjectURL(f), capa: capa.toDataURL('image/jpeg', 0.85), mb: (f.size / 1048576).toFixed(1).replace('.', ','), alt: Math.min(r.largura, r.altura), seg: Math.round((performance.now() - t0) / 1000) }); if (!f.name.endsWith('.mp4')) toast('Este navegador só gera em .webm. Para MP4, use o Chrome atualizado.');
    } catch (e) { if (e?.name !== 'AbortError') toast(e.message || 'Não consegui gerar o vídeo neste aparelho.', 'bad'); } finally { luz?.release?.().catch(() => {}); setObra(null); abortar.current = null; }
  };
  const enviarMusica = async (f) => { if (!f) return; if (f.size > 25 * 1048576) { toast('A música é grande demais. Use um arquivo de até 25 MB.', 'bad'); return; } try { setPropria({ nome: f.name, audio: await abrirMusica(f, DUR) }); setEscolha((o) => ({ ...o, musica: 'propria' })); setPronto(null); } catch (e) { toast(e.message, 'bad'); } };
  const usar = (p) => { setEscolha((o) => ({ ...o, ...p })); setPronto(null); }; const podeEnviar = pronto && typeof navigator.canShare === 'function' && navigator.canShare({ files: [pronto.f] });

  const palco = <>
    <div className={`bn-preview is-${format.id}`} aria-busy={!filme}>{erro ? <p className="bn-noimg">{erro}</p> : pronto ? <video className="bn-video" src={pronto.url} poster={pronto.capa} controls playsInline style={{ aspectRatio: `${format.w} / ${format.h}` }} /> : filme ? <button type="button" className="bn-tela" onClick={() => (tocando ? parar() : tocar(t))} aria-label={tocando ? 'Pausar' : 'Tocar a prévia'} disabled={!!obra}><canvas ref={tela} style={{ aspectRatio: `${format.w} / ${format.h}` }} />{!tocando && !obra && <span className="bn-play"><Icon name={som ? 'music' : 'play'} />{som && 'Preparando o som…'}</span>}</button> : <span className="skeleton" style={{ aspectRatio: `${format.w} / ${format.h}` }} />}</div>
    {usa3d && !pronto && !obra && (preparando ? <div className="bn-obra" role="status"><div><b>{tres.baixando > 0 && tres.baixando < 1 ? `Baixando o recorte… ${Math.round(tres.baixando * 100)}%` : 'Separando os personagens…'}</b><span>{tres.total ? `${Math.min(tres.feitos + 1, tres.total)} de ${tres.total}` : ''}</span></div><progress value={tres.baixando > 0 && tres.baixando < 1 ? tres.baixando : (tres.feitos || 0) / (tres.total || 1)} max="1" /><small className="muted">Na primeira vez baixa uns 19 MB. Depois fica guardado neste aparelho.</small></div> : tres.fase === 'falhou' ? <p className="bn-dica"><Icon name="circle-alert" /><span>{tres.motivo} O vídeo sai com movimento normal.</span></p> : !tres.boas ? <p className="bn-dica"><Icon name="circle-alert" /><span>Não achei personagem que recorte bem nestas imagens. O vídeo sai com movimento normal.</span></p> : null)}
    {falando && !pronto && !obra && <div className="bn-obra" role="status"><div><b>{narra.baixando > 0 && narra.baixando < 1 ? `Baixando a voz… ${Math.round(narra.baixando * 100)}%` : 'Gravando a narração…'}</b><span>{narra.total ? `${Math.min(narra.feitas + 1, narra.total)} de ${narra.total}` : ''}</span></div><progress value={narra.baixando > 0 && narra.baixando < 1 ? narra.baixando : (narra.feitas || 0) / (narra.total || 1)} max="1" /></div>}
    {!!voz && narra.fase === 'falhou' && !pronto && <p className="bn-dica"><Icon name="circle-alert" /><span>{narra.motivo} O vídeo sai sem narração.</span></p>}
    {!pronto && <label className="bn-tempo"><span>{relogio(t)}</span><input type="range" min="0" max={DUR} step="0.1" value={t} disabled={!filme || !!obra} aria-label="Posição do vídeo" onChange={(e) => { const x = Number(e.target.value); if (tocando) parar(); setT(x); desenhar(x); }} /><span>{relogio(DUR)}</span></label>}
    <small className="muted bn-size">{pronto ? `Pronto em ${pronto.seg} s · ${pronto.alt}p · ${pronto.mb} MB` : `${format.hint} · 30 segundos`}</small>
    {obra ? <div className="bn-obra" role="status"><div><b>{obra.fase}… {Math.round(obra.p * 100)}%</b>{obra.falta != null && <span>faltam uns {obra.falta} s</span>}</div><progress value={obra.p} max="1" /><small className="muted">Deixe esta tela aberta até terminar.</small><button type="button" className="btn small" onClick={() => abortar.current?.abort()}>Cancelar</button></div>
      : <div className="bn-actions">{pronto ? <><button type="button" className="btn primary" onClick={() => baixar(pronto.f)}><Icon name="download" />Baixar vídeo</button>{podeEnviar && <button type="button" className="btn" onClick={() => navigator.share({ files: [pronto.f], text: legenda(job) }).catch(() => {})}><Icon name="send" />Compartilhar</button>}<button type="button" className="btn" onClick={() => setPronto(null)}>Mudar algo</button></> : <button type="button" className="btn primary" disabled={!filme || preparando || falando} onClick={gerar}><Icon name="video" />Gerar vídeo</button>}</div>}
  </>;
  const cartoes = <>
    <Card icon="film" title="Estilo do vídeo"><div className="card-body"><div className={`bn-models is-${format.id}`}>{ESTILOS.map((e) => <button key={e.id} type="button" aria-pressed={e.id === estilo} disabled={!!obra} onClick={() => usar({ estilo: e.id })}><span className="bn-mini">{minis[e.id] ? <img src={minis[e.id]} alt="" /> : <span className="skeleton" style={{ aspectRatio: `${format.w} / ${format.h}` }} />}{d && e.id === ideal.estilo && <i className="bn-top">Combina</i>}</span>{e.nome}<small>{e.desc}</small></button>)}</div>{lista?.length > LISTA_MAX && <p className="muted bn-aviso">O vídeo usa os {LISTA_MAX} primeiros títulos.</p>}</div></Card>
    <Card icon="megaphone" title="Narração"><div className="card-body bn-form"><div className="bn-chips is-solto" role="group" aria-label="Narração"><button type="button" aria-pressed={!voz} disabled={!!obra} onClick={() => { setVoz(''); setPronto(null); }}>Sem narração</button>{VOZES.map((v) => <button key={v.id} type="button" aria-pressed={voz === v.id} disabled={!!obra} title={v.desc} onClick={() => { setVoz(v.id); setPronto(null); }}>{v.nome}</button>)}</div>
      {voz && !lista && <label className="field"><span>O que a voz conta</span><textarea rows="5" maxLength="400" value={escrito ?? auto} placeholder="Escreva um resumo curto, sem contar o final." disabled={!!obra} onChange={(e) => { setEscrito(e.target.value); setPronto(null); }} /></label>}
      {voz && !lista && <div className="bn-linha"><small className="muted">{fala?.cortou ? 'O texto não coube em 30 segundos: o final ficou de fora. Encurte um pouco.' : `${(escrito ?? auto).length} letras · o ideal é até ${RESUMO_MAX}`}</small>{escrito != null && auto && escrito !== auto && <button type="button" className="btn small" onClick={() => { setEscrito(null); setPronto(null); }}>Voltar ao resumo automático</button>}</div>}
      <small className="muted">{!voz ? 'Uma voz conta o resumo por cima da música, sem entregar o final. Toque em uma para ouvir.' : lista ? 'A voz fala o nome da lista, cada título e a sua chamada.' : 'O resumo usa só o começo da sinopse. Confira antes de gerar: se algo entregar a história, apague. Nome que sair errado, escreva do jeito que se fala (Uólter).'}{voz ? ' Na primeira vez baixa uns 20 MB.' : ''}</small></div></Card>
    <Card icon="music" title="Música"><div className="card-body bn-form"><div className="bn-chips is-solto" role="group" aria-label="Música">{MUSICAS.map(([k, l]) => <button key={k} type="button" aria-pressed={musica === k} disabled={!!obra} onClick={() => usar({ musica: k })}>{l}</button>)}{propria && <button type="button" aria-pressed={musica === 'propria'} disabled={!!obra} onClick={() => usar({ musica: 'propria' })}>{propria.nome.slice(0, 24)}</button>}<button type="button" aria-pressed={musica === 'nenhuma'} disabled={!!obra} onClick={() => usar({ musica: 'nenhuma' })}>Sem música</button><button type="button" disabled={!!obra} onClick={() => campo.current?.click()}><Icon name="upload" className="icon--sm" />Enviar a minha</button></div><input ref={campo} type="file" hidden accept="audio/*" aria-label="Enviar música" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; enviarMusica(f); }} />
      <small className="muted">As trilhas são criadas pelo painel e podem ser usadas à vontade. Se enviar a sua, use só música que você pode usar: as redes derrubam vídeo com música protegida.</small></div></Card>
  </>;
  return { palco, cartoes, ocupado: !!obra };
}
