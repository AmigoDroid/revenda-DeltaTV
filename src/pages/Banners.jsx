/**
 * Gerador de banner: escolhe um filme ou série do TMDB (ou vários), vê a prévia em cada modelo e baixa a imagem.
 * O desenho é feito aqui, no navegador (src/banner). O servidor só entrega os dados do título e, se preciso, as imagens.
 */
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { rp, rpBlob } from '../api.js';
import { useAvatar } from '../avatar.jsx';
import { logoSrc, useBrand } from '../brand.jsx';
import { useFeature } from '../features.jsx';
import { Icon } from '../icons.jsx';
import { Callout, Card, Empty, Field, LoadError, Page, copyText, useUi } from '../ui.jsx';
import { FORMATS, GROUP_MAX, MULTI, SINGLE } from '../banner/models.js';
import { TONS, isCutout, loadFonts, luminance, openUrl, paint, paletteFor, thumb, tmdb, toBlob } from '../banner/render.js';
import { duracao, nota } from '../banner/blocks.js';

const LISTS = { movie: [['alta', 'Em alta'], ['cinema', 'Nos cinemas'], ['breve', 'Em breve'], ['populares', 'Populares'], ['avaliados', 'Mais bem avaliados']], tv: [['alta', 'Em alta'], ['noar', 'Com episódios novos'], ['populares', 'Populares'], ['avaliados', 'Mais bem avaliadas']] };
const SELOS = ['Lançamento', 'Estreia', 'Em breve', 'Em alta', 'Imperdível', 'Já disponível', 'Nova temporada'];
const CTAS = ['Assista agora', 'Já disponível', 'Chame no WhatsApp', 'Peça o seu teste', 'Ative o lembrete'];
const KEY = 'banner-preferencias-2', LOGO = 'banner-logo';
const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const write = (k, v) => { try { if (v) localStorage.setItem(k, JSON.stringify(v)); else localStorage.removeItem(k); return true; } catch { return false; } };
const phoneText = (v) => { let d = String(v || '').replace(/\D/g, ''); if (d.length > 11 && d.startsWith('55')) d = d.slice(2); return d.length === 11 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : d.length === 10 ? `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}` : ''; };
/** Selo sugerido pela data: a pessoa pode trocar. */
const seloDe = (d) => { if (!d.date) return ''; const days = (Date.now() - Date.parse(`${d.date}T12:00:00`)) / 86_400_000; return days < 0 ? 'Em breve' : days < 150 ? 'Lançamento' : 'Imperdível'; };
const slug = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'banner';

/** Cartaz pequeno. Se o navegador não alcança o TMDB, busca pelo nosso servidor. */
function Poster({ file, alt, size = 'w342' }) {
  const [src, setSrc] = useState(() => thumb(file, size)); const tried = useRef(false);
  useEffect(() => { tried.current = false; setSrc(thumb(file, size)); }, [file, size]);
  const onError = async () => { if (tried.current) { setSrc(''); return; } tried.current = true; try { setSrc(URL.createObjectURL(await rpBlob(`/banners/image/w342/${file}`))); } catch { setSrc(''); } };
  return src ? <img src={src} alt={alt} loading="lazy" referrerPolicy="no-referrer" onError={onError} /> : <span className="bn-noimg">{alt}</span>;
}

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
  const kind = (t) => { setType(t); if (!LISTS[t].some(([k]) => k === list)) setList('alta'); };
  const place = (t) => picks.findIndex((p) => p.id === t.id && p.type === t.type);
  return <>
    <div className="bn-find">
      <label className="control search"><Icon name="search" /><input type="search" value={q} maxLength={100} onChange={(e) => setQ(e.target.value)} placeholder={type === 'movie' ? 'Buscar filme pelo nome' : 'Buscar série pelo nome'} aria-label="Buscar título" /></label>
      <div className="bn-seg" role="group" aria-label="Tipo">{[['movie', 'Filmes'], ['tv', 'Séries']].map(([k, l]) => <button key={k} type="button" aria-pressed={type === k} onClick={() => kind(k)}>{l}</button>)}</div>
    </div>
    {!term && <div className="bn-chips" role="group" aria-label="Listas">{LISTS[type].map(([k, l]) => <button key={k} type="button" aria-pressed={list === k} onClick={() => setList(k)}>{l}</button>)}</div>}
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

/**
 * Logos que a revenda já tem no painel, na ordem de preferência: marca do painel, app (Personalizar Sistema) e foto de perfil.
 * A da rede de cima só entra como opção: a propaganda é desta revenda, não da outra.
 */
function useLogos(own) {
  const brand = useBrand(); const photo = useAvatar(); const [r, setR] = useState(null);
  useEffect(() => { let on = true; Promise.all([rp('/brand').catch(() => null), rp('/app-theme').catch(() => null)]).then(([b, t]) => on && setR({ b, t })); return () => { on = false; }; }, [brand]);
  return useMemo(() => {
    const mine = logoSrc(r?.b?.own); const all = logoSrc(brand);
    return { ready: !!r, name: r?.b?.own?.name || '', list: [own && ['enviada', own, 'Enviada'], mine && ['painel', mine, 'Do painel'], r?.t?.from === 'own' && r.t.images?.logo && ['app', r.t.images.logo, 'Do app'], r && photo && ['perfil', photo, 'Foto de perfil'], r && !mine && all && ['rede', all, brand.fromName ? `De ${brand.fromName}` : 'Da rede']].filter(Boolean).map(([id, url, label]) => ({ id, url, label })) };
  }, [r, brand, photo, own]);
}

/* ------------------------------------------------------------------ montar */
function Canvas({ job, largura, className, label }) {
  const ref = useRef(null); const [error, setError] = useState(false);
  useEffect(() => { if (!job || !ref.current) return; try { paint(ref.current, { ...job, largura }); setError(false); } catch (e) { console.warn('[banner]', e); setError(true); } }, [job, largura]);
  return <><canvas ref={ref} className={className} role="img" aria-label={label} style={job && { aspectRatio: `${job.format.w} / ${job.format.h}` }} hidden={error} />{error && <span className="bn-noimg">Este modelo não funcionou com este título.</span>}</>;
}
const Switch = ({ label, checked, onChange }) => <label className="bn-switch"><span>{label}</span><input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} /></label>;
const strip = (list, on, pick, size, cls, label) => <div className={`bn-strip ${cls}`} role="group" aria-label={label}>{list.map((x, i) => <button key={x.file} type="button" aria-pressed={on === i} aria-label={`${label} ${i + 1}`} onClick={() => pick(i)}><Poster file={x.file} alt="" size={size} /></button>)}</div>;

function Editor({ me, title, group, back }) {
  const { toast } = useUi(); const brand = useBrand(me.brand); const models = group ? MULTI : SINGLE;
  const [pref, setPref] = useState(() => ({ marca: true, logoDe: 'auto', nome: null, contato: null, cta: 'Assista agora', sinopse: true, dados: true, logoFilme: true, cor: 'auto', formato: 'feed', ...read(KEY) }));
  const [model, setModel] = useState(models[0].id); const [selo, setSelo] = useState(''); const [heading, setHeading] = useState(null); const [text, setText] = useState(null); // null = o texto sugerido
  const [d, setD] = useState(null); const [error, setError] = useState(''); const [bg, setBg] = useState(0); const [po, setPo] = useState(0); const [imgs, setImgs] = useState(null); const [items, setItems] = useState(null); const [mine, setMine] = useState(null); const [own, setOwn] = useState(() => read(LOGO)); const [busy, setBusy] = useState(''); const [fonts, setFonts] = useState(false);
  const set = (p) => setPref((o) => { const n = { ...o, ...p }; write(KEY, n); return n; }); const [cor, setCor] = useState(pref.cor); const pickCor = (c) => { setCor(c); set({ cor: c }); }; const file = useRef(null);
  useEffect(() => { window.scrollTo(0, 0); loadFonts().then(() => setFonts(true), () => setFonts(true)); }, []);

  // dados do título (ou os cartazes do grupo)
  useEffect(() => {
    let on = true; setD(null); setImgs(null); setItems(null); setError(''); setBg(0); setPo(0); setText(null); setHeading(null);
    if (group) Promise.all(group.map(async (t) => ({ ...t, cartaz: await tmdb(t.poster, 'w500'), fundo: t.backdrop ? await tmdb(t.backdrop, 'w780').catch(() => null) : null }))).then((r) => { if (on) { setItems(r); setSelo(''); } }, () => on && setError('Não consegui abrir os cartazes. Confira a internet e tente de novo.'));
    else rp(`/banners/title/${title.type}/${title.id}`).then((r) => { if (on) { setD(r); setSelo(seloDe(r)); } }, (e) => on && setError(e.message));
    return () => { on = false; };
  }, [title, group]);
  // imagens escolhidas do título
  const files = useMemo(() => (d ? { fundo: d.backdrops[bg]?.file, cartaz: d.posters[po]?.file || d.poster, limpo: d.posters.find((p, i) => i > 0 && !p.lang && p.h > p.w)?.file, logo: d.logos[0]?.file } : null), [d, bg, po]);
  const pull = async (f, big) => { const [fundo, cartaz, cartazLimpo, logo] = await Promise.all([f.fundo ? tmdb(f.fundo, big ? 'original' : 'w1280').catch(() => null) : null, f.cartaz ? tmdb(f.cartaz, big ? 'original' : 'w780').catch(() => null) : null, f.limpo ? tmdb(f.limpo, big ? 'original' : 'w780').catch(() => null) : null, f.logo ? tmdb(f.logo, 'w500').catch(() => null) : null]);
    if (!cartaz && !fundo) throw new Error('Não consegui abrir as imagens deste título. Confira a internet e tente de novo.'); return { fundo, cartaz: cartaz || fundo, cartazLimpo, logo, logoLuz: logo ? luminance(logo) : 1 }; };
  useEffect(() => { if (!files) return undefined; let on = true; pull(files).then((r) => on && setImgs(r), (e) => on && setError(e.message)); return () => { on = false; }; }, [files]);
  // marca: logo escolhida, ou a primeira que a revenda já tem; nome e contato seguem o painel até a pessoa mudar
  const logos = useLogos(own); const logo = pref.logoDe === 'sem' ? null : logos.list.find((l) => l.id === pref.logoDe) || logos.list.find((l) => l.id !== 'rede') || null; const logoUrl = logo?.url;
  const nome = pref.nome ?? (logos.name || me.name || ''), contato = pref.contato ?? phoneText(me.phone);
  useEffect(() => { let on = true; setMine(null); if (logoUrl) openUrl(logoUrl).then((i) => on && setMine({ img: i, vazada: isCutout(i) }), () => {}); return () => { on = false; }; }, [logoUrl]);
  const sendLogo = async (f) => {
    if (!f) return; if (!/^image\/(png|jpeg|webp)$/.test(f.type) || f.size > 15 * 1024 * 1024) { toast('Escolha uma imagem PNG, JPG ou WebP de até 15 MB.', 'bad'); return; }
    try { const u = URL.createObjectURL(f); const i = await openUrl(u); URL.revokeObjectURL(u); const k = Math.min(1, 700 / Math.max(i.width, i.height)); const c = document.createElement('canvas'); c.width = Math.round(i.width * k); c.height = Math.round(i.height * k); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); const url = c.toDataURL(f.type === 'image/jpeg' ? 'image/jpeg' : 'image/png', 0.92); setOwn(url); set({ logoDe: 'enviada' }); if (!write(LOGO, url)) toast('Logo usada agora, mas não coube guardar para a próxima vez.'); } catch { toast('Não consegui abrir esta imagem.', 'bad'); }
  };

  const format = FORMATS.find((f) => f.id === pref.formato) || FORMATS[0]; const chosen = models.find((m) => m.id === model) || models[0]; const n = group?.length || 0;
  const fitsGroup = (m) => (!group ? (d && m.precisa ? m.precisa(d) : '') : n < m.min ? `Precisa de ${m.min} títulos.` : ''); const list = (m) => items?.slice(0, m.max); const headOf = (m) => heading ?? (m.id === 'ranking' ? `Top ${Math.min(n, m.max)} da semana` : m.titulo);
  const o = useMemo(() => ({ marca: pref.marca, logo: pref.marca && !!logoUrl, nome: pref.marca ? nome.trim() : '', contato: pref.marca ? contato.trim() : '', cta: pref.cta.trim(), sinopse: pref.sinopse, dados: pref.dados, logoFilme: pref.logoFilme, selo: selo.trim() }), [pref, selo, logoUrl, nome, contato]);
  const jobOf = (m, f, im = imgs, it = items) => { if (!fonts || (group ? !it : !im || !d)) return null; const base = group ? it[0].fundo || it[0].cartaz : im.fundo || im.cartaz;
    return { model: m, format: f, d: group ? null : { ...d, overview: text ?? d.overview }, itens: group ? it.slice(0, m.max) : null, img: { ...(im || {}), marca: mine?.img, marcaVazada: mine?.vazada }, o: group ? { ...o, titulo: headOf(m).trim() || m.titulo } : o, pal: paletteFor(cor, base, brand?.color || 'roxo') }; };
  const key = [fonts, imgs, items, d, mine, o, cor, heading, text, brand?.color];
  const job = useMemo(() => jobOf(chosen, format), [...key, model, pref.formato]); // eslint-disable-line react-hooks/exhaustive-deps
  const jobs = useMemo(() => models.map((m) => (fitsGroup(m) ? null : jobOf(m, format))), [...key, pref.formato]); const small = useDeferredValue(jobs); // eslint-disable-line react-hooks/exhaustive-deps
  const why = fitsGroup(chosen); useEffect(() => { if (why) setModel(models.find((m) => !fitsGroup(m))?.id || models[0].id); }, [why]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Arquivo final, com as imagens grandes do TMDB. */
  const make = async (f) => {
    let im = imgs, it = items; if (group) it = await Promise.all(items.slice(0, chosen.max).map(async (t, i) => (chosen.id === 'mural' && i > 5 ? t : { ...t, cartaz: await tmdb(t.poster, 'w780').catch(() => t.cartaz), fundo: t.backdrop && (chosen.id === 'duelo' || !i) ? await tmdb(t.backdrop, 'w1280').catch(() => t.fundo) : t.fundo }))); else im = await pull(files, true).catch(() => imgs);
    const base = jobOf(chosen, f, im, it); const c = document.createElement('canvas'); paint(c, { ...base, pal: job.pal }); const blob = await toBlob(c); c.width = 1; return new File([blob], `${slug(group ? headOf(chosen) : d.title)}-${chosen.id}-${f.id}.jpg`, { type: 'image/jpeg' });
  };
  const save = (f) => { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60_000); };
  const act = async (name, fn) => { setBusy(name); try { await fn(); } catch (e) { if (e?.name !== 'AbortError') toast(e.message || 'Não consegui gerar o banner.', 'bad'); } finally { setBusy(''); } };
  const download = () => act('um', async () => { save(await make(format)); toast('Banner baixado.'); });
  const all = () => act('todos', async () => { for (const f of FORMATS) { save(await make(f)); await new Promise((r) => setTimeout(r, 500)); } toast('4 imagens baixadas. Se o navegador perguntar, permita vários arquivos.'); });
  const canShare = typeof navigator.canShare === 'function' && navigator.canShare({ files: [new File([''], 'a.jpg', { type: 'image/jpeg' })] });
  const caption = () => { const linhas = group ? [headOf(chosen), '', ...list(chosen).map((t, i) => `${chosen.id === 'ranking' ? `${i + 1}. ` : '• '}${t.title}${t.year ? ` (${t.year})` : ''}`)] : [`${d.title}${d.year ? ` (${d.year})` : ''}`, [d.rating && `⭐ ${nota(d.rating)}`, d.genres.slice(0, 2).join(', '), d.minutes && duracao(d.minutes), d.seasons && `${d.seasons} temporada${d.seasons === 1 ? '' : 's'}`].filter(Boolean).join(' · '), '', text ?? d.overview];
    const fim = [o.cta, o.contato].filter(Boolean).join(': '); return [...linhas, '', fim, o.nome].join('\n').replace(/\n{3,}/g, '\n\n').trim(); };
  const copy = async () => { try { await copyText(caption()); toast('Legenda copiada. É só colar na publicação.'); } catch { toast('Não consegui copiar.', 'bad'); } };
  const surprise = () => { const can = models.filter((m) => m.id !== model && !fitsGroup(m)); if (can.length) setModel(can[Math.floor(Math.random() * can.length)].id); const cores = ['auto', 'auto', 'revenda', ...Object.keys(TONS)]; setCor(cores[Math.floor(Math.random() * cores.length)]); if (d?.backdrops.length > 1) setBg(Math.floor(Math.random() * Math.min(8, d.backdrops.length))); };

  return <div className="bn-edit">
    <div className="bn-stage">
      <div className="bn-seg bn-formats" role="group" aria-label="Formato">{FORMATS.map((f) => <button key={f.id} type="button" aria-pressed={f.id === format.id} title={f.hint} onClick={() => set({ formato: f.id })}><i style={{ aspectRatio: `${f.w} / ${f.h}` }} />{f.name}</button>)}</div>
      <div className={`bn-preview is-${format.id}`} aria-busy={!job}>{error ? <Callout tone="danger" icon="circle-alert">{error} <button type="button" className="btn small" onClick={back}>Escolher outro</button></Callout> : job ? <Canvas job={job} largura={Math.min(format.w, 1280)} label={`Prévia do banner, modelo ${chosen.name}`} /> : <span className="skeleton" style={{ aspectRatio: `${format.w} / ${format.h}` }} />}</div>
      <small className="muted bn-size">{format.hint} · {format.w} × {format.h}</small>
      <div className="bn-actions"><button type="button" className="btn primary" disabled={!job || !!busy} onClick={download}><Icon name="download" />{busy === 'um' ? 'Gerando…' : 'Baixar banner'}</button>
        {canShare && <button type="button" className="btn" disabled={!job || !!busy} onClick={() => act('share', async () => { const f = await make(format); await navigator.share({ files: [f], text: caption() }); })}><Icon name="send" />{busy === 'share' ? 'Gerando…' : 'Compartilhar'}</button>}
        <button type="button" className="btn" disabled={!job || !!busy} onClick={all}><Icon name="layers" />{busy === 'todos' ? 'Gerando…' : 'Os 4 formatos'}</button><button type="button" className="btn" disabled={!job} onClick={copy}><Icon name="copy" />Copiar legenda</button></div>
    </div>
    <div className="bn-side">
      <Card icon="palette" title="Modelo" extra={<button type="button" className="btn small" onClick={surprise} disabled={!job}><Icon name="refresh-cw" className="icon--sm" />Surpreenda-me</button>}><div className="card-body"><div className={`bn-models is-${format.id}`}>{models.map((m, i) => { const no = fitsGroup(m); return <button key={m.id} type="button" aria-pressed={m.id === chosen.id} disabled={!!no} title={no || m.name} onClick={() => setModel(m.id)}><span className="bn-mini">{no ? <em>{no}</em> : small[i] ? <Canvas job={small[i]} largura={format.w > format.h ? 300 : 200} label="" /> : <span className="skeleton" />}</span>{m.name}</button>; })}</div></div></Card>
      <Card icon="tag" title="Minha marca" extra={<Switch label={pref.marca ? 'No banner' : 'Sem marca'} checked={pref.marca} onChange={(marca) => set({ marca })} />}>{pref.marca && <div className="card-body bn-form">
        <div><b className="bn-lab">Logo</b><div className="bn-logos" role="group" aria-label="Logo do banner">
          {logos.list.map((l) => <button key={l.id} type="button" aria-pressed={logo?.id === l.id} onClick={() => set({ logoDe: l.id })}><span><img src={l.url} alt="" /></span>{l.label}</button>)}
          <button type="button" onClick={() => file.current?.click()}><span><Icon name="upload" /></span>{own ? 'Trocar a enviada' : 'Enviar outra'}</button>
          {logos.list.length > 0 && <button type="button" aria-pressed={!logo} onClick={() => set({ logoDe: 'sem' })}><span><Icon name="x" /></span>Sem logo</button>}
        </div><input ref={file} type="file" hidden accept="image/png,image/jpeg,image/webp" aria-label="Enviar logo" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; sendLogo(f); }} />
          <small className="muted">{logos.ready && !logos.list.length ? 'Você ainda não tem logo no painel. Envie uma aqui. ' : ''}PNG com fundo transparente fica melhor. A logo enviada aqui vale só para os banners, neste aparelho. Para trocar a do painel, abra <a href="#/conta">Configurações</a>.</small></div>
        <Field label="Nome"><input value={nome} maxLength={40} onChange={(e) => set({ nome: e.target.value })} /></Field><Field label="Contato" hint="WhatsApp, @ do Instagram ou site. Vazio não aparece."><input value={contato} maxLength={40} placeholder="(00) 00000-0000" onChange={(e) => set({ contato: e.target.value })} /></Field></div>}</Card>
      <Card icon="pencil" title="Textos"><div className="card-body bn-form">
        {group && <Field label="Título do banner"><input value={headOf(chosen)} maxLength={40} onChange={(e) => setHeading(e.target.value)} /></Field>}
        <Field label="Selo" hint="Vazio não aparece."><input value={selo} maxLength={18} list="bn-selos" onChange={(e) => setSelo(e.target.value)} /></Field><Field label="Botão" hint="Vazio não aparece."><input value={pref.cta} maxLength={26} list="bn-ctas" onChange={(e) => set({ cta: e.target.value })} /></Field><datalist id="bn-selos">{SELOS.map((s) => <option key={s} value={s} />)}</datalist><datalist id="bn-ctas">{CTAS.map((s) => <option key={s} value={s} />)}</datalist>
        {!group && <><Switch label="Mostrar a sinopse" checked={pref.sinopse} onChange={(sinopse) => set({ sinopse })} />{pref.sinopse && <label className="field"><span>Sinopse</span><textarea rows={3} maxLength={600} value={text ?? d?.overview ?? ''} placeholder="O TMDB não tem sinopse em português deste título. Escreva a sua." onChange={(e) => setText(e.target.value)} /></label>}<Switch label="Nota, ano, duração e gênero" checked={pref.dados} onChange={(dados) => set({ dados })} />{d?.logos.length > 0 && <Switch label="Logo oficial do título" checked={pref.logoFilme} onChange={(logoFilme) => set({ logoFilme })} />}</>}
      </div></Card>
      <Card icon="sliders-horizontal" title="Cor e imagens"><div className="card-body bn-form">
        <div className="bn-colors" role="group" aria-label="Cor"><button type="button" className="is-auto" aria-pressed={cor === 'auto'} onClick={() => pickCor('auto')}>Da imagem</button><button type="button" className="is-auto" aria-pressed={cor === 'revenda'} onClick={() => pickCor('revenda')}>Do meu painel</button>{Object.entries(TONS).map(([k, v]) => <button key={k} type="button" className="bn-dot" aria-pressed={cor === k} aria-label={k} title={k} style={{ background: v }} onClick={() => pickCor(k)} />)}</div>
        {d?.backdrops.length > 1 && <div><b className="bn-lab">Imagem de fundo</b>{strip(d.backdrops, bg, setBg, 'w300', 'is-wide', 'Fundo')}</div>}{d?.posters.length > 1 && <div><b className="bn-lab">Cartaz</b>{strip(d.posters, po, setPo, 'w154', '', 'Cartaz')}</div>}
        {group && <p className="muted">A cor sai do primeiro título. Para mudar os títulos ou a ordem, volte e escolha de novo.</p>}
      </div></Card>
    </div>
  </div>;
}

export default function Banners({ me }) {
  const on = useFeature('gerador-banner'); const [many, setMany] = useState(false); const [picks, setPicks] = useState([]); const [open, setOpen] = useState(null); const from = useRef(0);
  const show = (o) => { from.current = window.scrollY; setOpen(o); }; const back = () => { setOpen(null); requestAnimationFrame(() => window.scrollTo(0, from.current)); }; // volta para o mesmo ponto da lista
  if (!on) return <Page title="Gerador de banner"><Empty icon="image" title="Ainda não liberado" text="Esta novidade ainda não está liberada para a sua conta." /></Page>;
  const pick = (t, all) => { if (all) { setPicks(t); return; } if (!many) { show({ title: t }); return; } setPicks((p) => { const i = p.findIndex((x) => x.id === t.id && x.type === t.type); return i >= 0 ? p.filter((_, k) => k !== i) : p.length >= GROUP_MAX ? p : [...p, t]; }); };
  return (
    <Page title="Gerador de banner" sub={open ? (open.title?.title || `${open.group.length} títulos`) : 'Escolha um filme ou série e baixe a imagem pronta para divulgar.'} actions={open && <button type="button" className="btn" onClick={back}><Icon name="chevron-left" />Escolher outro</button>}>
      <div hidden={!!open} className="card bn-choose">
        <div className="tabs" role="tablist">{[[false, 'Um título'], [true, 'Vários títulos']].map(([k, l]) => <button key={l} type="button" role="tab" className="tab" aria-selected={many === k} onClick={() => setMany(k)}>{l}</button>)}</div>
        <div className="tab-panel"><Chooser many={many} picks={picks} onPick={pick} onReady={() => show({ group: picks })} /></div>
      </div>
      {open && <Editor key={open.title ? `${open.title.type}${open.title.id}` : 'grupo'} me={me} title={open.title} group={open.group} back={back} />}
      <p className="muted bn-credit">Dados e imagens do <a href="https://www.themoviedb.org" target="_blank" rel="noopener noreferrer">TMDB</a>. Este produto usa a API do TMDB, mas não é endossado nem certificado pelo TMDB. Cartazes e imagens pertencem aos seus donos: confira se você pode usar na sua divulgação.</p>
    </Page>
  );
}
