import { useEffect, useRef, useState } from 'react';
import { rp } from '../api.js';
import { Icon } from '../icons.jsx';
import { parseTvQr } from '../qr.js';

/** Janela da câmera: lê o QR Code da TV e devolve o MAC em onMac. */
export default function QrScan({ onMac, onClose }) {
  const dialog = useRef(null);
  const video = useRef(null);
  const decoder = useRef(null);
  const busy = useRef(false);
  const alive = useRef(true);
  const [error, setError] = useState('');
  const [camera, setCamera] = useState('abrindo');

  const decode = async (source, width, height) => {
    decoder.current ||= (await import('jsqr')).default;
    const scale = Math.min(1, 900 / Math.max(width, height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * scale); canvas.height = Math.round(height * scale);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    return decoder.current(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height)?.data || null;
  };

  const found = async (text) => {
    const qr = parseTvQr(text);
    if (!qr) { setError('Este QR Code não é de uma TV do DeltaTV.'); return false; }
    try {
      const mac = qr.mac || (await rp('/pair/resolve', { method: 'POST', body: { token: qr.token } })).mac;
      if (alive.current) onMac(mac);
      return true;
    } catch (e) { if (alive.current) setError(e.message); return false; }
  };

  useEffect(() => {
    alive.current = true;
    dialog.current.showModal();
    let stream; let timer;
    const tick = async () => {
      const v = video.current;
      let wait = 250;
      try {
        if (v?.videoWidth && !busy.current) {
          const text = await decode(v, v.videoWidth, v.videoHeight);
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
      } catch { if (alive.current) setCamera('indisponivel'); }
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
      const text = await decode(img, img.naturalWidth, img.naturalHeight);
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
            ? <p>Não consegui abrir a câmera. Libere a permissão no navegador ou tire uma foto do QR Code.</p>
            : <><div className="qr-view"><video ref={video} muted playsInline /></div><p>Aponte a câmera para o QR Code na tela da TV.</p></>}
          {error && <p className="error" role="alert">{error}</p>}
        </div>
        <div className="modal-foot">
          <button type="button" className="btn ghost" onClick={onClose}>Cancelar</button>
          <label className="btn"><Icon name="upload" className="icon--sm" />Usar foto<input type="file" accept="image/*" capture="environment" className="qr-file" onChange={photo} /></label>
        </div>
      </div>
    </dialog>
  );
}
