import { useRef, useState } from 'react';
import { rp } from '../api.js';
import { connectDirect, savedLink } from '../sigma-direct.js';
import { Callout, Card, Field } from '../ui.jsx';

const AT = '/panels/navegador';

/** O acesso já está salvo no painel, então é um toque. Uma tentativa por clique; código e verificação aparecem se o Sigma pedir. */
export default function SigmaEnter({ panel, queue = 0, again = false, onDone }) {
  const other = savedLink(); const swaps = !!other?.token && other.panelId !== panel.id; // só um Sigma conectado por navegador
  const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [ask, setAsk] = useState(false); const [code, setCode] = useState(''); const capBox = useRef(null);
  const go = async (e) => {
    e.preventDefault(); setBusy(true); setError('');
    try {
      const a = await rp(`/panels/integracao-sigma/paineis/${panel.id}/acesso`, { method: 'POST' });
      await connectDirect({ address: a.url, username: a.username, password: a.password, code: ask ? code : '', panelId: panel.id }, () => rp(`${AT}/codigo`, { method: 'POST' }), capBox.current);
      await onDone();
    } catch (ex) { setError(ex.message); if (ex.code2fa) setAsk(true); setBusy(false); }
  };
  return (
    <Card icon="monitor" title={again ? 'Entrar no Sigma de novo' : 'Entrar no Sigma'}>
      <form className="sb-form" onSubmit={go} autoComplete="off">
        <p>{panel.host} · <b className="mono">{panel.username}</b></p>
        {queue > 0 && <Callout icon="hourglass">{queue === 1 ? 'Há 1 cliente que pagou esperando' : `Há ${queue} clientes que pagaram esperando`} a renovação. Ao entrar, {queue === 1 ? 'ele é renovado' : 'eles são renovados'}.</Callout>}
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
