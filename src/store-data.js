/** Apps da Loja Delta TV (loja.deltatv.com.br), lidos da API pública `/store/apps`, sem login.
 *  Todo app publicado na loja aparece sozinho em Aplicativos, com o passo a passo do sistema dele. */
import { useEffect, useState } from 'react';
import { publicGet } from './api.js';
import { STORE_URL } from './config.js';

/** Nome de cada sistema da loja (mesma lista do painel admin e da loja). */
export const STORE_LABEL = {
  android: 'Android', androidtv: 'Android TV', firetv: 'Fire TV', linux: 'Linux', windows: 'Windows', macos: 'macOS',
  ios: 'iPhone e iPad', tvos: 'Apple TV', roku: 'Roku', webos: 'LG (webOS)', tizen: 'Samsung (Tizen)', web: 'Web',
};

const fileNameOf = (app, ext) => {
  try {
    const n = decodeURIComponent(new URL(app.downloadUrl).pathname.split('/').pop() || '');
    return n.toLowerCase().endsWith(`.${ext}`) ? n : `arquivo.${ext}`;
  } catch { return `arquivo.${ext}`; }
};

/** Passo a passo de instalação por sistema e tipo de arquivo (o mesmo texto da página do app na loja). */
export function installSteps(app) {
  const ext = (app.fileExt || '').toLowerCase();
  const code = app.downloaderCode;
  switch (app.platform) {
    case 'android': return [
      'Toque em Baixar e espere o download terminar.',
      'Abra o arquivo baixado (na notificação ou na pasta Downloads).',
      'Se o Android pedir, permita “Instalar apps desconhecidos” para o navegador.',
      'Toque em Instalar e depois em Abrir.',
    ];
    case 'androidtv': case 'firetv': return [
      'Na loja da TV, instale o app gratuito “Downloader” (by AFTVnews).',
      code ? `Abra o Downloader e digite o código ${code}.` : 'Abra o Downloader e digite o endereço de download mostrado abaixo.',
      'Quando o download terminar, toque em Instalar. Se a TV pedir, permita “fontes desconhecidas” para o Downloader.',
      'Abra o Delta TV na lista de apps da TV.',
    ];
    case 'linux':
      if (ext === 'deb') return ['Baixe o arquivo .deb no computador.', 'Dê dois cliques nele para abrir a Central de Programas e clique em Instalar.', `Ou, pelo terminal, na pasta do arquivo: sudo apt install ./${fileNameOf(app, 'deb')}`, 'Abra o Delta TV pelo menu de aplicativos e configure o acesso.'];
      if (ext === 'rpm') return ['Baixe o arquivo .rpm no computador.', `Instale pelo terminal: sudo dnf install ./${fileNameOf(app, 'rpm')}`, 'Abra o Delta TV pelo menu de aplicativos e configure o acesso.'];
      if (ext === 'appimage') return ['Baixe o arquivo .AppImage.', 'Clique com o botão direito > Propriedades > Permissões e marque “Permitir executar”.', 'Dê dois cliques para abrir e configure o acesso.'];
      return ['Baixe o arquivo no computador.', 'Extraia e siga as instruções do arquivo LEIA-ME.'];
    case 'windows': return [
      'Baixe o instalador no computador e abra o arquivo.',
      'Se aparecer “O Windows protegeu o computador”, clique em Mais informações e depois em Executar assim mesmo.',
      'Siga o instalador até o fim. O Delta TV fica no menu Iniciar e na área de trabalho.',
      'Abra o Delta TV e configure o acesso com os dados da revenda (o código de ativação aparece na tela).',
    ];
    case 'macos': return [
      ext === 'dmg' ? 'Baixe e abra o arquivo .dmg.' : 'Baixe e abra o instalador.',
      'Arraste o Delta TV para a pasta Aplicativos.',
      'Na primeira vez, clique com o botão direito no app e escolha Abrir (o macOS pede só uma vez).',
    ];
    case 'ios': case 'tvos': return [
      'Baixe o arquivo .ipa.',
      'Instale com uma ferramenta como AltStore ou Sideloadly, no computador.',
      'Em caso de dúvida, fale com o suporte.',
    ];
    case 'roku': return ['Baixe o arquivo .zip.', 'Ative o modo desenvolvedor da Roku e envie o arquivo pelo navegador, no endereço IP da TV.', 'Em caso de dúvida, fale com o suporte.'];
    case 'webos': case 'tizen': return ['Baixe o arquivo.', 'Instale pelo modo desenvolvedor da TV.', 'Em caso de dúvida, fale com o suporte.'];
    case 'web': return ['Abra o endereço no navegador.', 'Entre com os dados da revenda.', 'Dica: adicione à tela inicial para abrir como um app.'];
    default: return ['Baixe o arquivo e abra para instalar.'];
  }
}

/** Página do app na loja (para mandar ao cliente). */
export const storePage = (app) => (app?.slug ? `${STORE_URL}/app/${encodeURIComponent(app.slug)}` : STORE_URL);

export const fmtSize = (n) => (!n ? '' : n >= 1073741824 ? `${(n / 1073741824).toFixed(1).replace('.', ',')} GB`
  : n >= 1048576 ? `${(n / 1048576).toFixed(n >= 100 * 1048576 ? 0 : 1).replace('.', ',')} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

// Uma leitura para o painel todo (Painel e Aplicativos), renovada a cada 2 minutos.
let cache = null;
let pending = null;
function fetchStore() {
  if (cache && Date.now() - cache.at < 120000) return Promise.resolve(cache.apps);
  pending ??= publicGet('/store/apps')
    .then((r) => { cache = { at: Date.now(), apps: Array.isArray(r?.apps) ? r.apps : [] }; return cache.apps; })
    .catch(() => cache?.apps || [])
    .finally(() => { pending = null; });
  return pending;
}

/** Apps publicados na loja. Sem loja no ar, devolve lista vazia (o painel segue com os aparelhos fixos). */
export function useStoreApps() {
  const [apps, setApps] = useState(cache?.apps || []);
  useEffect(() => {
    let alive = true;
    fetchStore().then((a) => { if (alive) setApps(a); });
    return () => { alive = false; };
  }, []);
  return apps;
}
