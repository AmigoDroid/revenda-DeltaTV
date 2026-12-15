import { createApiClient, ApiError } from './api-client.js';
import { MOCK } from '../config.js';
import * as mock from './mock.js';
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
export const { getAuth, api, login, logout } = impl;
export const publicApi = publicImpl;
export const errMsg = (ex) => ex?.message || 'Não foi possível concluir a operação.';
export const notifyChanged = () => window.dispatchEvent(new Event('data-changed'));
/** Chama uma rota que o backend pode ainda não ter (404/405) e devolve `fallback` nesse caso. Outros erros continuam subindo. */
export const apiOr = async (path, opts, fallback) => {
  try { return await api(path, opts); } catch (ex) { if (ex?.status === 404 || ex?.status === 405) return fallback; throw ex; }
};
