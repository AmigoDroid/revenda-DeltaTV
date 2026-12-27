import { useEffect, useRef, useState } from 'react';
import { autoState, enterPanel, lastRefusal } from '../sigma-auto.js';
import { savedLink } from '../sigma-direct.js';
import { Callout, Card, Field } from '../ui.jsx';

/** O Revenda Pro entra sozinho ao abrir (sigma-auto.js); aqui a pessoa acompanha, ou entra num toque se ele não conseguiu. Código e verificação aparecem se o Sigma pedir. */
export default function SigmaEnter({ panel, queue = 0, again = false, onDone }) {
  const other = savedLink(); const swaps = !!other?.token && other.panelId !== panel.id; // só um Sigma conectado por navegador
  const [auto, setAuto] = useState(autoState); const [mine, setMine] = useState(false); const [code, setCode] = useState(''); const capBox = useRef(null);
  useEffect(() => { const up = () => setAuto(autoState()); window.addEventListener('sigma-auto', up); up(); return () => window.removeEventListener('sigma-auto', up); }, []);
  const here = auto.panelId === panel.id; const busy = mine || auto.busy; const error = busy ? '' : (here && auto.error) || lastRefusal(panel.id); const ask = here && auto.code2fa;
  const go = async (e) => {
    e.preventDefault(); setMine(true);
    try { await enterPanel(panel.id, { code: ask ? code : '', capBox: capBox.current }); await onDone(); } catch { /* o motivo aparece embaixo */ } finally { setMine(false); }
  };
  return (
    <Card icon="monitor" title={again ? 'Entrar no Sigma de novo' : 'Entrar no Sigma'}>
      <form className="sb-form" onSubmit={go} autoComplete="off">
        <p>{panel.host} · <b className="mono">{panel.username}</b></p>
        {queue > 0 && <Callout icon="hourglass">{queue === 1 ? 'Há 1 cliente que pagou esperando' : `Há ${queue} clientes que pagaram esperando`} a renovação. Ao entrar, {queue === 1 ? 'ele é renovado' : 'eles são renovados'}.</Callout>}
        {here && auto.other && !busy && <Callout icon="info">O Sigma já está ligado em outro aparelho ({auto.other}). Entrar aqui desliga o de lá.</Callout>}
        {swaps && <Callout icon="info">Você está em outro Sigma neste navegador. Entrar neste sai do outro.</Callout>}
        {ask && <Field label="Código em duas etapas" icon="shield-check"><input value={code} onChange={(e) => setCode(e.target.value)} required inputMode="numeric" autoComplete="one-time-code" maxLength={12} /></Field>}
        <div ref={capBox} className="sb-cap" aria-live="polite" />
        {error && <p className="error" role="alert">{error}</p>}
        <div className="btn-row"><button className="btn primary" disabled={busy}>{busy ? 'Entrando…' : queue > 0 ? 'Entrar e renovar quem pagou' : 'Entrar'}</button></div>
        <p className="muted">Usa a internet deste navegador. A sessão dura enquanto o Revenda Pro estiver aberto.</p>
      </form>
    </Card>
  );
}
