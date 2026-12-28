import { closeChatDock } from './chatDock.js';
/** Único ponto de contato com a API. Rotas do serviço: /api/v1/revenda-pro e /api/v1/auth. */
const BASE = `${(import.meta.env.VITE_API_URL || 'http://localhost:3000').replace(/\/+$/, '')}/api/v1`;
const KEY = 'revenda-pro-auth';
/** Endereço do servidor, para o programa do computador saber com quem falar. */
export const serverUrl = () => new URL(BASE).origin;

const read = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
let session = read();

export const getSession = () => session;
function setSession(value) {
  session = value;
  try { value ? localStorage.setItem(KEY, JSON.stringify(value)) : localStorage.removeItem(KEY); } catch { /* sem armazenamento: vale só nesta aba */ }
  window.dispatchEvent(new Event('session'));
}
// Outra aba entrou, renovou a sessão ou saiu.
window.addEventListener('storage', (e) => { if (e.key === KEY || e.key === null) { session = read(); window.dispatchEvent(new Event('session')); } });

// Ações que falam com o painel IPTV podem demorar: no Sigma por usuário e senha, a entrada é pela tela dele, digitando devagar.
const slow = (path, method) => path.startsWith('/revenda-pro/') && (method !== 'GET' || path.startsWith('/revenda-pro/panels/'));

async function request(path, { method = 'GET', body, raw, query, token, blob } = {}) {
  const url = new URL(BASE + path);
  Object.entries(query || {}).forEach(([k, v]) => { if (v !== '' && v != null) url.searchParams.set(k, v); });
  let res;
  try {
    res = await fetch(url, {
      method, cache: 'no-store', signal: AbortSignal.timeout(raw ? 120000 : slow(path, method) ? 100000 : 30000), // raw = arquivo (Blob) enviado como está
      headers: { 'Content-Type': raw ? 'application/octet-stream' : 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: raw || (body ? JSON.stringify(body) : undefined),
    });
  } catch {
    throw Object.assign(new Error('Não foi possível conectar ao servidor. Verifique a conexão e tente novamente.'), { status: 0 });
  }
  if (res.status === 204) return null;
  if (blob && res.ok) return res.blob();
  const data = await res.json().catch(() => null);
  if (!res.ok) throw Object.assign(new Error(data?.message || 'Não foi possível concluir a operação.'), { status: res.status, code: data?.code, details: data?.details });
  return data;
}

let refreshing = null;
/** O refresh token é de uso único: a trava evita que duas abas o usem ao mesmo tempo. */
function refresh(used) {
  const run = async () => {
    const stored = read();
    if (stored && stored.refreshToken !== used) { session = stored; return; } // outra aba já renovou
    try { setSession(await request('/auth/refresh', { method: 'POST', body: { refreshToken: used } })); }
    catch (e) { if (e.status === 401 || e.status === 403) setSession(null); throw e; }
  };
  refreshing ??= (navigator.locks ? navigator.locks.request(KEY, run) : run()).finally(() => { refreshing = null; });
  return refreshing;
}

/** Chamada autenticada. */
export async function api(path, options = {}) {
  const current = session;
  try {
    return await request(path, { ...options, token: current?.accessToken });
  } catch (e) {
    if (e.status !== 401 || !current) throw e;
    if (e.code !== 'INVALID_TOKEN') { setSession(null); throw e; }
    await refresh(current.refreshToken);
    return request(path, { ...options, token: session?.accessToken });
  }
}
export const rp = (path, options) => api(`/revenda-pro${path}`, options);
/** Arquivo (imagem) de uma rota com login. */
export const rpBlob = (path) => rp(path, { blob: true });
export const publicApi = (path, body) => request(path, { method: 'POST', body });
/** Leitura pública, sem login (ex.: apps da Loja Delta TV). */
export const publicGet = (path) => request(path);

export async function login(email, password) {
  const result = await publicApi('/auth/login', { email, password, audience: 'partner' });
  if (!result?.user?.panelService) {
    publicApi('/auth/logout', { refreshToken: result.refreshToken }).catch(() => {});
    throw new Error('Esta conta ainda não está no novo painel. Fale com quem criou a sua revenda para fazer a migração.');
  }
  setSession(result);
}
export function logout() {
  closeChatDock();
  const token = session?.refreshToken;
  setSession(null);
  if (token) publicApi('/auth/logout', { refreshToken: token }).catch(() => {});
}
