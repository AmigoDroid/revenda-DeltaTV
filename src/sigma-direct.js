import { getSession, serverUrl } from './api.js';
/**
 * Sigma direto do navegador: quem fala com o painel é ESTA página, pela internet da pessoa, usando a API de Revenda oficial do Sigma.
 * O servidor do DeltaTV não entra no Sigma: guarda quem pediu, impede pedido repetido e recebe só o resultado.
 *
 * O token do Sigma fica no navegador (localStorage), separado por conta, e só é enviado para o endereço do próprio Sigma.
 * Rotas e formatos: os mesmos do panel-sigma.js no backend. Pedido que muda algo sai uma vez só; na dúvida, relemos o cliente.
 */
const key = () => `sigma-direto:${getSession()?.user?.id || ''}`;
export const savedLink = () => { try { return JSON.parse(localStorage.getItem(key())); } catch { return null; } };
const HALF_DAY = 43200; const BEAT = 4000; const PART = 200; const MAX_PAGES = 200;
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
const now = () => Math.floor(Date.now() / 1000);
const seconds = (v) => { const t = v ? Date.parse(v) : NaN; return Number.isFinite(t) ? Math.floor(t / 1000) : null; };
const word = (v, n) => String(v ?? '').trim().slice(0, n);
const enc = encodeURIComponent;
class Stop extends Error {}
const stop = (text) => { throw new Stop(text); };

export function originOf(text) {
  try { const u = new URL(/^https?:\/\//i.test(text.trim()) ? text.trim() : `https://${text.trim()}`); return u.protocol === 'https:' || (import.meta.env.DEV && u.hostname === '127.0.0.1') ? u.origin : ''; } catch { return ''; }
}

/* ---------- API de Revenda do Sigma ---------- */
/** { ok, status, data, meta, error, said }. status 0 = sem resposta (não dá para saber se executou). Só o 429, que nem começou, é repetido. */
async function sigma({ origin, token }, path, { method = 'GET', body } = {}) {
  for (let turn = 0; ; turn += 1) {
    let r; let j = null;
    try {
      r = await fetch(`${origin}/api/reseller-api/v1${path}`, { method, credentials: 'omit', cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(45000),
        headers: { accept: 'application/json', authorization: `Bearer ${token}`, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body && JSON.stringify(body) });
      j = await r.json().catch(() => null);
    } catch { return { ok: false, status: 0, error: '', said: '' }; }
    if (r.status === 429 && turn < 2) { const s = Number(r.headers.get('retry-after')) || 3; if (s <= 20) { await wait(s * 1000); continue; } }
    return { ok: r.ok && !!j, status: r.status, data: j?.data, meta: j?.meta || j?.pagination || null, error: String(j?.error || ''), said: word(Object.values(j?.errors || {}).flat()[0] || j?.message, 160).split(token).join('•••') };
  }
}
const FORBIDDEN = {
  ip_not_allowed: 'o token só aceita outro IP. No Sigma, edite o token e deixe sem restrição de IP',
  permission_denied: 'a sua conta não tem permissão para isso. Peça ao dono do painel para liberar',
  panel_expired: 'a assinatura do painel Sigma está vencida. Fale com o dono do painel',
};
function why(r, what, scope) {
  if (r.status === 0) return `Não consegui falar com o Sigma para ${what}. Confira o endereço e a sua internet.`;
  if (r.status === 401) return 'O Sigma não aceitou o token. Crie outro em Integrações → API de Revenda e ligue de novo.';
  if (r.status === 403 && r.error === 'insufficient_scope') return `Falta a permissão “${scope}” no token do Sigma. Edite o token e marque essa permissão.`;
  if (r.status === 403 && FORBIDDEN[r.error]) return `O Sigma recusou: ${FORBIDDEN[r.error]}.`;
  if (r.status === 402) return `O Sigma recusou ${what}: ${r.said || 'sem crédito suficiente, ou a API de Revenda da sua conta não está ativa'}.`;
  if (r.status === 429) return 'O Sigma pediu para esperar: foram muitos pedidos. Tente de novo em 1 minuto.';
  return `O Sigma recusou ${what} (HTTP ${r.status})${r.said ? `: ${r.said}` : ''}.`;
}
const get = async (cfg, path, what, scope) => { const r = await sigma(cfg, path); if (!r.ok) stop(why(r, what, scope)); return r; };
async function all(cfg, path, what, scope) {
  const first = await get(cfg, `${path}?page=1&per_page=100`, what, scope); const last = Math.min(Number(first.meta?.last_page) || 1, MAX_PAGES); const rows = [...(first.data || [])];
  for (let p = 2; p <= last; p += 4) for (const r of await Promise.all(Array.from({ length: Math.min(4, last - p + 1) }, (_, i) => get(cfg, `${path}?page=${p + i}&per_page=100`, what, scope)))) rows.push(...(r.data || []));
  return { rows: [...new Map(rows.filter((x) => x?.id).map((x) => [String(x.id), x])).values()], total: first.meta?.total != null && Number.isInteger(Number(first.meta.total)) ? Number(first.meta.total) : null };
}
async function find(cfg, username) {
  const r = await sigma(cfg, `/customers/by-username/${enc(username)}`);
  if (r.status === 404) return null;
  if (r.status === 409) stop(`Há mais de um cliente com o usuário ${username} no Sigma. Faça direto nele.`);
  if (!r.ok || !r.data?.id) stop(why(r, 'a consulta do cliente', 'customers.read'));
  return r.data;
}
/** Senha, telefone e link do cliente não saem daqui. */
const view = (c) => ({ username: word(c.username, 128), name: word(c.name, 160), until: seconds(c.expires_at), status: word(c.status, 30), trial: c.is_trial === 'YES', package: word(c.package, 160), server: word(c.server, 160), screens: Math.min(Math.max(Math.trunc(Number(c.connections)) || 0, 0), 999) });
const trials = async (cfg) => (await all(cfg, '/packages', 'a consulta de pacotes', 'packages.read')).rows.filter((p) => p.is_trial === 'YES' && !/^(inactive|disabled|inativo)$/i.test(p.status || ''));
const random = (n, from) => Array.from(crypto.getRandomValues(new Uint32Array(n)), (x) => from[x % from.length]).join('');

/** Dias que um pacote soma, com folga para meses de 31. null = não sei. */
function spanOf(p) { const n = Number(p?.duration); const u = String(p?.duration_in || ''); if (!(n > 0)) return null; return /^(month|m[eê]s)/i.test(u) ? n * 31 : /^(year|ano)/i.test(u) ? n * 366 : /^(day|dia)/i.test(u) ? n : null; }

const DO = {
  async clientes(cfg) { const { rows, total } = await all(cfg, '/customers', 'a consulta de clientes', 'customers.read'); return { ok: true, clients: rows.filter((c) => !c.deleted_at && c.username).map(view), total }; },
  async testes(cfg) { const list = await trials(cfg); if (!list.length) stop('Este Sigma não tem pacote de teste ativo.'); return { ok: true, tests: list.slice(0, 200).map((p) => ({ id: word(p.id, 80), name: word(p.name, 160), server: word(p.server, 160) })) }; },
  async renovar(cfg, { username }) {
    const c = await find(cfg, username); if (!c) stop(`Não achei o usuário ${username} no Sigma. Nada foi alterado.`);
    const before = seconds(c.expires_at); if (!before) stop('Este cliente não tem vencimento no Sigma. Renove direto nele.');
    if (c.is_trial === 'YES') stop('Este cliente ainda é um teste: escolha o pacote direto no Sigma. Nada foi alterado.');
    const base = Math.max(before, now()); const span = spanOf((await all(cfg, '/packages', 'a consulta de pacotes', 'packages.read')).rows.find((p) => String(p.id) === String(c.package_id))); const goal = base + HALF_DAY; const moved = (x) => { const u = String(x?.id) === String(c.id) ? seconds(x.expires_at) : null; return u && u >= goal ? u : null; };
    const r = await sigma(cfg, `/customers/${enc(c.id)}/renew`, { method: 'POST', body: {} }); // sem pacote, o Sigma renova no que o cliente já tem
    if (!r.ok && r.status >= 400 && r.status < 500) stop(why(r, 'a renovação', 'customers.renew'));
    let until = null; for (const ms of [0, 2500, 5000]) { await wait(ms); until = moved(await find(cfg, username).catch(() => null)); if (until) break; }
    // Se a conexão cai sem nenhum byte de resposta, o próprio navegador pode reenviar o pedido por baixo: não dá para impedir, mas dá para notar.
    if (until && span && until > base + span * 1.5 * 86400) return { ok: false, unsure: true, reason: `O vencimento foi para ${new Date(until * 1000).toLocaleDateString('pt-BR')}, mais do que um pacote soma. Pode ter renovado mais de uma vez: confira no Sigma.` };
    return until ? { ok: true, renewed: { username, before, until } } : { ok: false, unsure: true, reason: 'O pedido de renovação saiu, mas o vencimento novo não apareceu. Confira no Sigma antes de tentar de novo.' };
  },
  async teste(cfg, { packageId }) {
    const p = (await trials(cfg)).find((x) => String(x.id) === packageId); if (!p) stop('Este teste não existe mais no Sigma. Nada foi criado.');
    const username = `dtv${random(8, '0123456789')}`; const password = random(10, 'abcdefghjkmnpqrstuvwxyz23456789');
    const r = await sigma(cfg, '/customers', { method: 'POST', body: { server_id: p.server_id, package_id: p.id, username, password, connections: Number(p.connections) || 1, name: 'Teste', note: 'Criado pelo Revenda Pro', trial_hours: /^(hour|hora)/i.test(p.duration_in || '') ? Number(p.duration) || 1 : 1 } });
    if (!r.ok && r.status >= 400 && r.status < 500) stop(why(r, 'o teste', 'customers.create'));
    const name = word(r.data?.username || username, 128);
    for (const ms of [0, 2500, 5000]) { await wait(ms); const c = await find(cfg, name).catch(() => null); if (c?.is_trial === 'YES') return { ok: true, trial: { username: name, password: word(c.password || r.data?.password || password, 128), until: seconds(c.expires_at), package: word(p.name, 160) } }; }
    return { ok: false, unsure: true, reason: `Não consegui confirmar o teste. Procure o usuário ${name} no Sigma antes de criar outro.` };
  },
};

/* ---------- conversa com o Revenda Pro ---------- */
async function talk(link, path, body) {
  const r = await fetch(`${serverUrl()}/api/v1/revenda-pro/panels/navegador/programa${path}`, { method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(30000), headers: { 'content-type': 'application/json', ...(link ? { authorization: `Bearer ${link}` } : {}) }, body: JSON.stringify(body) }).catch(() => { throw Object.assign(new Error('Sem conexão com o Revenda Pro.'), { status: 0 }); });
  const j = await r.json().catch(() => null); if (!r.ok) throw Object.assign(new Error(j?.message || `O Revenda Pro respondeu HTTP ${r.status}.`), { status: r.status }); return j;
}
const send = async (link, path, body) => { for (let n = 0; ; n += 1) { try { return await talk(link, path, body); } catch (e) { if ((e.status && e.status < 500) || n >= 4) throw e; await wait(1500 * (n + 1)); } } };
async function answer(link, id, { clients, total = null, ...rest }) {
  try {
    if (!clients) return void await send(link, `/operacoes/${id}`, rest.ok ? rest : { ...rest, reason: rest.reason.slice(0, 400) });
    const parts = Math.ceil(clients.length / PART); for (let n = 0; n < parts; n += 1) await send(link, `/operacoes/${id}/partes`, { n, clients: clients.slice(n * PART, (n + 1) * PART) });
    await send(link, `/operacoes/${id}`, { ok: true, total, parts });
  } catch (e) { await talk(link, `/operacoes/${id}`, { ok: false, reason: `O resultado não chegou: ${e.message}`.slice(0, 400), ...(rest.renewed || rest.trial || rest.unsure ? { unsure: true } : {}) }).catch(() => {}); }
}

let timer = null; let beating = null; let working = false;
const tell = () => window.dispatchEvent(new Event('sigma-direct'));
const leaving = (e) => { e.preventDefault(); };
async function beat() {
  const cfg = savedLink(); if (!cfg) return stopDirect();
  let op = null;
  try { op = (await talk(cfg.link, '/sinal', { state: 'conectado' })).operation; }
  catch (e) { if (e.status === 401) { localStorage.removeItem(key()); stopDirect(); tell(); } return undefined; } // desligado no Revenda Pro, ou ligado em outro navegador
  if (!op || working) return undefined;
  working = true; const changes = ['renovar', 'teste'].includes(op.kind); if (changes) window.addEventListener('beforeunload', leaving);
  // Segue em segundo plano: os sinais de vida continuam enquanto o Sigma responde.
  (async () => { let r; try { r = DO[op.kind] ? await DO[op.kind](cfg, op.params || {}) : { ok: false, reason: 'Atualize a página do Revenda Pro para usar isto.' }; } catch (e) { r = { ok: false, reason: e instanceof Stop ? e.message : 'Algo inesperado aconteceu nesta página. Atualize e tente de novo.', ...(e instanceof Stop || !changes ? {} : { unsure: true }) }; } await answer(cfg.link, op.id, r); })()
    .finally(() => { working = false; window.removeEventListener('beforeunload', leaving); tell(); });
  return undefined;
}
/** Dá sinal agora (ao abrir, ao voltar para a aba e logo depois de um pedido). */
export const kick = () => { beating ||= beat().finally(() => { beating = null; }); return beating; };
const back = () => { if (!document.hidden) kick(); };
export function startDirect() { if (timer || !savedLink()) return; timer = setInterval(kick, BEAT); document.addEventListener('visibilitychange', back); kick(); }
export function stopDirect() { clearInterval(timer); timer = null; document.removeEventListener('visibilitychange', back); }
window.addEventListener('session', () => { stopDirect(); startDirect(); }); // saiu ou trocou de conta: cada uma tem a sua ligação

/** Confere o token no Sigma antes de guardar qualquer coisa. `newCode`: pede ao servidor o código de uso único. */
export async function connectDirect({ address, token: raw }, newCode) {
  const origin = originOf(address); const token = raw.trim().replace(/^Bearer\s+/i, ''); if (!origin) throw new Error('Confira o endereço. Ex.: https://seu-sigma.com'); if (!token) throw new Error('Cole o token do Sigma.');
  const cfg = { origin, token };
  try { await get(cfg, '/customers?page=1&per_page=1', 'a consulta de clientes', 'customers.read'); await get(cfg, '/packages?page=1&per_page=1', 'a consulta de pacotes', 'packages.read'); } catch (e) { throw new Error(e.message); }
  const { link } = await newCode().then(({ code }) => talk('', '/parear', { code, origin, computer: `Navegador ${navigator.userAgentData?.platform || ''}`.trim() })).then((r) => ({ link: r.token }));
  localStorage.setItem(key(), JSON.stringify({ ...cfg, link })); startDirect(); await kick();
}
export function forgetDirect() { localStorage.removeItem(key()); stopDirect(); tell(); }
