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
  { id: 'android', title: 'Android', subtitle: 'Celulares e tablets', counts: ['android'], status: 'Disponível', steps: [
    'Abra esta página no celular ou tablet Android e toque em Baixar APK (quando disponível).',
    'Após o download, abra o arquivo APK e siga as instruções do Android para instalar de uma fonte confiável.',
    'Abra o DeltaTV e informe os dados de configuração fornecidos pelo responsável pelo seu acesso.',
  ] },
  { id: 'tvbox', title: 'TV Box', subtitle: 'Android TV, TV Box e Fire TV', counts: ['androidtv', 'fire'], status: 'Disponível', steps: [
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
];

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

export function androidApp(items) {
  const apps = items.filter((x) => x.kind !== 'link' && isAndroid(x));
  return apps.find((x) => /delta\s*tv/i.test(x.name || '')) || apps[0] || null;
}

/** Só a loja oficial da Roku é apresentada como o app da Roku. */
export const rokuApp = (items) => items.find((x) => isRoku(x) && safeLink(x.downloadUrl)
  && ['channelstore.roku.com', 'my.roku.com'].includes(new URL(safeLink(x.downloadUrl)).hostname)) || null;

/** Texto pronto para mandar ao cliente. */
export function instructions(device, app) {
  const lines = [`DeltaTV — como instalar (${device.title})`];
  if (device.msx) lines.push(...device.steps.map((s, i) => `${i + 1}. ${s}`));
  else if (device.id === 'roku') lines.push(...device.steps.map((s, i) => `${i + 1}. ${s}`));
  else {
    if (app?.downloaderCode) lines.push(`No app Downloader, digite: ${app.downloaderCode}`);
    if (safeLink(app?.downloadUrl)) lines.push(`Link de download: ${safeLink(app.downloadUrl)}`);
    lines.push('Depois de instalar, abra o aplicativo e configure com os dados fornecidos por sua revenda.');
  }
  return lines.join('\n');
}
