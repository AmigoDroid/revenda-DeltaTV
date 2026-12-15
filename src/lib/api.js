import { createApiClient, ApiError } from './api-client.js';
export { ApiError };
const API = (import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://localhost:3000' : '')).replace(/\/+$/, '');
if (!/^https?:\/\//i.test(API)) throw new Error('Defina VITE_API_URL com o endereço da API (https em produção).');
const client = createApiClient({ baseUrl: API, key: 'iptv-reseller-auth', audience: 'partner' });
export const { getAuth, api, login, logout } = client;
export const publicApi = (path, opts) => client.raw(path, opts);
export const errMsg = (ex) => ex?.message || 'Não foi possível concluir a operação.';
export const notifyChanged = () => window.dispatchEvent(new Event('data-changed'));
