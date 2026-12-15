import { useCallback, useEffect, useState } from 'react';
import { api, errMsg, getAuth } from './lib/api.js';
import { PLATFORMS } from './config.js';
import Login, { PublicForm, readPublicLink } from './Login.jsx';
import Shell from './Shell.jsx';
import Painel from './pages/Painel.jsx';
import Dispositivos from './pages/Dispositivos.jsx';
import Clientes from './pages/Clientes.jsx';
import Conta from './pages/Conta.jsx';
import Planos from './pages/Planos.jsx';
import Comprar from './pages/Comprar.jsx';
import Links from './pages/Links.jsx';
import Dns from './pages/Dns.jsx';
import Codigos from './pages/Codigos.jsx';
import Revendedores from './pages/Revendedores.jsx';
import ActivateForm from './pages/ActivateForm.jsx';
import { Faturamento, Tutoriais } from './pages/Outras.jsx';
import { useUi } from './ui.jsx';

const KNOWN = ['painel', 'dispositivos', 'clientes', 'revendedores', 'dns', 'codigos', 'planos', 'comprar', 'links', 'tutoriais', 'faturamento', 'conta'];
const OLD = { creditos: 'comprar', relatorios: 'painel' }; // endereços da versão anterior
const readPage = () => { const p = location.hash.replace(/^#\/?/, '').split('?')[0] || 'painel'; return OLD[p] || p; };

export default function App() {
  const { openDrawer } = useUi();
  const [me, setMe] = useState(undefined); // undefined = carregando; null = sem sessão
  const [msg, setMsg] = useState('');
  const [page, setPage] = useState(readPage());
  const [link, setLink] = useState(readPublicLink);

  const boot = useCallback(async () => {
    if (!getAuth()) { setMe(null); return; }
    try { const p = await api('/partner/me'); setMe({ ...p, email: getAuth()?.user?.email }); setMsg(''); }
    catch (ex) { setMe(null); setMsg(ex.status === 401 || ex.status === 403 ? '' : errMsg(ex)); }
  }, []);
  useEffect(() => { boot(); }, [boot]);
  useEffect(() => {
    const h = () => setPage(readPage());
    const lost = () => { if (!getAuth()) { setMe(null); setMsg('Sessão encerrada. Entre novamente.'); } };
    window.addEventListener('hashchange', h); window.addEventListener('auth-changed', lost);
    return () => { window.removeEventListener('hashchange', h); window.removeEventListener('auth-changed', lost); };
  }, []);
  useEffect(() => { if (me && !KNOWN.includes(page)) location.replace('#/painel'); }, [me, page]);

  if (link) return <PublicForm link={link} onClose={() => { history.replaceState(null, '', '/'); setLink(null); setPage(readPage()); }} />;
  if (me === undefined) return null;
  if (me === null) return <Login message={msg} onDone={boot} />;

  const activate = () => openDrawer({ kicker: 'Ativar dispositivo', title: 'Ativar TV com licença', meta: 'Informe o MAC que aparece na TV e escolha a duração.', body: ({ close }) => <ActivateForm close={close} /> });
  const screens = {
    painel: () => <Painel me={me} onActivate={activate} platforms={PLATFORMS} />,
    dispositivos: () => <Dispositivos />, clientes: () => <Clientes />, revendedores: () => <Revendedores />, dns: () => <Dns />,
    codigos: () => <Codigos me={me} />,
    planos: () => <Planos />, comprar: () => <Comprar />, links: () => <Links platforms={PLATFORMS} />, tutoriais: () => <Tutoriais />,
    faturamento: () => <Faturamento />, conta: () => <Conta me={me} />,
  };
  return <Shell me={me} page={page} platforms={PLATFORMS} onLoggedOut={() => { setMe(null); setMsg(''); }}>{screens[page]?.() ?? null}</Shell>;
}
