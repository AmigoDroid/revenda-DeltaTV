// Texto de negócio do painel: canais oficiais e plataformas (mesma lista do painel v3.2).
const env = import.meta.env;

/** Canais oficiais (faixa do Painel). Sem link, o botão some; sem nenhum link, a faixa some. */
export const CHANNELS = { whatsapp: env.VITE_CHANNEL_WHATSAPP || '', telegram: env.VITE_CHANNEL_TELEGRAM || '' };

/** Nome de cada `platform` que o backend devolve nos aparelhos. */
export const PLATFORM = { rokutv: 'Roku', roku: 'Roku', android: 'Android', androidtv: 'Android TV', fire: 'Fire TV', tizen: 'Samsung', webos: 'LG', web: 'Web', webtv: 'Web', linux: 'Linux', linuxtv: 'Linux', windows: 'Windows', macos: 'macOS', ios: 'iOS' };

/** Endereço da Loja Delta TV (aberta dentro do painel no menu Loja de App). */
export const STORE_URL = (env.VITE_STORE_URL || 'https://loja.deltatv.com.br').replace(/\/+$/, '');
