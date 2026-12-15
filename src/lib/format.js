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
export const copyText = async (text) => {
  try { await navigator.clipboard.writeText(text); return true; }
  catch {
    try { const t = document.createElement('textarea'); t.value = text; t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select(); const ok = document.execCommand('copy'); t.remove(); return ok; }
    catch { return false; }
  }
};
export const fmtAgo = (v) => {
  if (!v) return '—';
  const m = Math.max(0, Math.round((Date.now() - new Date(v).getTime()) / 60000));
  if (m < 1) return 'agora'; if (m < 60) return `há ${m} min`; if (m < 1440) return `há ${Math.round(m / 60)} h`; return `há ${Math.round(m / 1440)} d`;
};
