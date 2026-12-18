import { useEffect, useRef, useState } from 'react';
import { rp } from '../api.js';
import { Icon } from '../icons.jsx';
import { parseTvQr } from '../qr.js';

const SIZES = [700, 450, 1000, 300];

/** Janela da câmera: lê o QR Code da TV e devolve o MAC em onMac. */
export default function QrScan({ onMac, onClose }) {
  const dialog = useRef(null);
  const video = useRef(null);
  const decoder = useRef(null);
  const busy = useRef(false);
  const alive = useRef(true);
  const [error, setError] = useState('');
  const [camera, setCamera] = useState('abrindo');
  const [reason, setReason] = useState('');

  // A foto de uma tela tem pontilhado que atrapalha: reduzir a imagem resolve, por isso há vários tamanhos.
  const decode = async (source, width, height, sizes) => {
    decoder.current ||= (await import('jsqr')).default;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    for (const size of sizes) {
      const scale = Math.min(1, size / Math.max(width, height));
      canvas.width = Math.round(width * scale); canvas.height = Math.round(height * scale);
      ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
      const text = decoder.current(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height)?.data;
      if (text) return text;
    }
    return null;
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
          const text = await decode(v, v.videoWidth, v.videoHeight, [SIZES[frame++ % SIZES.length]]);
          // QR errado ou vencido: espera um pouco antes de tentar de novo.
          if (text && !(await found(text))) wait = 2500;
        }
      } catch { setError('Não foi possível ler a imagem.'); }
      if (alive.current) timer = setTimeout(tick, wait);
    };
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } }, audio: false });
        if (!alive.current) { stream.getTracks().forEach((t) => t.stop()); return; }
        video.current.srcObject = stream;
        await video.current.play();
        setCamera('ligada');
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
      const text = await decode(img, img.naturalWidth, img.naturalHeight, SIZES);
      if (text) await found(text); else setError('Não encontrei o QR Code na foto. Tire outra mais de perto.');
    } catch { setError('Não foi possível ler a foto.'); }
    finally { URL.revokeObjectURL(url); busy.current = false; }
  };

  return (
    <dialog ref={dialog} className="modal qr-modal" onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <div className="modal-card">
        <div className="modal-head"><h2>Ler QR Code da TV</h2></div>
        <div className="modal-body">
          {camera === 'indisponivel'
            ? <p>Não consegui abrir a câmera ({reason}). Libere a permissão da câmera para este site ou escolha uma foto do QR Code.</p>
            : <><div className="qr-view"><video ref={video} muted playsInline /></div><p>Aponte a câmera para o QR Code na tela da TV.</p></>}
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
