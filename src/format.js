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
export const STATE = { trial: ['Teste grátis', 'info'], active: ['Ativa', 'ok'], grace: ['Vencida (carência)', 'warn'], disabled: ['Desativada', 'bad'] };
