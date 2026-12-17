const HEX12 = /^[0-9a-f]{12}$/i;
const toMac = (value) => {
  const hex = String(value || '').trim().replace(/[\s:.-]/g, '');
  return HEX12.test(hex) ? hex.match(/../g).join(':').toUpperCase() : null;
};

/**
 * Entende o que foi lido no QR da TV:
 *  - link com o MAC (ex.: https://deltatv.com.br/upload/playlist?mac=7A16F01F2B61);
 *  - o MAC direto, com ou sem separadores;
 *  - o endereço /pair#<código> (o servidor troca o código pelo MAC).
 */
export function parseTvQr(text) {
  const value = String(text || '').trim();
  let url = null;
  try { url = new URL(value); } catch { /* não é um link */ }
  const fromQuery = url && [...url.searchParams].find(([key]) => key.toLowerCase() === 'mac')?.[1];
  const loose = value.match(/(?:^|[^0-9a-f])((?:[0-9a-f]{2}[:-]){5}[0-9a-f]{2})(?![0-9a-f])/i)?.[1];
  const mac = toMac(fromQuery) || toMac(loose) || toMac(value);
  if (mac) return { mac };
  const token = value.match(/\/pair\/?#([A-Za-z0-9_-]{20,200})$/)?.[1];
  return token ? { token } : null;
}
