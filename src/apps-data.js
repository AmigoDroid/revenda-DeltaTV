import { installSteps, STORE_LABEL } from './store-data.js';

/** Guias de instalação do DeltaTV (mesmo conteúdo da central de aplicativos do painel do parceiro).
 *  Os links e códigos vêm do catálogo publicado pelo admin (/app-downloads). */
export const MSX_HOST = 'x.deltatv.com.br';
export const ROKU_STORE = 'https://channelstore.roku.com/pt-br/browse?locale=pt-br';

const MSX_STEPS = [
  'Instale o Media Station X na loja da TV.',
  'Abra Settings > Start Parameter > Setup.',
  `Digite: ${MSX_HOST}`,
  'Ative o cadeado HTTPS e confirme.',
  'Abra TV DELTA TV e entre com o login e senha do serviço ou com o MAC cadastrado.',
];

/** `counts` são os valores de `platform` que o backend devolve nos aparelhos. */
export const DEVICES = [
  // Android e TV Box são apps DIFERENTES (versão celular e versão TV): cada card usa o app do seu sistema na Loja.
  { id: 'android', title: 'Android', subtitle: 'Celulares e tablets', counts: ['android'], store: 'android', fallback: true, status: 'Disponível', steps: [
    'Abra esta página no celular ou tablet Android e toque em Baixar APK (quando disponível).',
    'Após o download, abra o arquivo APK e siga as instruções do Android para instalar de uma fonte confiável.',
    'Abra o DeltaTV e informe os dados de configuração fornecidos pelo responsável pelo seu acesso.',
  ] },
  { id: 'tvbox', title: 'TV Box', subtitle: 'Android TV, TV Box e Fire TV', counts: ['androidtv', 'fire'], store: 'androidtv', storeAlt: 'firetv', fallback: true, status: 'Disponível', steps: [
    'Na TV Box ou Android TV, abra o aplicativo Downloader. Instale-o pela loja do aparelho, se necessário.',
    'Digite o código do Downloader exibido abaixo e confirme. Como alternativa, digite o endereço de download mostrado.',
    'Baixe e instale o APK, abra o DeltaTV e configure o acesso com os dados fornecidos pela revenda.',
  ] },
  { id: 'roku', title: 'TV Roku', subtitle: 'Loja oficial de canais Roku', counts: ['roku', 'rokutv'], status: 'Disponível', steps: [
    'Na tela inicial da TV Roku, acesse a Loja de Canais (ou Streaming Store).',
    'Use a busca e procure por DeltaTV. Selecione o aplicativo oficial nos resultados.',
    'Escolha Adicionar canal ou Instalar. Depois abra o DeltaTV e siga a configuração exibida na TV.',
  ] },
  { id: 'samsung', title: 'Samsung', subtitle: 'Smart TV Samsung', counts: ['tizen'], status: 'Via Media Station X', msx: true, steps: MSX_STEPS },
  { id: 'lg', title: 'LG', subtitle: 'Smart TV LG', counts: ['webos'], status: 'Via Media Station X', msx: true, steps: MSX_STEPS },
  // Computadores: o app, a versão e o passo a passo vêm da Loja Delta TV (store: sistema do app na loja).
  { id: 'windows', title: 'Windows', subtitle: 'Computadores com Windows 10 e 11', counts: ['windows'], store: 'windows' },
  { id: 'linux', title: 'Linux', subtitle: 'Computadores com Ubuntu e derivados', counts: ['linux', 'linuxtv'], store: 'linux' },
];

/** Sistemas da loja que já têm um aparelho fixo acima (não ganham outro card). */
const COVERED = { android: 'android', androidtv: 'tvbox', firetv: 'tvbox', roku: 'roku', tizen: 'samsung', webos: 'lg' };

/** App da loja que representa o sistema: o destacado, senão o "Delta TV", senão o primeiro. */
export function storeApp(apps, platform) {
  const list = apps.filter((a) => a.platform === platform);
  return list.find((a) => a.featured) || list.find((a) => /delta\s*tv/i.test(a.name || '')) || list[0] || null;
}

/** Aparelho ligado a um app da loja: passo a passo do sistema e situação ("Versão 2.1.7" ou "Em breve"). */
function withStore(device, apps) {
  const app = storeApp(apps, device.store) || (device.storeAlt ? storeApp(apps, device.storeAlt) : null);
  // Android/TV Box sem app na Loja: continua com o passo a passo e o APK da lista de downloads.
  if (!app && device.fallback) return { ...device, app: null };
  const name = device.title;
  return {
    ...device,
    app,
    status: app ? (app.version ? `Versão ${app.version}` : 'Disponível') : 'Em breve',
    steps: app ? installSteps(app) : [`O app para ${name} ainda não foi publicado na Loja Delta TV.`, 'Assim que for publicado, o passo a passo e o link de download aparecem aqui automaticamente.'],
  };
}

/** Aparelhos fixos + um card para cada sistema novo publicado na loja (ex.: macOS), já com o passo a passo. */
export function devicesWith(apps = []) {
  const list = DEVICES.map((d) => (d.store ? withStore(d, apps) : d));
  const seen = new Set(list.map((d) => d.store).filter(Boolean));
  for (const a of apps) {
    const p = a.platform;
    if (!p || COVERED[p] || seen.has(p)) continue;
    seen.add(p);
    const title = a.platformLabel || STORE_LABEL[p] || p;
    list.push(withStore({ id: p, title, subtitle: 'Disponível na Loja Delta TV', counts: [p], store: p }, apps));
  }
  return list;
}

export const safeLink = (value) => {
  try {
    const url = new URL(String(value || '').trim());
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url.href : '';
  } catch { return ''; }
};

const text = (item) => `${item?.name || ''} ${item?.downloadUrl || ''}`.toLowerCase();
const isRoku = (item) => /\broku\b/.test(text(item));
export const isTvBrand = (item) => /\bsamsung\b|\btizen\b|\blg\b|\bwebos\b/.test(text(item));
const isAndroid = (item) => !isRoku(item) && !isTvBrand(item)
  && (Boolean(item.hosted) || /\.apk(?:[?#]|$)/i.test(item.downloadUrl || '') || /\bandroid\b|\btv[\s-]?box\b/.test(text(item)) || Boolean(item.downloaderCode));

/** APK de TV (Android TV / TV Box / Fire TV) pelo nome ou endereço: "tv box", "android tv", "-tv", "fire tv", "leanback". */
const isTvApk = (item) => /tv[\s_-]?box|android[\s_-]?tv|fire[\s_-]?tv|leanback|[-_ ]tv(?:[-_. ]|\.apk|$)|\(tv\)/i.test(`${item?.name || ''} ${item?.downloadUrl || ''}`);

/** APK da lista de downloads para o card: kind 'tv' = versão TV; 'mobile' = versão celular. Sem a versão certa, usa a outra. */
export function androidApp(items, kind = 'mobile') {
  const apps = items.filter((x) => x.kind !== 'link' && isAndroid(x));
  const want = apps.filter((x) => (kind === 'tv') === isTvApk(x));
  const pick = (list) => list.find((x) => /delta\s*tv/i.test(x.name || '')) || list[0] || null;
  return pick(want) || pick(apps);
}

/** Só a loja oficial da Roku é apresentada como o app da Roku. */
export const rokuApp = (items) => items.find((x) => isRoku(x) && safeLink(x.downloadUrl)
  && ['channelstore.roku.com', 'my.roku.com'].includes(new URL(safeLink(x.downloadUrl)).hostname)) || null;

/** Texto pronto para mandar ao cliente. */
export function instructions(device, app) {
  const lines = [`DeltaTV — como instalar (${device.title})`];
  if (device.store && device.app) {
    lines.push(...device.steps.map((s, i) => `${i + 1}. ${s}`));
    if (safeLink(device.app?.downloadUrl)) lines.push(`Link de download: ${safeLink(device.app.downloadUrl)}`);
  } else if (device.msx) lines.push(...device.steps.map((s, i) => `${i + 1}. ${s}`));
  else if (device.id === 'roku') lines.push(...device.steps.map((s, i) => `${i + 1}. ${s}`));
  else {
    if (app?.downloaderCode) lines.push(`No app Downloader, digite: ${app.downloaderCode}`);
    if (safeLink(app?.downloadUrl)) lines.push(`Link de download: ${safeLink(app.downloadUrl)}`);
    lines.push('Depois de instalar, abra o aplicativo e configure com os dados fornecidos por sua revenda.');
  }
  return lines.join('\n');
}
