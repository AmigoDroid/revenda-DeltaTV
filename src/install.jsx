/** Instalar o painel no celular como aplicativo. */
import { useEffect, useRef, useState } from 'react';
import { Icon } from './icons.jsx';

let deferred = null; // o navegador avisa uma vez só, por isso é guardado assim que o painel carrega
const listeners = new Set();
const notify = () => listeners.forEach((fn) => fn());
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; notify(); });
window.addEventListener('appinstalled', () => { deferred = null; notify(); });

const standalone = () => window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isPhone = () => window.matchMedia('(pointer: coarse)').matches;

export function InstallButton({ className = 'btn' }) {
  const [, refresh] = useState(0);
  const [help, setHelp] = useState(false);
  const dialog = useRef(null);
  useEffect(() => { const fn = () => refresh((n) => n + 1); listeners.add(fn); return () => listeners.delete(fn); }, []);
  useEffect(() => { if (help) dialog.current?.showModal(); }, [help]);

  if (standalone() || (!deferred && !isPhone())) return null; // já instalado, ou computador sem essa opção

  const install = async () => {
    if (!deferred) return setHelp(true);
    const event = deferred;
    deferred = null;
    await event.prompt();
    notify();
    return undefined;
  };

  return (
    <>
      <button type="button" className={className} onClick={install}><Icon name="download" className="icon--sm" />Instalar no celular</button>
      {help && (
        <dialog ref={dialog} className="modal install-dialog" onClose={() => setHelp(false)}>
          <div className="modal-head"><h2>Instalar no celular</h2></div>
          <div className="modal-body">
            {isIos() ? (
              <ol>
                <li>Abra este endereço no <b>Safari</b>.</li>
                <li>Toque em <b>Compartilhar</b> (o quadrado com a seta para cima).</li>
                <li>Escolha <b>Adicionar à Tela de Início</b> e confirme.</li>
              </ol>
            ) : (
              <ol>
                <li>Abra este endereço no <b>Chrome</b> (não dentro do WhatsApp ou Instagram).</li>
                <li>Toque no menu <b>⋮</b>.</li>
                <li>Escolha <b>Instalar app</b> ou <b>Adicionar à tela inicial</b>.</li>
              </ol>
            )}
          </div>
          <div className="modal-foot"><button type="button" className="btn primary" onClick={() => dialog.current?.close()}>Entendi</button></div>
        </dialog>
      )}
    </>
  );
}
