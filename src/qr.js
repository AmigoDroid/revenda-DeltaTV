/** Entende o que foi lido no QR da TV: o MAC direto ou o endereço /pair#<código> que a TV mostra. */
export function parseTvQr(text) {
  const value = String(text || '').trim();
  const mac = value.match(/(?:^|[^0-9a-f])((?:[0-9a-f]{2}[:-]){5}[0-9a-f]{2})(?![0-9a-f])/i)?.[1]
    || (/^[0-9a-f]{12}$/i.test(value) ? value : null);
  if (mac) return { mac: mac.replace(/[:-]/g, '').match(/../g).join(':').toUpperCase() };
  const token = value.match(/\/pair\/?#([A-Za-z0-9_-]{20,200})$/)?.[1];
  return token ? { token } : null;
}
