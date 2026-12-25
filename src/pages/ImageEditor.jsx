import { useCallback, useEffect, useRef, useState } from 'react';
import { FORMATS, clampImage, drawThemeImage, exportThemeImage, fitZoom, loadThemeImage } from '../theme-image.js';
import { Icon } from '../icons.jsx';

const MAX_ZOOM = 6;

/**
 * Ajusta a imagem para o tamanho certo do app. Abre já encaixada; quem quiser arrasta e muda o zoom.
 * A prévia usa o mesmo desenho do arquivo final, então o que aparece aqui é exatamente o que vai para a TV.
 */
export default function ImageEditor({ kind, src, onUse, onClose }) {
  const dialog = useRef(null), canvas = useRef(null), drag = useRef(null);
  const [image, setImage] = useState(null);
  const [format, setFormat] = useState(null);
  const [view, setView] = useState({ zoom: 1, x: 0, y: 0 }); // zoom 1 = imagem inteira; x e y = deslocamento, em pixels do arquivo final
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const options = FORMATS[kind];

  const start = useCallback((img, f) => { setFormat(f); setView({ zoom: fitZoom(img, f, kind === 'background'), x: 0, y: 0 }); }, [kind]);
  useEffect(() => { dialog.current.showModal(); }, []);
  useEffect(() => {
    let on = true;
    loadThemeImage(src, kind).then((img) => {
      if (!on) return;
      setImage(img);
      start(img, options.length > 1 && img.width <= img.height * 1.6 ? options[1] : options[0]);
    }, (e) => { if (on) setError(e.message); });
    return () => { on = false; };
  }, [src, kind, options, start]);
  useEffect(() => { if (image && format) drawThemeImage(canvas.current, image, format, view, kind); }, [image, format, view, kind]);

  const change = (fn) => setView((v) => clampImage(image, format, { ...v, ...fn(v) }));
  const zoomTo = (zoom) => change((v) => { const z = Math.min(MAX_ZOOM, Math.max(1, zoom)); return { zoom: z, x: v.x * z / v.zoom, y: v.y * z / v.zoom }; });
  const scale = () => format.w / canvas.current.getBoundingClientRect().width;
  const down = (e) => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { id: e.pointerId, px: e.clientX, py: e.clientY, x: view.x, y: view.y }; };
  const move = (e) => { const d = drag.current; if (d?.id === e.pointerId) { const k = scale(); change(() => ({ x: d.x + (e.clientX - d.px) * k, y: d.y + (e.clientY - d.py) * k })); } };
  const up = () => { drag.current = null; };
  const keys = (e) => {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (step) { e.preventDefault(); change((v) => ({ x: v.x + step[0] * format.w / 60, y: v.y + step[1] * format.h / 60 })); }
  };

  const use = async () => {
    setBusy(true); setError('');
    try { await onUse(await exportThemeImage(image, format, view, kind)); } catch (e) { setError(e.message); setBusy(false); }
  };
  const ready = image && format;
  const contain = ready && Math.min(format.w / image.width, format.h / image.height);
  const stretched = ready && contain * view.zoom > 1.5; // cada pixel da imagem vira mais de 1,5 na TV
  return (
    <dialog ref={dialog} className="modal modal--editor" aria-label="Ajustar imagem" onCancel={(e) => { e.preventDefault(); if (!busy) onClose(); }}>
      <div className="modal-card">
        <div className="modal-head"><h2>{kind === 'logo' ? 'Ajustar a logo' : 'Ajustar o banner'}</h2></div>
        <div className="modal-body imgedit">
          <p className="muted">A imagem já foi encaixada no tamanho certo. Se quiser, arraste para mover e use o zoom.</p>
          {ready && options.length > 1 && (
            <div className="btn-row" role="group" aria-label="Formato da logo">
              {options.map((f) => <button key={f.id} type="button" aria-pressed={f === format} className={`btn small ${f === format ? 'primary' : ''}`} onClick={() => start(image, f)}>{f.label}</button>)}
            </div>)}
          {ready ? (
            <canvas ref={canvas} width={format.w} height={format.h} className={`imgedit-frame is-${kind} is-${format.id}`} style={{ aspectRatio: `${format.w} / ${format.h}` }} tabIndex={0} role="img"
              aria-label="Área que vai aparecer no app. Use as setas para mover." onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={keys} />
          ) : !error && <p className="muted">Abrindo a imagem…</p>}
          {ready && <>
            <label className="apptheme-range"><span>Zoom<output>{Math.round(view.zoom * 100)}%</output></span>
              <input type="range" min={100} max={MAX_ZOOM * 100} value={Math.round(view.zoom * 100)} onChange={(e) => zoomTo(Number(e.target.value) / 100)} /></label>
            <div className="btn-row">
              <button type="button" className="btn small" onClick={() => setView({ zoom: fitZoom(image, format, true), x: 0, y: 0 })}>Preencher tudo</button>
              <button type="button" className="btn small" onClick={() => setView({ zoom: 1, x: 0, y: 0 })}>Mostrar inteira</button>
              <button type="button" className="btn small ghost" onClick={() => change(() => ({ x: 0, y: 0 }))}>Centralizar</button>
            </div>
            <small className={`apptheme-note is-${stretched ? 'warn' : 'ok'}`}>{stretched ? 'A imagem é pequena para este zoom: pode ficar borrada na TV. Diminua o zoom ou use uma imagem maior.' : `Vai para o app em ${format.w} × ${format.h} pixels, o tamanho certo para a TV.`}</small>
          </>}
          {error && <p className="error" role="alert">{error}</p>}
        </div>
        <div className="modal-foot">
          <button type="button" className="btn ghost" disabled={busy} onClick={onClose}>Cancelar</button>
          <button type="button" className="btn primary" disabled={busy || !ready} onClick={use}><Icon name="check" className="icon--sm" />{busy ? 'Enviando…' : 'Usar imagem'}</button>
        </div>
      </div>
    </dialog>
  );
}
