import { useCallback, useEffect, useState } from 'react';
import { startRealtime } from './realtime.js';
import { getSession, logout, rp } from './api.js';
import { date } from './format.js';
import { Login, ResetPassword, Signup } from './pages/Auth.jsx';
import Home from './pages/Home.jsx';
import Clients from './pages/Clients.jsx';
import { PanelClientsPage } from './pages/PanelClients.jsx';
import Dns from './pages/Dns.jsx';
import WhatsApp from './pages/WhatsApp.jsx';
import Banners from './pages/Banners.jsx';
import Broadcast from './pages/Broadcast.jsx';
import Resellers from './pages/Resellers.jsx';
import Credits from './pages/Credits.jsx';
import Account from './pages/Account.jsx';
import Vencimentos from './pages/Vencimentos.jsx';
import Panels from './pages/Panels.jsx';
import SigmaBrowser from './pages/SigmaBrowser.jsx';
import Disabled from './pages/Disabled.jsx';
import Apps from './pages/Apps.jsx';
import AppTheme from './pages/AppTheme.jsx';
import Store from './pages/Store.jsx';
import Receiving from './pages/Receiving.jsx';
import Tutorials from './pages/Tutorials.jsx';
import Support from './pages/Support.jsx';
import { BetaExample, useFeatures } from './features.jsx';
import { startDirect } from './sigma-direct.js';
import SigmaAuto from './pages/SigmaAuto.jsx';
import Shell from './Shell.jsx';
import { useChatAlerts } from './chatAlerts.js';
import { Callout } from './ui.jsx';
import { useUpdate } from './update.js';

/* Para criar uma tela: faça o componente em pages/ e acrescente uma linha aqui. */
const PAGES = [
  { id: 'painel', icon: 'layout-dashboard', label: 'Painel', page: Home },
  { id: 'clientes', icon: 'users', label: 'Clientes e TVs', page: Clients },
  { id: 'paineis', icon: 'layers', label: 'Painéis', page: Panels }, // no menu, a lista dos painéis cadastrados fica embaixo
  { id: 'clientes-painel', icon: 'layers', label: 'Clientes do painel', page: PanelClientsPage, hidden: true }, // cada painel tem o próprio item, dentro de Painéis
  { id: 'sigma-navegador', icon: 'monitor', label: 'Sigma no navegador', page: SigmaBrowser, hidden: true }, // aberta pelo botão em Painéis
  { id: 'vencimentos', icon: 'calendar', label: 'Vencimentos', page: Vencimentos, hidden: true }, // aberta pelo sino e por Clientes e TVs
  { id: 'revendas', icon: 'briefcase', label: 'Minhas revendas', page: Resellers, network: true },
  { id: 'codigos', icon: 'server', label: 'DNS e códigos', page: Dns },
  { id: 'whatsapp', icon: 'phone', label: 'WhatsApp', page: WhatsApp },
  { id: 'comunicado', icon: 'megaphone', label: 'Comunicado', page: Broadcast },
  { id: 'banners', icon: 'image', label: 'Gerador de banner', page: Banners, feature: 'gerador-banner' },
  { id: 'creditos', icon: 'shopping-cart', label: 'Créditos', resellerLabel: 'Renovar painel', page: Credits, whenDisabled: true },
  { id: 'recebimentos', icon: 'wallet', label: 'Recebimentos', page: Receiving },
  { id: 'aplicativos', icon: 'link', label: 'Aplicativos', page: Apps },
  { id: 'personalizar', icon: 'palette', label: 'Personalizar Sistema', page: AppTheme },
  { id: 'loja', icon: 'package', label: 'Loja de App', page: Store },
  { id: 'tutoriais', icon: 'list-video', label: 'Tutoriais', page: Tutorials },
  { id: 'suporte', icon: 'message-circle', label: 'Suporte', page: Support, whenDisabled: true },
  { id: 'conta', icon: 'settings', label: 'Configurações', page: Account, whenDisabled: true, hidden: true }, // botão no rodapé do menu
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

// Lido a cada vez: Créditos limpa o endereço depois de conferir o pedido. Guardado uma vez só, prendia a pessoa nessa tela.
const returning = () => new URLSearchParams(window.location.search).has('pedido');

export default function App() {
  const address = useWindow('hashchange', () => window.location.hash);
  const session = useWindow('session', getSession);

  // Volta do pagamento na InfinitePay (?pedido=...&transaction_nsu=...&slug=...): abre Créditos, que confere o pedido.
  // A tela muda já neste desenho; o endereço acompanha logo depois.
  const toOrder = returning() && !!session && !address.startsWith('#/creditos');
  const hash = toOrder ? '#/creditos' : address;
  useEffect(() => { if (toOrder) window.location.hash = '#/creditos'; }, [toOrder]);

  // Link do e-mail de redefinição: /redefinir-senha#token=...
  if (window.location.pathname === '/redefinir-senha') return <ResetPassword />;
  // Link de convite: #cadastro?convite=rv_...
  if (hash.startsWith('#cadastro')) return <Signup token={new URLSearchParams(hash.split('?')[1]).get('convite') || ''} />;
  if (!session) return <Login />;
  return <Panel key={session.user.id} route={hash.replace(/^#\/?/, '').replace(/^dispositivos/, 'clientes').replace(/^saude-dns/, 'codigos/saude').replace(/^codigos\/novo-painel/, 'paineis/novo-painel')} />;
}

function Panel({ route }) {
  const [me, setMe] = useState(null);
  const chat = useChatAlerts(me);
  const newVersion = useUpdate();
  useFeatures(me?.features);
  const [error, setError] = useState('');
  const reload = useCallback(async () => {
    try { setMe(await rp('/me')); setError(''); } catch (e) { setError(e.message); }
  }, []);
  // Atualiza ao trocar de tela, ao voltar para a aba e a cada minuto (renovação feita por quem está acima).
  useEffect(() => { reload(); }, [reload, route]);
  // tempo real (WebSocket): TVs ligando/desligando e mudanças feitas em outro lugar aparecem na hora
  useEffect(() => startRealtime(), []);
  useEffect(() => {
    const timer = setInterval(() => { if (!document.hidden) reload(); }, 60000);
    window.addEventListener('focus', reload);
    window.addEventListener('data-changed', reload); // ativação feita pela gaveta
    return () => { clearInterval(timer); window.removeEventListener('focus', reload); window.removeEventListener('data-changed', reload); };
  }, [reload]);

  // Os painéis IPTV ficam no menu lateral. Confere de novo ao salvar/remover e ao entrar ou sair de Painéis e de DNS e códigos.
  const [panels, setPanels] = useState([]);
  const inDns = /^(codigos|paineis)/.exec(route)?.[0] || '';
  const live = !!me && me.state !== 'disabled'; const hasSigma = !!me?.features?.includes('integracao-sigma');
  useEffect(() => { if (live) startDirect(); }, [live]); // Sigma conectado aqui: segue atendendo em qualquer tela
  useEffect(() => {
    if (!live) return undefined;
    let on = true;
    const check = () => Promise.all([rp('/panels'), hasSigma ? rp('/panels/integracao-sigma').catch(() => null) : null]).then(([r, s]) => {
      if (on) setPanels([...r.panels, ...(s?.panels || []).map((p) => ({ id: p.id, name: p.name, label: `Sigma · ${p.host || ''}`, type: 'sigma', host: p.host, page: 'sigma-navegador', active: p.status === 'ativo' }))]);
    }, () => {});
    check(); window.addEventListener('panel-config', check);
    return () => { on = false; window.removeEventListener('panel-config', check); };
  }, [live, inDns, hasSigma]);

  if (!me) return (
    <main className="login">
      <div className="login-side" style={{ minHeight: '100vh' }}>
        <div className="card login-card">
          <p>{error || 'Carregando…'}</p>
          {error && <div className="btn-row"><button type="button" className="btn primary" onClick={reload}>Tentar de novo</button><button type="button" className="btn" onClick={logout}>Sair</button></div>}
        </div>
      </div>
    </main>
  );

  const disabled = me.state === 'disabled';
  const pages = PAGES.filter((p) => (!p.feature || me.features?.includes(p.feature)) && (!p.network || me.canBuyCredits || me.canCreateResellers) && (!disabled || p.whenDisabled))
    .map((p) => (!me.canBuyCredits && p.resellerLabel ? { ...p, label: p.resellerLabel } : p));
  const [section, subRoute] = route.split('/');
  const current = pages.find((p) => p.id === section) || (disabled ? null : pages[0]);
  const Current = current?.page || Disabled;
  return (
    <Shell me={me} nav={pages} route={current?.id || ''} sub={subRoute} panels={disabled ? null : panels} badges={{ suporte: chat.total }}>
      {newVersion && (
        <div className="page" style={{ marginBottom: 18 }}>
          <Callout icon="refresh-cw">
            O painel foi atualizado e tem novidades. <button type="button" className="btn small primary" onClick={() => window.location.reload()}>Atualizar agora</button>
          </Callout>
        </div>
      )}
      {me.state === 'grace' && (
        <div className="page" style={{ marginBottom: 18 }}>
          <Callout tone="danger" icon="circle-alert">
            Seu plano venceu em {date(me.endsAt)}. O painel e os clientes funcionam só até {date(me.accessEndsAt)}.{' '}
            {me.canRenewSelf ? <a href="#/creditos"><b>Renovar agora</b></a> : `Peça a renovação a ${me.parent?.name || 'quem criou a sua revenda'}.`}
          </Callout>
        </div>
      )}
      {!disabled && <SigmaAuto panels={panels.filter((p) => p.page === 'sigma-navegador' && p.active)} opened={current?.id === 'sigma-navegador' ? subRoute : ''} />}
      <BetaExample />
      <Current me={me} reload={reload} sub={subRoute} chat={chat} />
    </Shell>
  );
}
