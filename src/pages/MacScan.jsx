import { useState } from 'react';
import { Icon } from '../icons.jsx';
import { useUi } from '../ui.jsx';
import QrScan from './QrScan.jsx';

/** Botão "Ler QR Code da TV", para ficar embaixo de todo campo que pede o MAC. */
export default function MacScan({ onMac }) {
  const { toast } = useUi();
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" className="btn qr-btn" onClick={() => setOpen(true)}><Icon name="tv" className="icon--sm" />Ler QR Code da TV</button>
    {open && <QrScan onClose={() => setOpen(false)} onMac={(mac) => { setOpen(false); onMac(mac); toast(`MAC lido: ${mac}`); }} />}
  </>;
}
