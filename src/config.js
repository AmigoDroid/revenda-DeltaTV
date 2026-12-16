// Texto de negócio do painel: canais oficiais e plataformas (mesma lista do painel v3.2).
const env = import.meta.env;

/** Canais oficiais (faixa do Painel). Sem link, o botão some; sem nenhum link, a faixa some. */
export const CHANNELS = { whatsapp: env.VITE_CHANNEL_WHATSAPP || '', telegram: env.VITE_CHANNEL_TELEGRAM || '' };

/** `id` é o mesmo valor de `platform` que o backend devolve nos aparelhos. Link opcional: VITE_URL_<ID>. */
export const PLATFORMS = [
  { id: 'android', name: 'Celular Android', store: 'Google Play e APK', icon: 'smartphone' },
  { id: 'androidtv', name: 'Android TV e TV Box', store: 'Google Play e APK', icon: 'tv' },
  { id: 'fire', name: 'Fire TV Stick', store: 'Appstore da Amazon e APK', icon: 'tv' },
  { id: 'tizen', name: 'Samsung (Tizen)', store: 'Samsung TV Apps', icon: 'monitor' },
  { id: 'webos', name: 'LG (webOS)', store: 'LG Content Store', icon: 'monitor' },
  { id: 'roku', name: 'Roku', store: 'Roku Channel Store', icon: 'tv' },
  { id: 'ios', name: 'iPhone e iPad', store: 'App Store', icon: 'smartphone' },
  { id: 'web', name: 'Player Web', store: 'Direto no navegador', icon: 'monitor' },
].map((p) => ({ ...p, url: env[`VITE_URL_${p.id.toUpperCase()}`] || '' }));
export const PLATFORM = { rokutv: 'Roku', roku: 'Roku', android: 'Android', androidtv: 'Android TV', fire: 'Fire TV', tizen: 'Samsung', webos: 'LG', web: 'Web', webtv: 'Web', ios: 'iOS' };
