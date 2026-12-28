/**
 * Gerador de banner: escolhe um filme ou série do TMDB (ou vários), já recebe uma sugestão pronta, ajusta e baixa.
 * O desenho é feito aqui, no navegador (src/banner). O servidor só entrega os dados do título e, se preciso, as imagens.
 */
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { rp } from '../api.js';
import { useFeature } from '../features.jsx';
import { Icon } from '../icons.jsx';
import { Callout, Card, Empty, Field, LoadError, Page, copyText, useUi } from '../ui.jsx';
import { FORMATS, GROUP_MAX, MULTI, SINGLE } from '../banner/models.js';
import { abrirGrupo, abrirImagens, arquivo, arquivosDe, baixar, formatoDe, legenda, sugerir, trabalho } from '../banner/montar.js';
import { nota } from '../banner/blocks.js';
import { TONS } from '../banner/render.js';
import { avaliar, chamadaDe, corDe, frasesDe, melhorCena, sortearModelo } from '../banner/smart.js';
import { Canvas, Formatos, GENEROS, LISTS, Poster, Switch, useFontes, useMarca, usePref } from './banner/partes.jsx';
import { Sorteio } from './banner/Sorteio.jsx';
import { useVideo } from './banner/Video.jsx';

const SELOS = ['Lançamento', 'Estreia', 'Em breve', 'Em alta', 'Imperdível', 'Clássico', 'Nova temporada', 'Dica de hoje'];
const CTAS = ['Assista agora', 'Já disponível', 'Chame no WhatsApp', 'Peça o seu teste', 'Ative o lembrete'];

/* ------------------------------------------------------------------ escolher */
function Chooser({ many, picks, onPick, onReady }) {
  const [type, setType] = useState('movie'); const [list, setList] = useState('alta'); const [q, setQ] = useState(''); const [term, setTerm] = useState('');
  const [state, setState] = useState({ rows: [], page: 0, pages: 1, loading: true, error: '' }); const turn = useRef(0);
  useEffect(() => { const t = setTimeout(() => setTerm(q.trim().length > 1 ? q.trim() : ''), 450); return () => clearTimeout(t); }, [q]);
  const load = async (page) => {
    const mine = ++turn.current; setState((s) => ({ ...s, loading: true, error: '', rows: page === 1 ? [] : s.rows }));
    try { const r = await rp(term ? '/banners/search' : '/banners/catalog', { query: term ? { type, q: term, page } : { type, list, page } }); if (mine === turn.current) setState((s) => { const old = page === 1 ? [] : s.rows; const ids = new Set(old.map((x) => x.id)); return { rows: [...old, ...r.data.filter((x) => !ids.has(x.id))], page: r.page, pages: r.pages, loading: false, error: '' }; }); }
    catch (e) { if (mine === turn.current) setState((s) => ({ ...s, loading: false, error: e.message })); }
  };
  useEffect(() => { load(1); }, [type, list, term]); // eslint-disable-line react-hooks/exhaustive-deps
  const kind = (t) => { setType(t); if (![...LISTS[t], ...GENEROS[t]].some(([k]) => k === list)) setList('alta'); };
  const place = (t) => picks.findIndex((p) => p.id === t.id && p.type === t.type);
  return <>
    <div className="bn-find">
      <label className="control search"><Icon name="search" /><input type="search" value={q} maxLength={100} onChange={(e) => setQ(e.target.value)} placeholder={type === 'movie' ? 'Buscar filme pelo nome' : 'Buscar série pelo nome'} aria-label="Buscar título" /></label>
      <div className="bn-seg" role="group" aria-label="Tipo">{[['movie', 'Filmes'], ['tv', 'Séries']].map(([k, l]) => <button key={k} type="button" aria-pressed={type === k} onClick={() => kind(k)}>{l}</button>)}</div>
    </div>
    {!term && <div className="bn-chips" role="group" aria-label="Listas">{LISTS[type].map(([k, l]) => <button key={k} type="button" aria-pressed={list === k} onClick={() => setList(k)}>{l}</button>)}<i aria-hidden="true" />{GENEROS[type].map(([k, l]) => <button key={k} type="button" aria-pressed={list === k} onClick={() => setList(k)}>{l}</button>)}</div>}
    {many && <div className="bn-picks"><span>{picks.length ? `${picks.length} escolhido${picks.length === 1 ? '' : 's'}, na ordem do banner` : `Toque nos títulos, na ordem do banner. De 2 a ${GROUP_MAX}.`}</span>
      <div className="btn-row">{state.rows.length > 4 && !picks.length && <button type="button" className="btn small" onClick={() => onPick(state.rows.slice(0, 5), true)}>Usar os 5 primeiros</button>}{picks.length > 0 && <button type="button" className="btn small ghost" onClick={() => onPick([], true)}>Limpar</button>}<button type="button" className="btn small primary" disabled={picks.length < 2} onClick={onReady}>Montar banner<Icon name="arrow-right" className="icon--sm" /></button></div></div>}
    {state.error && <LoadError load={{ error: state.error, reload: () => load(1) }} />}
    <div className="bn-grid" aria-busy={state.loading}>
      {state.rows.map((t) => { const i = many ? place(t) : -1; return <button key={`${t.type}${t.id}`} type="button" className={`bn-title${i >= 0 ? ' is-on' : ''}`} aria-pressed={many ? i >= 0 : undefined} onClick={() => onPick(t)}><span className="bn-cover"><Poster file={t.poster} alt={t.title} />{i >= 0 && <b className="bn-n">{i + 1}</b>}{t.rating && <em>★ {nota(t.rating)}</em>}</span><span className="bn-name">{t.title}</span><small>{t.year || 'Sem data'}</small></button>; })}
      {state.loading && Array.from({ length: state.rows.length ? 4 : 12 }, (_, i) => <span key={`s${i}`} className="bn-title"><span className="bn-cover skeleton" /></span>)}
    </div>
    {!state.loading && !state.error && !state.rows.length && <Empty icon="search-x" title="Nada encontrado" text="Tente outro nome, ou troque entre Filmes e Séries." />}
    {!state.loading && state.page < state.pages && state.rows.length > 0 && <div className="bn-more"><button type="button" className="btn" onClick={() => load(state.page + 1)}>Mostrar mais</button></div>}
  </>;
}

/* ------------------------------------------------------------------ montar */
const strip = (list, on, pick, size, cls, label) => <div className={`bn-strip ${cls}`} role="group" aria-label={label}>{list.map((x, i) => <button key={x.file} type="button" aria-pressed={on === i} aria-label={`${label} ${i + 1}`} onClick={() => pick(i)}><Poster file={x.file} alt="" size={size} /></button>)}</div>;
const grupoIdeal = (n) => (n === 2 ? 'duelo' : n === 3 ? 'podio' : n === 4 ? 'fatias' : n === 5 ? 'ranking' : n <= 7 ? 'agenda' : 'prateleira');

/** rx = a receita do banner: modelo, cor, cena (bg), cartaz (po), selo, botão, frase, texto de apoio e resumo editado. */
function Editor({ title, group, preset, pref, set, m, fontes, back }) {
  const { toast } = useUi(); const models = group ? MULTI : SINGLE; const temVideo = useFeature('gerador-video'); const [modo, setModo] = useState('imagem'); const filmando = temVideo && modo === 'video'; const format = formatoDe(filmando ? pref.formatoVideo : pref.formato); const arquivoLogo = useRef(null); const jaSaiu = useRef(new Set());
  const [d, setD] = useState(null); const [imgs, setImgs] = useState(null); const [items, setItems] = useState(null); const [rx, setRx] = useState(null); const [dica, setDica] = useState(null); const [error, setError] = useState(''); const [busy, setBusy] = useState('');
  const patch = (p) => setRx((o) => ({ ...o, ...p }));
  useEffect(() => { window.scrollTo(0, 0); }, []);

  // abre o título (ou o grupo) já com a sugestão montada; `preset` vem do gerador aleatório
  useEffect(() => {
    let on = true; const falha = (e) => on && setError(e.message || 'Não consegui abrir as imagens. Confira a internet e tente de novo.');
    if (group) abrirGrupo(group).then((r) => { if (!on) return; setItems(r); const id = grupoIdeal(group.length); setRx({ model: id, cor: pref.cor || 'auto', selo: '', cta: pref.cta ?? 'Assista agora', titulo: null, ...preset }); }, falha);
    else (async () => {
      const r = await rp(`/banners/title/${title.type}/${title.id}`); const bg = preset?.bg ?? await melhorCena(r, format.id); const img = await abrirImagens(arquivosDe(r, bg, preset?.po || 0)); if (!on) return; const s = sugerir(r, img, format.id);
      setD(r); setImgs({ ...img, bg, po: preset?.po || 0 }); setDica(s.lista); setRx({ ...s.rx, bg, po: 0, ...(pref.cor ? { cor: pref.cor } : {}), ...(pref.cta != null ? { cta: pref.cta } : {}), ...(pref.texto != null && (pref.texto !== 'sinopse' || r.overview) ? { texto: pref.texto } : {}), ...preset });
    })().catch(falha);
    return () => { on = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // trocou a cena ou o cartaz
  const files = useMemo(() => (d && rx ? arquivosDe(d, rx.bg, rx.po) : null), [d, rx?.bg, rx?.po]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!files || (imgs?.bg === rx.bg && imgs?.po === rx.po)) return undefined; let on = true; abrirImagens(files).then((r) => on && setImgs({ ...r, bg: rx.bg, po: rx.po }), (e) => on && toast(e.message, 'bad')); return () => { on = false; }; }, [files]); // eslint-disable-line react-hooks/exhaustive-deps

  const n = group?.length || 0; const falta = (x) => (!group ? (d && x.precisa ? x.precisa(d, rx || {}) : '') : n < x.min ? `Precisa de ${x.min} títulos.` : ''); const tituloDe = (x) => rx?.titulo ?? (items ? chamadaDe(x, group) : '');
  const chosen = models.find((x) => x.id === rx?.model) || models[0]; const pronto = fontes && rx && (group ? items : d && imgs);
  const jobOf = (x) => (pronto ? trabalho({ model: x, format, d, img: imgs, itens: items, rx: group ? { ...rx, titulo: tituloDe(x) } : rx, pref, m, corRevenda: m.cor }) : null);
  const key = [fontes, imgs, items, d, m, pref, rx, format]; const job = useMemo(() => jobOf(chosen), key); // eslint-disable-line react-hooks/exhaustive-deps
  const ordem = useMemo(() => (dica ? dica.map((x) => x.model) : models), [dica, models]); const melhores = useMemo(() => new Set((dica || []).filter((x) => x.nota > 0).slice(0, 3).map((x) => x.model.id)), [dica]);
  const jobs = useMemo(() => (filmando ? new Map() : new Map(ordem.map((x) => [x.id, falta(x) ? null : jobOf(x)]))), [ordem, filmando, ...key]); const small = useDeferredValue(jobs); // eslint-disable-line react-hooks/exhaustive-deps
  const why = rx && pronto ? falta(chosen) : ''; useEffect(() => { if (why) patch({ model: ordem.find((x) => !falta(x))?.id || models[0].id }); }, [why]); // eslint-disable-line react-hooks/exhaustive-deps

  const video = useVideo({ ativo: filmando, job, d, itens: items, rx, format });
  const act = async (name, fn) => { setBusy(name); try { await fn(); } catch (e) { if (e?.name !== 'AbortError') toast(e.message || 'Não consegui gerar o banner.', 'bad'); } finally { setBusy(''); } };
  const download = () => act('um', async () => { baixar(await arquivo({ job, files })); toast('Banner baixado.'); });
  const all = () => act('todos', async () => { for (const f of FORMATS) { baixar(await arquivo({ job, files, format: f })); await new Promise((r) => setTimeout(r, 500)); } toast('4 imagens baixadas. Se o navegador perguntar, permita vários arquivos.'); });
  const canShare = typeof navigator.canShare === 'function' && navigator.canShare({ files: [new File([''], 'a.jpg', { type: 'image/jpeg' })] });
  const copy = async () => { try { await copyText(legenda(job)); toast('Legenda copiada. É só colar na publicação.'); } catch { toast('Não consegui copiar.', 'bad'); } };
  /** Outra versão com sorte, mas que ainda combina com o título: não repete modelo até rodar todos. */
  const surprise = () => act('sorte', async () => {
    jaSaiu.current.add(rx.model); if (group) { const pode = models.filter((x) => !falta(x)); const novos = pode.filter((x) => !jaSaiu.current.has(x.id)); if (!novos.length) jaSaiu.current.clear(); const x = (novos.length ? novos : pode)[Math.floor(Math.random() * (novos.length || pode.length))]; patch({ model: x.id, cor: corDe({ genres: [] }, { fundo: items[0].fundo }, Math.random, true) }); return; }
    const frases = frasesDe(d); const x = sortearModelo(avaliar(d, { img: imgs, formato: format.id, o: { frase: 'x' } }), jaSaiu.current); if (jaSaiu.current.size > 15) jaSaiu.current.clear(); const bg = await melhorCena(d, format.id, 4); patch({ model: x.model.id, bg, cor: corDe(d, imgs, Math.random, true), frase: frases[Math.floor(Math.random() * frases.length)], texto: x.model.id === 'jornal' || (d.overview && Math.random() < 0.5) ? 'sinopse' : 'frase' });
  });
  const top = dica?.[0]; const motivo = top?.por.join(' e ');

  return <div className="bn-edit">
    <div className={`bn-stage${filmando ? ' is-video' : ''}`}>
      {temVideo && <div className="bn-seg bn-modo" role="group" aria-label="O que gerar">{[['imagem', 'Imagem', 'image'], ['video', 'Vídeo', 'video']].map(([k, l, ic]) => <button key={k} type="button" aria-pressed={modo === k} disabled={video.ocupado} onClick={() => setModo(k)}><Icon name={ic} className="icon--sm" />{l}</button>)}</div>}
      <Formatos value={format.id} onChange={(f) => !video.ocupado && set(filmando ? { formatoVideo: f } : { formato: f })} />
      {filmando ? (error ? <Callout tone="danger" icon="circle-alert">{error} <button type="button" className="btn small" onClick={back}>Voltar</button></Callout> : video.palco) : <>
      <div className={`bn-preview is-${format.id}`} aria-busy={!job}>{error ? <Callout tone="danger" icon="circle-alert">{error} <button type="button" className="btn small" onClick={back}>Voltar</button></Callout> : job ? <Canvas job={job} largura={Math.min(format.w, 1280)} label={`Prévia do banner, modelo ${chosen.name}`} /> : <span className="skeleton" style={{ aspectRatio: `${format.w} / ${format.h}` }} />}</div>
      <small className="muted bn-size">{format.hint} · {format.w} × {format.h}</small>
      <div className="bn-actions"><button type="button" className="btn primary" disabled={!job || !!busy} onClick={download}><Icon name="download" />{busy === 'um' ? 'Gerando…' : 'Baixar banner'}</button>
        {canShare && <button type="button" className="btn" disabled={!job || !!busy} onClick={() => act('share', async () => { const f = await arquivo({ job, files }); await navigator.share({ files: [f], text: legenda(job) }); })}><Icon name="send" />{busy === 'share' ? 'Gerando…' : 'Compartilhar'}</button>}
        <button type="button" className="btn" disabled={!job || !!busy} onClick={all}><Icon name="layers" />{busy === 'todos' ? 'Gerando…' : 'Os 4 formatos'}</button><button type="button" className="btn" disabled={!job} onClick={copy}><Icon name="copy" />Copiar legenda</button></div></>}
      {filmando && <button type="button" className="btn small ghost" disabled={!job} onClick={copy}><Icon name="copy" className="icon--sm" />Copiar legenda</button>}
    </div>
    <div className="bn-side">
      {filmando ? video.cartoes : <Card icon="palette" title="Modelo" extra={<button type="button" className="btn small" onClick={surprise} disabled={!job || !!busy}><Icon name="shuffle" className="icon--sm" />Surpreenda-me</button>}><div className="card-body">
        {top && top.nota > 0 && <p className="bn-dica"><Icon name="sparkles" /><span>Sugestão: <b>{top.model.name}</b>{motivo ? `, porque ${motivo}` : ', pelo gênero e pelas imagens'}.</span>{rx?.model !== top.model.id && <button type="button" className="btn small" onClick={() => patch({ model: top.model.id })}>Usar</button>}</p>}
        <div className={`bn-models is-${format.id}`}>{ordem.map((x) => { const no = falta(x); const j = small.get(x.id); return <button key={x.id} type="button" aria-pressed={x.id === chosen.id} disabled={!!no} title={no || x.name} onClick={() => patch({ model: x.id })}><span className="bn-mini">{no ? <em>{no}</em> : j ? <Canvas job={j} largura={format.w > format.h ? 300 : 200} label="" lento /> : <span className="skeleton" />}{melhores.has(x.id) && !no && <i className="bn-top">Combina</i>}</span>{x.name}</button>; })}</div></div></Card>}
      <Card icon="tag" title="Minha marca" extra={<Switch label={pref.marca ? (filmando ? 'No vídeo' : 'No banner') : 'Sem marca'} checked={pref.marca} onChange={(marca) => set({ marca })} />}>{pref.marca && <div className="card-body bn-form">
        <div><b className="bn-lab">Logo</b><div className="bn-logos" role="group" aria-label="Logo do banner">
          {m.logos.list.map((l) => <button key={l.id} type="button" aria-pressed={m.logo?.id === l.id} onClick={() => set({ logoDe: l.id })}><span><img src={l.url} alt="" /></span>{l.label}</button>)}
          <button type="button" onClick={() => arquivoLogo.current?.click()}><span><Icon name="upload" /></span>{m.own ? 'Trocar a enviada' : 'Enviar outra'}</button>
          {m.logos.list.length > 0 && <button type="button" aria-pressed={!m.logo} onClick={() => set({ logoDe: 'sem' })}><span><Icon name="x" /></span>Sem logo</button>}
        </div><input ref={arquivoLogo} type="file" hidden accept="image/png,image/jpeg,image/webp" aria-label="Enviar logo" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; m.enviar(f); }} />
          <small className="muted">{m.logos.ready && !m.logos.list.length ? 'Você ainda não tem logo no painel. Envie uma aqui. ' : ''}PNG com fundo transparente fica melhor. A logo enviada aqui vale só para os banners, neste aparelho. Para trocar a do painel, abra <a href="#/conta">Configurações</a>.</small></div>
        <Field label="Nome"><input value={m.nome} maxLength={40} onChange={(e) => set({ nome: e.target.value })} /></Field><Field label="Contato" hint="WhatsApp, @ do Instagram ou site. Vazio não aparece."><input value={m.contato} maxLength={40} placeholder="(00) 00000-0000" onChange={(e) => set({ contato: e.target.value })} /></Field></div>}</Card>
      {rx && <Card icon="pencil" title="Textos"><div className="card-body bn-form">
        {group && <Field label={filmando ? 'Título do vídeo' : 'Título do banner'}><input value={tituloDe(chosen)} maxLength={40} onChange={(e) => patch({ titulo: e.target.value })} /></Field>}
        {d && <div><b className="bn-lab">Texto de apoio</b><div className="bn-seg" role="group" aria-label="Texto de apoio">{[['frase', 'Frase'], ['sinopse', 'Sinopse'], ['', 'Nenhum']].map(([k, l]) => <button key={l} type="button" aria-pressed={rx.texto === k} onClick={() => { patch({ texto: k }); set({ texto: k }); }}>{l}</button>)}</div></div>}
        {d && (rx.texto === 'frase' || chosen.id === 'frase' || (filmando && rx.texto !== '')) && <div className="bn-frase"><Field label="Frase"><input value={rx.frase} maxLength={90} onChange={(e) => patch({ frase: e.target.value })} /></Field><button type="button" className="btn small" onClick={() => { const l = frasesDe(d); patch({ frase: l[(l.indexOf(rx.frase) + 1) % l.length] }); }}><Icon name="refresh-cw" className="icon--sm" />Outra frase</button></div>}
        {d && rx.texto === 'sinopse' && <label className="field"><span>Sinopse</span><textarea rows={3} maxLength={600} value={rx.resumo ?? d.overview} placeholder="O TMDB não tem sinopse em português deste título. Escreva a sua." onChange={(e) => patch({ resumo: e.target.value })} /></label>}
        <Field label="Selo" hint="Vazio não aparece."><input value={rx.selo} maxLength={18} list="bn-selos" onChange={(e) => patch({ selo: e.target.value })} /></Field><Field label="Botão" hint="Vazio não aparece."><input value={rx.cta} maxLength={26} list="bn-ctas" onChange={(e) => { patch({ cta: e.target.value }); set({ cta: e.target.value }); }} /></Field><datalist id="bn-selos">{SELOS.map((s) => <option key={s} value={s} />)}</datalist><datalist id="bn-ctas">{CTAS.map((s) => <option key={s} value={s} />)}</datalist>
        {d && <>{d.rating && <Switch label={`Mostrar a nota (${nota(d.rating)})`} checked={rx.nota !== false} onChange={(v) => patch({ nota: v })} />}<Switch label="Ano, duração e gênero" checked={pref.dados} onChange={(dados) => set({ dados })} />{d.logos.length > 0 && <Switch label="Logo oficial do título" checked={pref.logoFilme} onChange={(logoFilme) => set({ logoFilme })} />}</>}
      </div></Card>}
      {rx && <Card icon="sliders-horizontal" title="Cor e imagens"><div className="card-body bn-form">
        <div className="bn-colors" role="group" aria-label="Cor">{[['auto', 'Da imagem'], ['revenda', 'Do meu painel']].map(([k, l]) => <button key={k} type="button" className="is-auto" aria-pressed={rx.cor === k} onClick={() => { patch({ cor: k }); set({ cor: k === 'revenda' ? k : null }); }}>{l}</button>)}{Object.entries(TONS).map(([k, v]) => <button key={k} type="button" className="bn-dot" aria-pressed={rx.cor === k} aria-label={k} title={k} style={{ background: v }} onClick={() => { patch({ cor: k }); set({ cor: null }); }} />)}</div>
        {d?.backdrops.length > 1 && <div><b className="bn-lab">Cena de fundo</b>{strip(d.backdrops, rx.bg, (bg) => patch({ bg }), 'w300', 'is-wide', 'Fundo')}</div>}{d?.posters.length > 1 && <div><b className="bn-lab">Cartaz</b>{strip(d.posters, rx.po, (po) => patch({ po }), 'w154', '', 'Cartaz')}</div>}
        {group && <p className="muted">A cor sai do primeiro título. Para mudar os títulos ou a ordem, volte e escolha de novo.</p>}
      </div></Card>}
    </div>
  </div>;
}

function Tela({ me }) {
  const [aba, setAba] = useState('um'); const [picks, setPicks] = useState([]); const [open, setOpen] = useState(null); const from = useRef(0); const many = aba === 'varios'; const [pref, set] = usePref(); const m = useMarca(me, pref, set); const fontes = useFontes();
  const show = (o) => { from.current = window.scrollY; setOpen(o); }; const back = () => { setOpen(null); requestAnimationFrame(() => window.scrollTo(0, from.current)); }; // volta para o mesmo ponto da lista
  const pick = (t, all) => { if (all) { setPicks(t); return; } if (!many) { show({ title: t }); return; } setPicks((p) => { const i = p.findIndex((x) => x.id === t.id && x.type === t.type); return i >= 0 ? p.filter((_, k) => k !== i) : p.length >= GROUP_MAX ? p : [...p, t]; }); };
  return (
    <Page title="Gerador de banner" sub={open ? (open.title?.title || `${open.group.length} títulos`) : 'Escolha um filme ou série, ou deixe o painel sortear, e baixe a imagem pronta para divulgar.'} actions={open && <button type="button" className="btn" onClick={back}><Icon name="chevron-left" />{aba === 'sorteio' ? 'Voltar aos banners' : 'Escolher outro'}</button>}>
      <div hidden={!!open} className="card bn-choose">
        <div className="tabs" role="tablist">{[['um', 'Um título'], ['varios', 'Vários títulos'], ['sorteio', 'Aleatório']].map(([k, l]) => <button key={k} type="button" role="tab" className="tab" aria-selected={aba === k} onClick={() => setAba(k)}>{l}</button>)}</div>
        <div className="tab-panel" hidden={aba === 'sorteio'}><Chooser many={many} picks={picks} onPick={pick} onReady={() => show({ group: picks })} /></div>
        <div className="tab-panel" hidden={aba !== 'sorteio'}><Sorteio pref={pref} set={set} m={m} fontes={fontes} onEditar={(x) => show(x.itens ? { group: x.itens, preset: x.rx } : { title: x.titulo, preset: x.rx })} /></div>
      </div>
      {open && <Editor key={open.title ? `${open.title.type}${open.title.id}` : 'grupo'} {...open} pref={pref} set={set} m={m} fontes={fontes} back={back} />}
      <p className="muted bn-credit">Dados e imagens do <a href="https://www.themoviedb.org" target="_blank" rel="noopener noreferrer">TMDB</a>. Este produto usa a API do TMDB, mas não é endossado nem certificado pelo TMDB. Cartazes e imagens pertencem aos seus donos: confira se você pode usar na sua divulgação.</p>
    </Page>
  );
}
export default function Banners({ me }) {
  return useFeature('gerador-banner') ? <Tela me={me} /> : <Page title="Gerador de banner"><Empty icon="image" title="Ainda não liberado" text="Esta novidade ainda não está liberada para a sua conta." /></Page>;
}
