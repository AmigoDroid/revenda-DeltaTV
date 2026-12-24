import { useEffect, useRef, useState } from 'react';
import { rp } from '../api.js';
import { Icon } from '../icons.jsx';
import { parseTvQr } from '../qr.js';

// Cada tentativa: parte central da imagem (crop) e largura final. QR pequeno precisa de recorte no centro sem encolher.
const TRIES = [
  { crop: 1, size: 1000 }, { crop: 0.55, size: 700 }, { crop: 1, size: 700 }, { crop: 0.35, size: 600 },
  { crop: 0.7, size: 900 }, { crop: 1, size: 450 }, { crop: 0.45, size: 800 }, { crop: 1, size: 300 },
];

/** Janela da câmera: lê o QR Code da TV e devolve o MAC em onMac. */
export default function QrScan({ onMac, onClose }) {
  const dialog = useRef(null);
  const video = useRef(null);
  const decoder = useRef(null);
  const native = useRef(undefined);
  const track = useRef(null);
  const busy = useRef(false);
  const alive = useRef(true);
  const [error, setError] = useState('');
  const [camera, setCamera] = useState('abrindo');
  const [reason, setReason] = useState('');
  const [zoom, setZoom] = useState(null); // { min, max, step, value } quando a câmera permite zoom

  // A foto de uma tela tem pontilhado que atrapalha: reduzir a imagem resolve, por isso há vários tamanhos.
  // Para QR pequeno, recorta o centro (sem encolher) e amplia: assim ele ocupa mais pixels. Usa o leitor nativo quando existe.
  const decode = async (source, width, height, tries) => {
    if (native.current === undefined) {
      try { native.current = 'BarcodeDetector' in window ? new window.BarcodeDetector({ formats: ['qr_code'] }) : null; } catch { native.current = null; }
    }
    if (native.current) {
      try { const r = await native.current.detect(source); if (r[0]?.rawValue) return r[0].rawValue; } catch { /* usa o leitor em JavaScript */ }
    }
    decoder.current ||= (await import('jsqr')).default;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    for (const { crop, size } of tries) {
      const sw = Math.round(width * crop); const sh = Math.round(height * crop);
      const sx = Math.round((width - sw) / 2); const sy = Math.round((height - sh) / 2);
      const scale = size / Math.max(sw, sh);
      canvas.width = Math.round(sw * scale); canvas.height = Math.round(sh * scale);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(source, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
      const text = decoder.current(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height)?.data;
      if (text) return text;
    }
    return null;
  };

  // Toque no vídeo: pede um novo foco (single-shot e volta ao contínuo), onde o navegador permitir.
  const refocus = async () => {
    const t = track.current;
    const modes = t?.getCapabilities?.().focusMode ?? [];
    try {
      if (modes.includes('single-shot')) { await t.applyConstraints({ advanced: [{ focusMode: 'single-shot' }] }); await new Promise((r) => setTimeout(r, 900)); }
      if (modes.includes('continuous')) await t.applyConstraints({ advanced: [{ focusMode: 'continuous' }] });
    } catch { /* sem controle de foco */ }
  };

  const applyZoom = (value) => {
    setZoom((z) => z && { ...z, value });
    track.current?.applyConstraints({ advanced: [{ zoom: value }] }).catch(() => {});
  };

  const found = async (text) => {
    const qr = parseTvQr(text);
    if (!qr) { setError('Este QR Code não é de uma TV do DeltaTV.'); return false; }
    try { navigator.vibrate?.(60); } catch { /* sem vibração neste aparelho */ }
    try {
      const mac = qr.mac || (await rp('/pair/resolve', { method: 'POST', body: { token: qr.token } })).mac;
      if (alive.current) onMac(mac);
      return true;
    } catch (e) { if (alive.current) setError(e.message); return false; }
  };

  useEffect(() => {
    alive.current = true;
    dialog.current.showModal();
    let stream; let timer; let frame = 0;
    const tick = async () => {
      const v = video.current;
      let wait = 250;
      try {
        if (v?.videoWidth && !busy.current) {
          const text = await decode(v, v.videoWidth, v.videoHeight, [TRIES[frame++ % TRIES.length]]);
          // QR errado ou vencido: espera um pouco antes de tentar de novo.
          if (text && !(await found(text))) wait = 2500;
        }
      } catch { setError('Não foi possível ler a imagem.'); }
      if (alive.current) timer = setTimeout(tick, wait);
    };
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
        if (!alive.current) { stream.getTracks().forEach((t) => t.stop()); return; }
        video.current.srcObject = stream;
        await video.current.play();
        setCamera('ligada');
        // Foco contínuo e, se o celular deixar, controle de zoom (QR pequeno ou longe).
        const [t] = stream.getVideoTracks();
        track.current = t;
        try {
          const cap = t.getCapabilities?.() ?? {};
          const adv = [];
          if (cap.focusMode?.includes('continuous')) adv.push({ focusMode: 'continuous' });
          if (adv.length) await t.applyConstraints({ advanced: adv });
          if (cap.zoom && cap.zoom.max > cap.zoom.min) setZoom({ min: cap.zoom.min, max: cap.zoom.max, step: cap.zoom.step || 0.1, value: t.getSettings?.().zoom ?? cap.zoom.min });
        } catch { /* sem controle de foco/zoom neste aparelho */ }
        tick();
      } catch (e) { if (alive.current) { setReason(e?.name || 'sem suporte'); setCamera('indisponivel'); } }
    })();
    return () => { alive.current = false; clearTimeout(timer); stream?.getTracks().forEach((t) => t.stop()); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const photo = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(''); busy.current = true;
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const text = await decode(img, img.naturalWidth, img.naturalHeight, TRIES);
      if (text) await found(text); else setError('Não encontrei o QR Code na foto. Tire outra mais de perto.');
    } catch { setError('Não foi possível ler a foto.'); }
    finally { URL.revokeObjectURL(url); busy.current = false; }
  };

  return (
    <dialog ref={dialog} className="modal qr-modal" onCancel={(e) => { if (e.target !== e.currentTarget) return; /* desistiu só da foto */ e.preventDefault(); onClose(); }}>
      <div className="modal-card">
        <div className="modal-head"><h2>Ler QR Code da TV</h2></div>
        <div className="modal-body">
          {camera === 'indisponivel'
            ? <p>Não consegui abrir a câmera ({reason}). Libere a permissão da câmera para este site ou escolha uma foto do QR Code.</p>
            : <><div className="qr-view"><video ref={video} muted playsInline onClick={refocus} /></div>
              {zoom && (
                <label className="qr-zoom">Zoom
                  <input type="range" min={zoom.min} max={zoom.max} step={zoom.step} value={zoom.value} onChange={(e) => applyZoom(Number(e.target.value))} />
                </label>
              )}
              <p>Aponte a câmera para o QR Code na tela da TV. Se for pequeno, chegue mais perto ou use o zoom; toque no vídeo para focar.</p></>}
          {error && <p className="error" role="alert">{error}</p>}
        </div>
        <div className="modal-foot">
          <button type="button" className="btn ghost" onClick={onClose}>Cancelar</button>
          <label className="btn"><Icon name="upload" className="icon--sm" />Foto da galeria<input type="file" accept="image/*" className="qr-file" onChange={photo} /></label>
        </div>
      </div>
    </dialog>
  );
}
