export const money = (cents) => (cents == null ? '—' : (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }));
export const date = (v) => (v ? new Date(v).toLocaleDateString('pt-BR') : '—');
export const dateTime = (v) => (v ? new Date(v).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—');
/** Datas sem hora (AAAA-MM-DD) não passam por fuso. */
export const day = (ymd) => (ymd ? String(ymd).slice(0, 10).split('-').reverse().join('/') : '—');
export const whatsapp = (phone) => {
  const digits = String(phone || '').replace(/\D/g, '');
  return digits.length < 10 ? null : `https://wa.me/${digits.length <= 11 ? `55${digits}` : digits}`;
};
/** Teste, ativa, vencida (carência) ou desativada. */
export const STATE = { trial: ['Teste grátis', 'info'], active: ['Ativa', 'ok'], grace: ['Vencida (carência)', 'warn'], disabled: ['Desativada', 'bad'], suspended: ['Suspensa', 'bad'] };
export const ago = (v) => {
  if (!v) return '—';
  const m = Math.max(0, Math.round((Date.now() - new Date(v).getTime()) / 60000));
  if (m < 1) return 'agora';
  if (m < 60) return `há ${m} min`;
  return m < 1440 ? `há ${Math.round(m / 60)} h` : `há ${Math.round(m / 1440)} d`;
};
/** Degrau na escada: quem é o topo, quem está logo abaixo e os demais. */
export const levelName = (level) => ['Revenda Master', 'Revenda', 'Sub-revenda'][level] || 'Revenda';
