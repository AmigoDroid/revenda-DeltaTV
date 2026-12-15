export const fmtDate = (v) => (v ? new Date(v).toLocaleDateString('pt-BR') : '—');
export const fmtDateTime = (v) => (v ? new Date(v).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—');
export const fmtDay = (ymd) => (ymd ? String(ymd).slice(0, 10).split('-').reverse().join('/') : '—');
export const fmtMoney = (cents) => (cents == null ? '—' : (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }));
export const monthsLabel = (m) => `${m} ${m === 1 ? 'mês' : 'meses'}`;
export const whatsapp = (phone) => {
  const d = String(phone || '').replace(/\D/g, '');
  return d.length < 10 ? null : `https://wa.me/${d.length <= 11 ? `55${d}` : d}`;
};
export const PLATFORM = { roku: 'Roku', android: 'Android', tizen: 'Samsung', webos: 'LG', web: 'Web', ios: 'iOS', fire: 'Fire TV', androidtv: 'Android TV' };
