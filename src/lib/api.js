import { createApiClient, ApiError } from './api-client.js';
import { MOCK } from '../config.js';
import * as mock from './mock.js';
import { panelMe, panelPath } from './panel.js';
export { ApiError };

let impl, publicImpl;
if (MOCK) {
  impl = mock.client; publicImpl = mock.publicApi;
} else {
  const API = (import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://localhost:3000' : '')).replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(API)) throw new Error('Defina VITE_API_URL com o endereço da API (https em produção).');
  const client = createApiClient({ baseUrl: API, key: 'iptv-reseller-auth', audience: 'partner' });
  impl = client; publicImpl = (path, opts) => client.raw(path, opts);
}
export const { getAuth, login, logout } = impl;
export const isPanel = () => !!getAuth()?.user?.panelService;
export const api = async (path, opts) => {
  if (!isPanel()) return impl.api(path, opts);
  // O Painel de Revenda não tem plataformas/links vindos do backend: ficam os do config.js.
  if (path === '/partner/platforms' || path === '/partner/links') return { data: [] };
  const r = await impl.api(panelPath(path), opts);
  return path === '/partner/me' ? panelMe(r) : r;
};
export const publicApi = publicImpl;
export const errMsg = (ex) => ex?.message || 'Não foi possível concluir a operação.';
export const notifyChanged = () => window.dispatchEvent(new Event('data-changed'));
/** Chama uma rota que o backend pode ainda não ter (404/405) e devolve `fallback` nesse caso. Outros erros continuam subindo. */
export const apiOr = async (path, opts, fallback) => {
  try { return await api(path, opts); } catch (ex) { if (ex?.status === 404 || ex?.status === 405) return fallback; throw ex; }
};
