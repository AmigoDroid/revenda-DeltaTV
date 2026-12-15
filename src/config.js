// Configuração do front-end. Tudo que é "texto de negócio" (links, canais, plataformas) fica aqui,
// para o backend poder assumir depois sem mexer nas telas (veja docs/API.md: /partner/platforms e /partner/links).
const env = import.meta.env;

/** VITE_MOCK=1 usa dados de demonstração em memória, sem backend. */
export const MOCK = env.VITE_MOCK === '1';

/** Canais oficiais (faixa do Painel). Sem link, o botão some; sem nenhum link, a faixa some. */
export const CHANNELS = {
  whatsapp: env.VITE_CHANNEL_WHATSAPP || (MOCK ? 'https://whatsapp.com/' : ''),
  telegram: env.VITE_CHANNEL_TELEGRAM || (MOCK ? 'https://telegram.org/' : ''),
};

/** Plataformas do player. `id` é o mesmo valor de `platform` que o backend devolve nos dispositivos.
    O link de download vem de VITE_URL_<ID> (ex.: VITE_URL_ANDROID) ou, quando o backend tiver /partner/platforms, de lá. */
export const PLATFORMS = [
  { id: 'android', name: 'Celular Android', store: 'Google Play e APK', icon: 'smartphone' },
  { id: 'androidtv', name: 'Android TV e TV Box', store: 'Google Play e APK', icon: 'tv' },
  { id: 'fire', name: 'Fire TV Stick', store: 'Appstore da Amazon e APK', icon: 'tv' },
  { id: 'tizen', name: 'Samsung (Tizen)', store: 'Samsung TV Apps', icon: 'monitor' },
  { id: 'webos', name: 'LG (webOS)', store: 'LG Content Store', icon: 'monitor' },
  { id: 'roku', name: 'Roku', store: 'Roku Channel Store', icon: 'tv' },
  { id: 'ios', name: 'iPhone e iPad', store: 'App Store', icon: 'smartphone' },
  { id: 'web', name: 'Player Web', store: 'Direto no navegador', icon: 'monitor' },
].map((p) => ({ available: true, url: env[`VITE_URL_${p.id.toUpperCase()}`] || (MOCK ? `https://exemplo.deltatv.com.br/${p.id}` : ''), ...p }));

/** Links úteis fixos (somados aos que o backend devolver em /partner/links). */
export const EXTRA_LINKS = [];

/** Prefixo do link de pagamento: só para exibir. O valor real vem do backend. */
export const SUPPORT_WHATSAPP = env.VITE_SUPPORT_WHATSAPP || '';
