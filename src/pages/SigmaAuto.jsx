import { useEffect, useRef, useState } from 'react';
import { Icon } from '../icons.jsx';
import { autoEnter } from '../sigma-auto.js';
import { useUi } from '../ui.jsx';

/** Ao abrir o Revenda Pro, entra sozinho no Sigma cadastrado. O aviso fica no canto, com a verificação do Sigma à vista enquanto ela roda. */
export default function SigmaAuto({ panels, opened }) {
  const { toast } = useUi(); const box = useRef(null); const [busy, setBusy] = useState(false);
  const list = panels.map((p) => p.id).join();
  useEffect(() => {
    if (!list) return undefined; // trocar de tela no meio não cancela o login: o aviso some quando ele termina
    const go = () => autoEnter(panels, { opened, box: () => { setBusy(true); return box.current; } })
      .then((p) => { if (p) toast(`Conectado ao painel ${p.name}.`); }, (e) => toast(`Não entrei sozinho no Sigma: ${e.message}`, 'bad'))
      .finally(() => setBusy(false));
    go(); window.addEventListener('sigma-direct', go); // a sessão venceu com o Revenda Pro aberto: entra de novo
    return () => { window.removeEventListener('sigma-direct', go); };
  }, [list, opened]); // eslint-disable-line react-hooks/exhaustive-deps
  return <div className="sg-auto" role="status" hidden={!busy}><span><Icon name="refresh-cw" className="icon--sm" />Entrando no Sigma…</span><div ref={box} className="sb-cap" /></div>;
}
