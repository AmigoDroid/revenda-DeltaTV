import { useEffect, useRef, useState } from 'react';
import { rp } from '../api.js';
import { date } from '../format.js';
import { CURSORS, PALETTE_GROUPS, colorProblem, mix, rgba } from '../app-theme.js';
import { checkImageFile } from '../theme-image.js';
import ImageEditor from './ImageEditor.jsx';
import { Icon } from '../icons.jsx';
import { Callout, Card, LoadError, Page, Tabs, useLoad, useUi } from '../ui.jsx';

const COLOR_LABELS = [['accent', 'Destaque', 'Botões e item marcado'], ['background', 'Fundo', 'Aparece sem imagem e no escurecimento'],
  ['panel', 'Menu', 'Menu lateral e barra de baixo'], ['card', 'Cartões', 'Cartões, listas e campos'], ['text', 'Texto', 'Títulos e nomes']];
const FILTERS = [['none', 'Nenhum'], ['pb', 'Preto e branco'], ['sepia', 'Sépia'], ['cor', 'Tingir com a cor de destaque']];
const GRADIENTS = [['none', 'Nenhum'], ['bottom', 'Escurecer embaixo'], ['left', 'Escurecer à esquerda'], ['vignette', 'Escurecer as bordas']];

/** Logo larga (com o nome escrito) ou quadrada (vai ao lado do nome): a mesma regra do app. */
const isWide = (size) => !!size && size.w > size.h * 1.6;
/** Tamanho real de uma imagem já enviada. */
function useImageSize(url) {
  const [size, setSize] = useState(null);
  useEffect(() => {
    setSize(null);
    if (!url) return undefined;
    let on = true; const i = new Image();
    i.onload = () => { if (on) setSize({ w: i.naturalWidth, h: i.naturalHeight }); };
    i.src = url;
    return () => { on = false; };
  }, [url]);
  return size;
}
/** Diz se a imagem enviada fica boa na TV. */
function verdict(kind, size) {
  if (!size) return null;
  const text = `Enviada: ${size.w} × ${size.h}.`;
  if (kind === 'logo') return (isWide(size) ? size.w < 300 : Math.max(size.w, size.h) < 200) ? ['warn', `${text} Pequena para a TV: pode ficar borrada.`] : ['ok', `${text} Tamanho certo para a TV.`];
  if (size.h > size.w) return ['warn', `${text} Está em pé: na TV só aparece uma faixa do meio. Prefira uma deitada.`];
  return size.w < 1280 ? ['warn', `${text} Pequena para a TV: pode ficar borrada.`] : ['ok', `${text} Tamanho certo para a TV.`];
}

/** Alterações ainda não salvas: ficam nesta aba, para trocar de tela ou recarregar não perder nada. */
const draftStore = (account) => {
  const key = `tema-rascunho:${account}`;
  return {
    read: () => { try { return JSON.parse(sessionStorage.getItem(key)); } catch { return null; } },
    write: (v) => { try { if (v) sessionStorage.setItem(key, JSON.stringify(v)); else sessionStorage.removeItem(key); } catch { /* sem armazenamento: vale só nesta tela */ } },
  };
};

/** Prévia: a mesma ordem de efeitos do app (desfoque, saturação, filtro, escurecimento e degradê). */
function Preview({ mode, name, logo, wide, background, colors: c, effects: fx }) {
  const filter = [`blur(${fx.blur * 0.0556}cqh)`, `saturate(${fx.saturation}%)`, fx.filter === 'sepia' ? 'sepia(1)' : '', /^(pb|cor)$/.test(fx.filter) ? 'grayscale(1)' : ''].join(' ');
  const strong = rgba(c.background, 0.9), clear = rgba(c.background, 0);
  const shade = { bottom: `linear-gradient(180deg, ${clear} 25%, ${strong})`, left: `linear-gradient(90deg, ${strong}, ${clear} 80%)`, vignette: `radial-gradient(circle, ${clear} 45%, ${strong} 100%)` }[fx.gradient];
  const light = mix(c.accent, '#FFFFFF', 0.52);
  const phone = mode === 'phone';
  const nav = ['Início', 'Ao vivo', 'Filmes', 'Séries', 'Busca'];
  return (
    <div className={`apptheme-screen ${phone ? 'is-phone' : ''}`} style={{ background: c.background, color: c.text }} role="img" aria-label="Prévia do aplicativo com este tema">
      {background && <div className="apptheme-bg">
        <img src={background} alt="" style={{ filter, inset: fx.blur ? '-4%' : 0, width: fx.blur ? '108%' : '100%', height: fx.blur ? '108%' : '100%' }} />
        {fx.filter === 'cor' && <i style={{ background: c.accent, mixBlendMode: 'multiply' }} />}
        <i style={{ background: rgba(c.background, fx.dim / 100) }} />
        {shade && <i style={{ background: shade }} />}
      </div>}
      <div className="apptheme-nav" style={{ background: c.panel }}>
        {!phone && <div className="apptheme-brand">{logo && <img src={logo} alt="" className={wide ? 'is-wide' : ''} />}{(!logo || (name && !wide)) && <b>{name || 'DELTA TV'}</b>}</div>}
        {nav.map((n, i) => <span key={n} style={i ? { opacity: 0.8 } : { color: light, background: phone ? undefined : mix(c.panel, c.text, 0.09), fontWeight: 700 }}>{n}</span>)}
      </div>
      <div className="apptheme-main">
        <small style={{ color: light }}>{(name || 'Delta TV').toUpperCase()}</small>
        <strong>Bem-vindo ao {name || 'Delta TV'}</strong>
        <em style={{ background: c.accent }}>Assistir</em>
        <b className="apptheme-shelf">Continuar assistindo</b>
        <div className="apptheme-cards">{[0, 1, 2, 3, 4].map((i) => <i key={i} style={{ background: c.card, outline: i ? undefined : `.7cqh solid ${c.cursor || c.accent}`, boxShadow: i ? undefined : `0 0 3cqh ${c.cursor || c.accent}` }} />)}</div>
      </div>
    </div>
  );
}

function ImageField({ kind, title, hint, url, size, busy, onPick, onAdjust, onRemove }) {
  const note = verdict(kind, size);
  const input = useRef(null);
  return (
    <div className="apptheme-image">
      <div className={`apptheme-thumb is-${kind}`}>{url ? <img src={url} alt="" /> : <Icon name={kind === 'logo' ? 'tag' : 'monitor'} />}</div>
      <div>
        <b>{title}</b><small className="muted">{hint}</small>
        {note && <small className={`apptheme-note is-${note[0]}`}>{note[1]}</small>}
        <div className="btn-row">
          <button type="button" className="btn small" disabled={!!busy} onClick={() => input.current?.click()}><Icon name="upload" className="icon--sm" />{busy === kind ? 'Enviando…' : url ? 'Trocar' : 'Enviar'}</button>
          {url && <button type="button" className="btn small" disabled={!!busy} onClick={onAdjust}><Icon name="sliders-horizontal" className="icon--sm" />Ajustar</button>}
          {url && <button type="button" className="btn small ghost" disabled={!!busy} onClick={onRemove}><Icon name="x" className="icon--sm" />Remover</button>}
        </div>
      </div>
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" aria-label={title} hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onPick(f); }} />
    </div>
  );
}

const Range = ({ label, value, min = 0, max, onChange }) => (
  <label className="apptheme-range"><span>{label}<output>{value}%</output></span><input type="range" min={min} max={max} value={value} onChange={(e) => onChange(Number(e.target.value))} /></label>
);

const COLOR_KEYS = ['accent', 'background', 'panel', 'card', 'text', 'cursor'];
const sameColors = (a, b) => COLOR_KEYS.every((k) => (a[k] || null) === (b[k] || null));

/** Paletas prontas, com uma miniatura do app em cada uma. */
function Palettes({ value, defaults, onPick }) {
  return PALETTE_GROUPS.map(([group, list]) => (
    <div key={group} className="apptheme-group" role="group" aria-label={`Paletas: ${group}`}>
      <span>{group}</span>
      <div className="apptheme-gallery">
        {list.map(([label, set]) => {
          const c = Object.fromEntries(COLOR_KEYS.map((k) => [k, set[k] || defaults[k]])), on = sameColors(value, set);
          return (
            <button key={label} type="button" aria-pressed={on} aria-label={label} className={on ? 'is-on' : ''} onClick={() => onPick(set)}>
              <span className="apptheme-mini" style={{ background: c.background }}>
                <i style={{ background: c.panel }} /><i style={{ background: c.accent }} />
                <i style={{ background: c.card, outline: `2px solid ${c.cursor || c.accent}` }} /><i style={{ background: c.card }} />
              </span>{label}
            </button>);
        })}
      </div>
    </div>));
}

/** "Personalizar Sistema": tema dos aplicativos dos clientes. Salvou, as TVs ligadas trocam sozinhas; as outras, ao abrir o app. */
export default function AppTheme({ me }) {
  const { toast, form } = useUi();
  // Sem recarregar por tempo real: uma resposta atrasada trocaria os valores no meio da edição. O que vale depois de salvar é `fresh`.
  const load = useLoad(() => rp('/app-theme'), [], { live: false });
  const [fresh, setFresh] = useState(null);
  const [store] = useState(() => draftStore(me.loginEmail || me.email || me.name));
  const [draft, setDraft] = useState(store.read); // null = nada alterado
  useEffect(() => store.write(draft), [store, draft]);
  const [busy, setBusy] = useState('');     // 'logo' | 'background' | 'save'
  const [mode, setMode] = useState('tv');
  const [editing, setEditing] = useState(null); // { kind, src }
  const originals = useRef({});
  const saved = fresh || load.data;
  const logoSize = useImageSize((draft?.urls || saved?.images)?.logo);
  const backSize = useImageSize((draft?.urls || saved?.images)?.background);
  if (!saved) return <Page title="Personalizar Sistema">{load.error ? <LoadError load={load} /> : <p className="muted">Carregando…</p>}</Page>;

  const now = draft || { ...saved.config, urls: saved.images };
  const edit = (patch) => setDraft((d) => ({ ...(d || { ...saved.config, urls: saved.images }), ...patch }));
  const effects = (patch) => edit({ effects: { ...now.effects, ...patch } });
  const colors = Object.fromEntries(Object.entries(saved.defaults.colors).map(([k, v]) => [k, now.colors[k] || v]));
  colors.cursor = now.colors.cursor || null; // null = segue o destaque
  const name = (now.appName || '').trim();
  const problem = colorProblem(colors) || (name.length === 1 ? 'O nome precisa ter pelo menos 2 letras.' : null);

  // Escolheu (ou tocou em Ajustar): abre o ajustador. A imagem original fica guardada nesta tela, para ajustar de novo sem perder qualidade.
  const pick = (kind, file) => {
    try { checkImageFile(file); setEditing({ kind, src: URL.createObjectURL(file) }); } catch (e) { toast(e.message, 'bad'); }
  };
  const adjust = (kind) => setEditing({ kind, src: originals.current[now.urls[kind]] || now.urls[kind] });
  const upload = async ({ kind, src }, blob) => {
    setBusy(kind);
    try {
      const image = await rp(`/app-theme/images/${kind}`, { method: 'POST', raw: blob });
      originals.current[image.url] = src;
      setDraft((d) => { const base = d || { ...saved.config, urls: saved.images }; return { ...base, [kind]: image.name, urls: { ...base.urls, [kind]: image.url } }; });
      setEditing(null);
      toast('Imagem ajustada. Confira na prévia e toque em Salvar tema.');
    } finally { setBusy(''); }
  };
  const remove = (kind) => edit({ [kind]: null, urls: { ...now.urls, [kind]: null } });
  const save = async () => {
    setBusy('save');
    try {
      const { urls: _urls, ...body } = now;
      setFresh(await rp('/app-theme', { method: 'PUT', body: { ...body, appName: name || null } }));
      setDraft((d) => (d === draft ? null : d)); // mexeu enquanto salvava: a alteração nova continua na tela
      toast('Tema salvo. As TVs ligadas atualizam em instantes; as outras, ao abrir o app.');
    } catch (e) { toast(e.message, 'bad'); } finally { setBusy(''); }
  };
  const reset = async () => {
    if (await form({ title: 'Voltar ao padrão?', text: 'Os aplicativos dos seus clientes voltam ao visual padrão (ou ao da revenda acima de você, se ela tiver um). O seu tema fica guardado por 30 dias, no botão Restaurar tema anterior.',
      submit: 'Voltar ao padrão', danger: true, onSubmit: async () => setFresh(await rp('/app-theme', { method: 'DELETE' })) })) { setDraft(null); toast('Tema removido.'); }
  };
  const restore = async () => {
    const p = saved.previous;
    if (await form({ title: 'Restaurar tema anterior?', submit: 'Restaurar',
      text: `Volta o tema ${p.appName ? `"${p.appName}" ` : ''}que ficou em uso até ${date(p.at)}, com as imagens, as cores e os efeitos.${saved.active ? ' O tema de agora fica guardado no lugar dele, então dá para desfazer.' : ''}${draft ? ' O que você editou e não salvou será descartado.' : ''}`,
      onSubmit: async () => setFresh(await rp('/app-theme/restore', { method: 'POST' })) })) { setDraft(null); toast('Tema restaurado. As TVs ligadas atualizam em instantes.'); }
  };

  return (
    <Page title="Personalizar Sistema" sub="Deixe o aplicativo dos seus clientes com a cara da sua revenda."
      actions={<>
        {saved.previous && <button type="button" className="btn ghost" disabled={!!busy} onClick={restore}><Icon name="history" className="icon--sm" />Restaurar tema anterior</button>}
        {saved.active && <button type="button" className="btn ghost" disabled={!!busy} onClick={reset}>Voltar ao padrão</button>}
        {draft && <button type="button" className="btn" disabled={!!busy} onClick={() => setDraft(null)}>Descartar</button>}
        <button type="button" className="btn primary" disabled={!!busy || !draft || !!problem} onClick={save}>{busy === 'save' ? 'Salvando…' : 'Salvar tema'}</button>
      </>}>
      {saved.from === 'upline' && <Callout>Hoje os seus clientes veem o tema de <b>{saved.fromName}</b>. Salve o seu para usar a sua marca.</Callout>}
      {problem && <Callout tone="danger" icon="circle-alert">{problem}</Callout>}
      {editing && <ImageEditor key={editing.src} kind={editing.kind} src={editing.src} onUse={(blob) => upload(editing, blob)} onClose={() => setEditing(null)} />}
      <div className="apptheme">
        <div className="apptheme-side">
          <Tabs tabs={[['tv', 'TV'], ['phone', 'Celular']]} value={mode} onChange={setMode} />
          <Preview mode={mode} name={name} logo={now.urls.logo} wide={isWide(logoSize)} background={now.urls.background} colors={colors} effects={now.effects} />
          <small className="muted">Prévia aproximada. Funciona no app Android a partir da versão 0.63 (cor do cursor: 0.65), no app Windows a partir da 2.3.0, no app Linux a partir da 1.5.0 e no Media Station X (Samsung e LG). O ícone e o nome na tela inicial do aparelho continuam os do aplicativo instalado.</small>
        </div>
        <div className="apptheme-form">
          <Card icon="tag" title="Marca"><div className="card-body apptheme-body">
            <label className="field"><span>Nome do app</span><span className="control"><input value={now.appName || ''} maxLength={24} placeholder="Delta TV" onChange={(e) => edit({ appName: e.target.value })} /></span></label>
            <ImageField kind="logo" title="Logo" hint="Melhor na TV: 600 × 200 pixels (larga, com o nome) ou 400 × 400 (quadrada, só o símbolo). PNG com fundo transparente. Outro tamanho? O ajustador encaixa para você." url={now.urls.logo} size={logoSize} busy={busy} onPick={(f) => pick('logo', f)} onAdjust={() => adjust('logo')} onRemove={() => remove('logo')} />
          </div></Card>
          <Card icon="monitor" title="Imagem de fundo"><div className="card-body apptheme-body">
            <ImageField kind="background" title="Banner (imagem de fundo)" hint="Melhor na TV: 1920 × 1080 pixels, deitada. Outro tamanho? O ajustador encaixa para você." url={now.urls.background} size={backSize} busy={busy} onPick={(f) => pick('background', f)} onAdjust={() => adjust('background')} onRemove={() => remove('background')} />
            <fieldset className="apptheme-fx" aria-label="Efeitos da imagem" disabled={!now.urls.background}>
              <Range label="Desfoque" max={100} value={now.effects.blur} onChange={(blur) => effects({ blur })} />
              <Range label="Escurecer" max={90} value={now.effects.dim} onChange={(dim) => effects({ dim })} />
              <Range label="Saturação das cores" max={200} value={now.effects.saturation} onChange={(saturation) => effects({ saturation })} />
              <label className="field"><span>Filtro</span><span className="control"><select value={now.effects.filter} onChange={(e) => effects({ filter: e.target.value })}>{FILTERS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></span></label>
              <label className="field"><span>Degradê</span><span className="control"><select value={now.effects.gradient} onChange={(e) => effects({ gradient: e.target.value })}>{GRADIENTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></span></label>
            </fieldset>
          </div></Card>
          <Card icon="palette" title="Cores"><div className="card-body apptheme-body">
            <Palettes value={now.colors} defaults={saved.defaults.colors} onPick={(set) => edit({ colors: set })} />
            <span className="apptheme-or">Ou escolha cada cor</span>
            {COLOR_LABELS.map(([key, label, hint]) => (
              <div key={key} className="apptheme-color">
                <input type="color" aria-label={label} value={colors[key].toLowerCase()} onChange={(e) => edit({ colors: { ...now.colors, [key]: e.target.value.toUpperCase() } })} />
                <span><b>{label}</b><small className="muted">{hint}</small></span>
                {now.colors[key] ? <button type="button" className="btn small ghost" onClick={() => edit({ colors: { ...now.colors, [key]: null } })}>Usar padrão</button> : <small className="muted">Padrão</small>}
              </div>
            ))}
          </div></Card>
          <Card icon="tv" title="Cursor"><div className="card-body apptheme-body">
            <small className="muted">O contorno que mostra o item escolhido com o controle remoto na TV.</small>
            <div className="apptheme-cursors" role="group" aria-label="Cor do cursor">
              <button type="button" aria-pressed={!colors.cursor} className={`is-auto ${colors.cursor ? '' : 'is-on'}`} onClick={() => edit({ colors: { ...now.colors, cursor: null } })}><i style={{ background: colors.accent }} />Igual ao destaque</button>
              {CURSORS.map(([label, hex]) => <button key={hex} type="button" title={label} aria-label={label} aria-pressed={colors.cursor === hex} className={colors.cursor === hex ? 'is-on' : ''} onClick={() => edit({ colors: { ...now.colors, cursor: hex } })}><i style={{ background: hex }} /></button>)}
            </div>
            <div className="apptheme-color">
              <input type="color" aria-label="Cursor" value={(colors.cursor || colors.accent).toLowerCase()} onChange={(e) => edit({ colors: { ...now.colors, cursor: e.target.value.toUpperCase() } })} />
              <span><b>Outra cor</b><small className="muted">Escolha qualquer cor para o cursor</small></span>
            </div>
          </div></Card>
        </div>
      </div>
    </Page>
  );
}
