/**
 * Texto da narração escrito pela IA (no servidor, a partir da Wikipédia). Uma vez por título: depois fica guardado para toda a rede.
 * Lista vazia (IA desligada, sem artigo, sem cota, servidor antigo) = a tela usa o texto montado por regras, do redator.js.
 */
import { rp } from '../../api.js';

const VAZIO = { versoes: [], fonte: null }; const guardados = new Map(); const ESPERA = 25_000;
const certo = (r) => { const versoes = (Array.isArray(r?.versoes) ? r.versoes : []).filter((v) => typeof v?.resumo === 'string' && v.resumo); return versoes.length && /^https:\/\/(pt|en)\.wikipedia\.org\//.test(r.fonte?.url || '') ? { versoes, fonte: r.fonte } : VAZIO; };
/** Nunca falha. Se demorar demais, a tela segue sem a IA e o texto já estará pronto na próxima vez. */
export function escreverComIa({ type, id }) {
  const k = `${type}/${id}`; if (!guardados.has(k)) { const p = rp('/banners/texto', { method: 'POST', body: { type, id } }).then(certo, () => VAZIO); guardados.set(k, p); p.then((r) => { if (!r.versoes.length) setTimeout(() => guardados.delete(k), 60_000); }); }
  return Promise.race([guardados.get(k), new Promise((ok) => { setTimeout(ok, ESPERA, VAZIO); })]);
}
/** Crédito que a licença da Wikipédia (CC BY-SA) pede. */
export const CREDITO = 'Texto adaptado da Wikipédia (CC BY-SA)';
