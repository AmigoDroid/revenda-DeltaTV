/** Peças da tela do gerador de banner: preferências, marca da revenda, prévia e botões pequenos. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { rp, rpBlob } from '../../api.js';
import { useAvatar } from '../../avatar.jsx';
import { logoSrc, useBrand } from '../../brand.jsx';
import { useUi } from '../../ui.jsx';
import { FORMATS } from '../../banner/models.js';
import { isCutout, loadFonts, openUrl, paint, thumb } from '../../banner/render.js';

const KEY = 'banner-preferencias-3', LOGO = 'banner-logo';
export const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
export const write = (k, v) => { try { if (v) localStorage.setItem(k, JSON.stringify(v)); else localStorage.removeItem(k); return true; } catch { return false; } };
const phoneText = (v) => { let d = String(v || '').replace(/\D/g, ''); if (d.length > 11 && d.startsWith('55')) d = d.slice(2); return d.length === 11 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : d.length === 10 ? `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}` : ''; };

/** Escolhas que valem para os próximos banners, guardadas no aparelho. null = segue a sugestão. */
export function usePref() { const [pref, setPref] = useState(() => ({ marca: true, logoDe: 'auto', nome: null, contato: null, cta: null, texto: null, dados: true, logoFilme: true, cor: null, formato: 'feed', formatoVideo: 'stories', ...read(KEY) })); const set = (p) => setPref((o) => { const n = { ...o, ...p }; write(KEY, n); return n; }); return [pref, set]; }
export function useFontes() { const [ok, setOk] = useState(false); useEffect(() => { loadFonts().then(() => setOk(true), () => setOk(true)); }, []); return ok; }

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
/** Logo escolhida (ou a primeira que a revenda já tem), nome e contato, que seguem o painel até a pessoa mudar. */
export function useMarca(me, pref, set) {
  const { toast } = useUi(); const brand = useBrand(me.brand); const [own, setOwn] = useState(() => read(LOGO)); const [mine, setMine] = useState(null); const logos = useLogos(own);
  const logo = pref.logoDe === 'sem' ? null : logos.list.find((l) => l.id === pref.logoDe) || logos.list.find((l) => l.id !== 'rede') || null; const url = logo?.url;
  useEffect(() => { let on = true; setMine(null); if (url) openUrl(url).then((i) => on && setMine({ img: i, vazada: isCutout(i) }), () => {}); return () => { on = false; }; }, [url]);
  const enviar = async (f) => {
    if (!f) return; if (!/^image\/(png|jpeg|webp)$/.test(f.type) || f.size > 15 * 1024 * 1024) { toast('Escolha uma imagem PNG, JPG ou WebP de até 15 MB.', 'bad'); return; }
    try { const u = URL.createObjectURL(f); const i = await openUrl(u); URL.revokeObjectURL(u); const k = Math.min(1, 700 / Math.max(i.width, i.height)); const c = document.createElement('canvas'); c.width = Math.round(i.width * k); c.height = Math.round(i.height * k); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); const v = c.toDataURL(f.type === 'image/jpeg' ? 'image/jpeg' : 'image/png', 0.92); setOwn(v); set({ logoDe: 'enviada' }); if (!write(LOGO, v)) toast('Logo usada agora, mas não coube guardar para a próxima vez.'); } catch { toast('Não consegui abrir esta imagem.', 'bad'); }
  };
  const nome = pref.nome ?? (logos.name || me.name || ''), contato = pref.contato ?? phoneText(me.phone); const cor = brand?.color || 'roxo';
  return useMemo(() => ({ logos, logo, own, mine, nome, contato, cor, enviar }), [logos, logo, own, mine, nome, contato, cor]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** Cartaz pequeno. Se o navegador não alcança o TMDB, busca pelo nosso servidor. */
export function Poster({ file, alt, size = 'w342' }) {
  const [src, setSrc] = useState(() => thumb(file, size)); const tried = useRef(false);
  useEffect(() => { tried.current = false; setSrc(thumb(file, size)); }, [file, size]);
  const onError = async () => { if (tried.current) { setSrc(''); return; } tried.current = true; try { setSrc(URL.createObjectURL(await rpBlob(`/banners/image/w342/${file}`))); } catch { setSrc(''); } };
  return src ? <img src={src} alt={alt} loading="lazy" referrerPolicy="no-referrer" onError={onError} /> : <span className="bn-noimg">{alt}</span>;
}

/* Miniaturas entram em fila, uma por vez: digitar um texto não trava a tela redesenhando 24 modelos de uma vez. */
const fila = []; let andando = false;
const passo = () => { let t = fila.shift(); while (t?.off) t = fila.shift(); if (!t) { andando = false; return; } t.fn(); setTimeout(passo, 0); };
const depois = (fn) => { const t = { fn, off: false }; fila.push(t); if (!andando) { andando = true; setTimeout(passo, 0); } return () => { t.off = true; }; };
/** Prévia de um banner. `lento`: desenha na fila das miniaturas. */
export function Canvas({ job, largura, className, label, lento = false }) {
  const ref = useRef(null); const [error, setError] = useState(false);
  useEffect(() => {
    if (!job) return undefined; const go = () => { if (!ref.current) return; try { paint(ref.current, { ...job, largura }); setError(false); } catch (e) { console.warn('[banner]', e); setError(true); } };
    if (lento) return depois(go); go(); return undefined;
  }, [job, largura, lento]);
  return <><canvas ref={ref} className={className} role="img" aria-label={label} style={job && { aspectRatio: `${job.format.w} / ${job.format.h}` }} hidden={error} />{error && <span className="bn-noimg">Este modelo não funcionou com este título.</span>}</>;
}
export const Switch = ({ label, checked, onChange }) => <label className="bn-switch"><span>{label}</span><input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} /></label>;
export const Formatos = ({ value, onChange }) => <div className="bn-seg bn-formats" role="group" aria-label="Formato">{FORMATS.map((f) => <button key={f.id} type="button" aria-pressed={f.id === value} title={f.hint} onClick={() => onChange(f.id)}><i style={{ aspectRatio: `${f.w} / ${f.h}` }} />{f.name}</button>)}</div>;

/** Listas prontas e gêneros do TMDB, por tipo. */
export const LISTS = { movie: [['alta', 'Em alta'], ['cinema', 'Nos cinemas'], ['breve', 'Em breve'], ['populares', 'Populares'], ['avaliados', 'Mais bem avaliados']], tv: [['alta', 'Em alta'], ['noar', 'Com episódios novos'], ['populares', 'Populares'], ['avaliados', 'Mais bem avaliadas']] };
const G = { acao: 'Ação', aventura: 'Aventura', animacao: 'Animação', comedia: 'Comédia', crime: 'Crime', documentario: 'Documentário', drama: 'Drama', familia: 'Família', fantasia: 'Fantasia', ficcao: 'Ficção científica', infantil: 'Infantil', misterio: 'Mistério', romance: 'Romance', suspense: 'Suspense', terror: 'Terror' };
const doTipo = { movie: ['acao', 'comedia', 'terror', 'animacao', 'romance', 'suspense', 'ficcao', 'aventura', 'familia', 'fantasia', 'drama', 'crime', 'misterio', 'documentario'], tv: ['acao', 'comedia', 'drama', 'ficcao', 'crime', 'misterio', 'animacao', 'infantil', 'familia', 'documentario'] };
export const GENEROS = { movie: doTipo.movie.map((k) => [k, G[k]]), tv: doTipo.tv.map((k) => [k, G[k]]) };
