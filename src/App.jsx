import { useCallback, useEffect, useState } from 'react';
import { api, errMsg, getAuth } from './lib/api.js';
import { PLATFORMS } from './config.js';
import Login from './Login.jsx';
import Cadastro from './Cadastro.jsx';
import { captureInvite, getInviteToken } from './lib/invite.js';
import Shell from './Shell.jsx';
import Painel from './pages/Painel.jsx';
import Dispositivos from './pages/Dispositivos.jsx';
import Clientes from './pages/Clientes.jsx';
import Conta from './pages/Conta.jsx';
import Comprar from './pages/Comprar.jsx';
import Links from './pages/Links.jsx';
import ActivateForm from './pages/ActivateForm.jsx';
import { Faturamento, Tutoriais } from './pages/Outras.jsx';
import Servidores from './pages/Servidores.jsx';
import Codigos from './pages/Codigos.jsx';
import Revendas from './pages/Revendas.jsx';
import Pagamentos from './pages/Pagamentos.jsx';
import Relatorios from './pages/Relatorios.jsx';
import Aparencia from './pages/Aparencia.jsx';
import { useUi } from './ui.jsx';

const KNOWN = ['painel', 'dispositivos', 'clientes', 'revendedores', 'dns', 'codigos', 'pagamentos', 'comprar', 'links', 'tutoriais', 'faturamento', 'conta', 'relatorios', 'problemas', 'aparencia'];
const OLD = { creditos: 'comprar', planos: 'comprar' }; // endereços da versão anterior
captureInvite(); // link de convite (#cadastro?convite=TOKEN): guarda o token e limpa a barra de endereço
const readPage = () => { const p = location.hash.replace(/^#\/?/, '').split('?')[0] || 'painel'; return OLD[p] || p; };

export default function App() {
  const { openDrawer } = useUi();
  const [me, setMe] = useState(undefined); // undefined = carregando; null = sem sessão
  const [msg, setMsg] = useState('');
  const [page, setPage] = useState(readPage());
  const [platforms, setPlatforms] = useState(PLATFORMS);

  const boot = useCallback(async () => {
    if (!getAuth()) { setMe(null); return; }
    try { setMe(await api('/partner/me')); setMsg(''); }
    catch (ex) { setMe(null); setMsg(ex.status === 401 || ex.status === 403 ? '' : errMsg(ex)); }
  }, []);
  useEffect(() => { boot(); }, [boot]);
  useEffect(() => {
    const h = () => { captureInvite(); setPage(readPage()); };
    const lost = () => { if (!getAuth()) { setMe(null); setMsg('Sessão encerrada. Entre novamente.'); } };
    window.addEventListener('hashchange', h); window.addEventListener('auth-changed', lost);
    return () => { window.removeEventListener('hashchange', h); window.removeEventListener('auth-changed', lost); };
  }, []);
  useEffect(() => { if (me && page !== 'cadastro' && !KNOWN.includes(page)) location.replace('#/painel'); }, [me, page]);

  // Cadastro por convite é público: abre mesmo com outra sessão aberta neste navegador.
  if (page === 'cadastro') { const t = getInviteToken(); return <Cadastro key={t} token={t} />; }
  if (me === undefined) return null;
  if (me === null) return <Login message={msg} onDone={boot} />;

  const activate = () => openDrawer({ kicker: 'Ativar dispositivo', title: 'Subir lista na TV', meta: 'Informe o MAC que aparece na TV e envie uma lista M3U ou use o código de parceiro.', body: ({ close }) => <ActivateForm close={close} /> });
  const screens = {
    painel: () => <Painel me={me} onActivate={activate} platforms={platforms} />,
    dispositivos: () => <Dispositivos />, clientes: () => <Clientes />, revendedores: () => <Revendas />, dns: () => <Servidores />, codigos: () => <Codigos />, pagamentos: () => <Pagamentos />,
    comprar: () => <Comprar />, links: () => <Links platforms={platforms} />, tutoriais: () => <Tutoriais />,
    faturamento: () => <Faturamento />, aparencia: () => <Aparencia />,
    relatorios: () => <Relatorios key="v" me={me} />, problemas: () => <Relatorios key="p" me={me} initial="problemas" />, conta: () => <Conta me={me} />,
  };
  return <Shell me={me} page={page} platforms={platforms} setPlatforms={setPlatforms} onLoggedOut={() => { setMe(null); setMsg(''); }}>{screens[page]?.() ?? null}</Shell>;
}
