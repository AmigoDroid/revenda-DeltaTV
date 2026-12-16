import { useCallback, useEffect, useState } from 'react';
import { getSession, logout, rp } from './api.js';
import { date } from './format.js';
import { Login, ResetPassword, Signup } from './pages/Auth.jsx';
import Home from './pages/Home.jsx';
import Devices from './pages/Devices.jsx';
import Clients from './pages/Clients.jsx';
import Codes from './pages/Codes.jsx';
import Resellers from './pages/Resellers.jsx';
import Credits from './pages/Credits.jsx';
import Account from './pages/Account.jsx';
import Disabled from './pages/Disabled.jsx';
import Apps from './pages/Apps.jsx';

/* Para criar uma tela: faça o componente em pages/ e acrescente uma linha aqui. */
const PAGES = [
  { id: 'painel', label: 'Painel', page: Home },
  { id: 'dispositivos', label: 'Dispositivos', page: Devices },
  { id: 'clientes', label: 'Clientes', page: Clients },
  { id: 'codigos', label: 'DNS e códigos', page: Codes },
  { id: 'aplicativos', label: 'Aplicativos', page: Apps },
  { id: 'revendas', label: 'Minhas revendas', page: Resellers, master: true },
  { id: 'creditos', label: 'Créditos', page: Credits, master: true, whenDisabled: true },
  { id: 'conta', label: 'Conta e ajuda', page: Account, whenDisabled: true },
];

function useWindow(event, read) {
  const [value, setValue] = useState(read);
  useEffect(() => {
    const update = () => setValue(read());
    window.addEventListener(event, update);
    return () => window.removeEventListener(event, update);
  }, [event]); // eslint-disable-line react-hooks/exhaustive-deps
  return value;
}

const returning = new URLSearchParams(window.location.search).has('pedido');

export default function App() {
  const hash = useWindow('hashchange', () => window.location.hash);
  const session = useWindow('session', getSession);

  // Volta do pagamento na InfinitePay (?pedido=...&transaction_nsu=...&slug=...): abre Créditos, que confere o pedido.
  if (returning && session && !hash.startsWith('#/creditos')) window.location.hash = '#/creditos';

  // Link do e-mail de redefinição: /redefinir-senha#token=...
  if (window.location.pathname === '/redefinir-senha') return <ResetPassword />;
  // Link de convite: #cadastro?convite=rv_...
  if (hash.startsWith('#cadastro')) return <Signup token={new URLSearchParams(hash.split('?')[1]).get('convite') || ''} />;
  if (!session) return <Login />;
  return <Shell key={session.user.id} route={hash.replace(/^#\/?/, '')} />;
}

function Shell({ route }) {
  const [me, setMe] = useState(null);
  const [error, setError] = useState('');
  const reload = useCallback(async () => {
    try { setMe(await rp('/me')); setError(''); } catch (e) { setError(e.message); }
  }, []);
  // Atualiza ao trocar de tela, ao voltar para a aba e a cada minuto (renovação feita por quem está acima).
  useEffect(() => { reload(); }, [reload, route]);
  useEffect(() => {
    const timer = setInterval(() => { if (!document.hidden) reload(); }, 60000);
    window.addEventListener('focus', reload);
    return () => { clearInterval(timer); window.removeEventListener('focus', reload); };
  }, [reload]);

  if (!me) return (
    <main className="center">
      <div className="card narrow">
        <p>{error || 'Carregando…'}</p>
        {error && <div className="actions"><button type="button" className="btn primary" onClick={reload}>Tentar de novo</button><button type="button" className="btn" onClick={logout}>Sair</button></div>}
      </div>
    </main>
  );

  const disabled = me.state === 'disabled';
  const pages = PAGES.filter((p) => (!p.master || me.role === 'master') && (!disabled || p.whenDisabled));
  const current = pages.find((p) => p.id === route) || (disabled ? null : pages[0]);
  const Current = current?.page || Disabled;
  return (
    <div className="layout">
      <aside>
        <div className="brand"><img src="/favicon.svg" alt="" width="30" height="30" /><strong>Revenda Pro</strong></div>
        <nav aria-label="Menu principal">
          {pages.map((p) => <a key={p.id} href={`#/${p.id}`} className={p === current ? 'active' : ''} aria-current={p === current ? 'page' : undefined}>{p.label}</a>)}
        </nav>
        <div className="who">
          <span>{me.name}<small>{me.role === 'master' ? 'Revenda Master' : 'Revenda'}</small></span>
          <button type="button" className="btn small" onClick={logout}>Sair</button>
        </div>
      </aside>
      <main>
        {me.state === 'grace' && (
          <div className="alert warn" role="alert">
            Seu plano venceu em {date(me.endsAt)}. O painel e os clientes funcionam só até {date(me.accessEndsAt)}.{' '}
            {me.canRenewSelf ? <a href="#/creditos">Renovar agora</a> : `Peça a renovação a ${me.parent?.name || 'quem criou a sua revenda'}.`}
          </div>
        )}
        <Current me={me} reload={reload} />
      </main>
    </div>
  );
}
