import { useCallback, useEffect, useState } from 'react';
import { api, errMsg, getAuth } from './lib/api.js';
import Login from './Login.jsx';
import Shell from './Shell.jsx';
import Painel from './pages/Painel.jsx';
import Dispositivos from './pages/Dispositivos.jsx';
import Clientes from './pages/Clientes.jsx';
import Conta from './pages/Conta.jsx';
import ActivateForm from './pages/ActivateForm.jsx';
import { Creditos, Dns, Faturamento, Revendedores, Soon, Tutoriais } from './pages/Outras.jsx';
import { useUi } from './ui.jsx';

const PAGES = {
  painel: null, dispositivos: () => <Dispositivos />, clientes: () => <Clientes />, revendedores: () => <Revendedores />, dns: () => <Dns />,
  creditos: () => <Creditos />, links: () => <Soon title="Links úteis" />, tutoriais: () => <Tutoriais />, relatorios: () => <Soon title="Relatórios" />,
  faturamento: () => <Faturamento />, conta: null,
};
const readPage = () => location.hash.replace(/^#\/?/, '').split('?')[0] || 'painel';

export default function App() {
  const { openDrawer } = useUi();
  const [me, setMe] = useState(undefined); // undefined = carregando; null = sem sessão
  const [msg, setMsg] = useState('');
  const [page, setPage] = useState(readPage());

  const boot = useCallback(async () => {
    if (!getAuth()) { setMe(null); return; }
    try { setMe(await api('/partner/me')); setMsg(''); }
    catch (ex) { setMe(null); setMsg(ex.status === 401 || ex.status === 403 ? '' : errMsg(ex)); }
  }, []);
  useEffect(() => { boot(); }, [boot]);
  useEffect(() => {
    const h = () => setPage(readPage());
    const lost = () => { if (!getAuth()) { setMe(null); setMsg('Sessão encerrada. Entre novamente.'); } };
    window.addEventListener('hashchange', h); window.addEventListener('auth-changed', lost);
    return () => { window.removeEventListener('hashchange', h); window.removeEventListener('auth-changed', lost); };
  }, []);
  useEffect(() => { if (me && !(page in PAGES)) location.replace('#/painel'); }, [me, page]);

  if (me === undefined) return null;
  if (me === null) return <Login message={msg} onDone={boot} />;

  const activate = () => openDrawer({ kicker: 'Ativar dispositivo', title: 'Ativar TV com licença', meta: 'Informe o MAC que aparece na TV e escolha a duração.', body: ({ close }) => <ActivateForm close={close} /> });
  let content;
  if (page === 'painel') content = <Painel me={me} onActivate={activate} />;
  else if (page === 'conta') content = <Conta me={me} />;
  else content = PAGES[page]?.() ?? null;
  return <Shell me={me} page={page} onLoggedOut={() => { setMe(null); setMsg(''); }}>{content}</Shell>;
}
