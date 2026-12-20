import { useState } from 'react';
import { STORE_URL } from '../config.js';
import { Icon } from '../icons.jsx';
import { CopyButton, Page } from '../ui.jsx';

/** Loja Delta TV aberta dentro do painel: a revenda navega, baixa e copia o link para o cliente sem sair daqui. */
export default function Store() {
  const [loaded, setLoaded] = useState(false);
  return (
    <Page
      title="Loja de App"
      sub="A Loja Delta TV com todos os aplicativos oficiais. Mande o link da loja para o cliente baixar no aparelho dele."
      actions={<>
        <CopyButton text={STORE_URL} label="Copiar link da loja" done="Link da loja copiado." />
        <a className="btn small" href={STORE_URL} target="_blank" rel="noopener noreferrer"><Icon name="external-link" className="icon--sm" />Abrir em outra aba</a>
      </>}
    >
      <div className="store-frame">
        {!loaded && <div className="store-wait"><span className="spinner" aria-hidden="true" />Carregando a loja…</div>}
        <iframe title="Loja Delta TV" src={STORE_URL} onLoad={() => setLoaded(true)} referrerPolicy="no-referrer" />
      </div>
    </Page>
  );
}
