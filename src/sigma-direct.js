import { getSession, rp, serverUrl } from './api.js';
/**
 * Sigma direto do navegador: quem fala com o painel é ESTA página, pela internet da pessoa, com o usuário e a senha dela (as mesmas
 * rotas da tela do Sigma) ou, como alternativa, com o token da API de Revenda.
 * O servidor do DeltaTV não entra no Sigma: guarda quem pediu, impede pedido repetido e recebe só o resultado.
 *
 * A senha é usada uma vez, no login, e não fica neste navegador; se a pessoa pedir, a VPS a guarda cifrada (SigmaBrowser.jsx). A sessão fica no navegador (localStorage), separada por conta, por 15 minutos sem uso; o token
 * da API fica até desligar. Os dois só são enviados
 * para o endereço do próprio Sigma. Rotas e formatos: os mesmos do panel-sigma-login.js e do panel-sigma.js no backend. Pedido que muda algo sai uma vez só; na dúvida, relemos o cliente.
 */
const key = () => `sigma-direto:${getSession()?.user?.id || ''}`;
export const savedLink = () => { try { return JSON.parse(localStorage.getItem(key())); } catch { return null; } };
const KEEP_MS = 15 * 60_000; // sessão do Sigma: tempo sem uso até ser encerrada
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
async function sigma({ origin, token, login }, path, { method = 'GET', body } = {}) {
  for (let turn = 0; ; turn += 1) {
    let r; let j = null;
    try {
      r = await fetch(`${origin}/api${login ? '' : '/reseller-api/v1'}${path}`, { method, credentials: 'omit', cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(45000),
        headers: { accept: 'application/json', authorization: `Bearer ${token}`, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body && JSON.stringify(body) });
      j = await r.json().catch(() => null);
    } catch { return { ok: false, status: 0, error: '', said: '' }; }
    if (r.status === 429 && turn < 2) { const s = Number(r.headers.get('retry-after')) || 3; if (s <= 20) { await wait(s * 1000); continue; } }
    return { ok: r.ok && !!j, status: r.status, data: j?.data, whole: j, meta: j?.meta || j?.pagination || null, error: String(j?.error || ''), said: word(Object.values(j?.errors || {}).flat()[0] || j?.message, 160).split(token).join('•••') };
  }
}
const FORBIDDEN = {
  ip_not_allowed: 'o token só aceita outro IP. No Sigma, edite o token e deixe sem restrição de IP',
  permission_denied: 'a sua conta não tem permissão para isso. Peça ao dono do painel para liberar',
  panel_expired: 'a assinatura do painel Sigma está vencida. Fale com o dono do painel',
};
class Expired extends Stop {}
function why(r, what, scope) {
  if (r.status === 0) return `Não consegui falar com o Sigma para ${what}. Confira o endereço e a sua internet.`;
  if (r.status === 401) return 'O Sigma não aceitou o token. Crie outro em Integrações → API de Revenda e ligue de novo.';
  if (r.status === 403 && r.error === 'insufficient_scope') return `Falta a permissão “${scope}” no token do Sigma. Edite o token e marque essa permissão.`;
  if (r.status === 403 && FORBIDDEN[r.error]) return `O Sigma recusou: ${FORBIDDEN[r.error]}.`;
  if (r.status === 402) return `O Sigma recusou ${what}: ${r.said || 'sem crédito suficiente, ou a API de Revenda da sua conta não está ativa'}.`;
  if (r.status === 429) return 'O Sigma pediu para esperar: foram muitos pedidos. Tente de novo em 1 minuto.';
  return `O Sigma recusou ${what} (HTTP ${r.status})${r.said ? `: ${r.said}` : ''}.`;
}
/** Recusa clara: para, com o motivo. No login por usuário e senha, 401 é sessão vencida. */
function refuse(cfg, r, what, scope) { if (cfg.login && r.status === 401) throw new Expired('A sessão do Sigma venceu. Conecte de novo.'); stop(cfg.login && r.status === 403 ? `A sua conta do Sigma não tem permissão para ${what}.` : why(r, what, scope)); }
const get = async (cfg, path, what, scope) => { const r = await sigma(cfg, path); if (!r.ok) refuse(cfg, r, what, scope); return r; };
async function all(cfg, path, what, scope) {
  const size = cfg.login ? 'perPage' : 'per_page';
  const first = await get(cfg, `${path}?page=1&${size}=100`, what, scope); const last = Math.min(Number(first.meta?.last_page) || 1, MAX_PAGES); const rows = [...(first.data || [])];
  for (let p = 2; p <= last; p += 4) for (const r of await Promise.all(Array.from({ length: Math.min(4, last - p + 1) }, (_, i) => get(cfg, `${path}?page=${p + i}&${size}=100`, what, scope)))) rows.push(...(r.data || []));
  return { rows: [...new Map(rows.filter((x) => x?.id).map((x) => [String(x.id), x])).values()], total: first.meta?.total != null && Number.isInteger(Number(first.meta.total)) ? Number(first.meta.total) : null };
}
/** Pacotes. Na tela do Sigma eles vêm dentro de cada servidor. */
async function packages(cfg) {
  if (!cfg.login) return (await all(cfg, '/packages', 'a consulta de pacotes', 'packages.read')).rows;
  return (await all(cfg, '/servers', 'a consulta de servidores')).rows.filter((v) => !/^inactive$/i.test(v.status || '')).flatMap((v) => (v.packages || []).map((p) => ({ ...p, server_id: p.server_id || v.id, server: p.server || v.name })));
}
async function find(cfg, username) {
  if (cfg.login) { // a busca da tela é por pedaço: vale só o usuário idêntico
    const f = await get(cfg, `/customers?page=1&perPage=100&username=${enc(username)}`, 'a consulta do cliente'); const hits = (f.data || []).filter((c) => String(c?.username) === username && !c.deleted_at);
    if (hits.length > 1 || (!hits.length && Number(f.meta?.last_page) > 1)) stop(`Não dá para separar o usuário ${username} dos parecidos no Sigma. Faça direto nele.`);
    return hits[0] || null;
  }
  const r = await sigma(cfg, `/customers/by-username/${enc(username)}`);
  if (r.status === 404) return null;
  if (r.status === 409) stop(`Há mais de um cliente com o usuário ${username} no Sigma. Faça direto nele.`);
  if (!r.ok || !r.data?.id) stop(why(r, 'a consulta do cliente', 'customers.read'));
  return r.data;
}
/** Senha, telefone e link do cliente não saem daqui. */
const view = (c) => ({ username: word(c.username, 128), name: word(c.name, 160), until: seconds(c.expires_at), status: word(c.status, 30), trial: c.is_trial === 'YES', package: word(c.package, 160), server: word(c.server, 160), screens: Math.min(Math.max(Math.trunc(Number(c.connections)) || 0, 0), 999) });
const trials = async (cfg) => (await packages(cfg)).filter((p) => p.is_trial === 'YES' && !/^(inactive|disabled|inativo)$/i.test(p.status || ''));
const paid = async (cfg) => (await packages(cfg)).filter((p) => p.is_trial !== 'YES' && !/^(inactive|disabled|inativo)$/i.test(p.status || ''));
const screensOf = (v) => Math.min(Math.max(Math.trunc(Number(v)) || 0, 0), 999);
const digits = (v) => String(v ?? '').replace(/\D/g, '');
const withDdi = (v) => { const d = digits(v); return d ? (d.length <= 11 ? `55${d}` : d) : null; };
const newPassword = () => random(10, 'abcdefghjkmnpqrstuvwxyz23456789');
const denied = (r) => !r.ok && r.status >= 400 && r.status < 500;
/** Cadastra e só confirma lendo o cliente de volta. */
async function register(cfg, p, { username, name, phone = '', note, hours }, what) {
  const password = newPassword();
  const r = await sigma(cfg, '/customers', { method: 'POST', body: { server_id: p.server_id, package_id: p.id, username, password, connections: Number(p.connections) || 1, name, ...(phone ? { whatsapp: withDdi(phone) } : {}), note, ...(hours ? { trial_hours: hours } : {}) } });
  if (denied(r)) { // resposta perdida: o navegador pode ter reenviado sozinho, e a recusa ser do segundo envio
    const c = [409, 422].includes(r.status) ? await find(cfg, username).catch(() => null) : null;
    if (c && c.password === password) return { c, made: username, password };
    refuse(cfg, r, what, 'customers.create');
  }
  const made = word(r.data?.username || username, 128);
  for (const ms of [0, 2500, 5000]) { await wait(ms); const c = await find(cfg, made).catch(() => null); if (c) return { c, made, password: word(c.password || r.data?.password || password, 128) }; }
  return { c: null, made };
}
/** O cliente certo, ou para sem mexer em nada. */
async function the(cfg, username) { const c = await find(cfg, username); if (!c) stop(`Não achei o usuário ${username} no Sigma. Nada foi alterado.`); return c; }
const unsure = (reason) => ({ ok: false, unsure: true, reason });
/** Ficha completa pelo id. gone: o Sigma disse que não existe mais. */
async function card(cfg, id) { const r = await sigma(cfg, `/customers/${enc(id)}`); return { data: r.ok && r.data?.id ? r.data : null, gone: r.status === 404 || !!(r.ok && r.data?.deleted_at) }; }
const random = (n, from) => Array.from(crypto.getRandomValues(new Uint32Array(n)), (x) => from[x % from.length]).join('');

/** Dias que um pacote soma, com folga para meses de 31. null = não sei. */
function spanOf(p) { const n = Number(p?.duration); const u = String(p?.duration_in || ''); if (!(n > 0)) return null; return /^(month|m[eê]s)/i.test(u) ? n * 31 : /^(year|ano)/i.test(u) ? n * 366 : /^(day|dia)/i.test(u) ? n : null; }

const DO = {
  async clientes(cfg) { const { rows, total } = await all(cfg, '/customers', 'a consulta de clientes', 'customers.read'); return { ok: true, clients: rows.filter((c) => !c.deleted_at && c.username).map(view), total }; },
  async testes(cfg) { const list = await trials(cfg); if (!list.length) stop('Este Sigma não tem pacote de teste ativo.'); return { ok: true, tests: list.slice(0, 200).map((p) => ({ id: word(p.id, 80), name: word(p.name, 160), server: word(p.server, 160) })) }; },
  async renovar(cfg, { username, packageId }) {
    const c = await find(cfg, username); if (!c) stop(`Não achei o usuário ${username} no Sigma. Nada foi alterado.`);
    const before = seconds(c.expires_at); if (!before) stop('Este cliente não tem vencimento no Sigma. Renove direto nele.');
    if (c.is_trial === 'YES' && !packageId) stop('Este cliente ainda é um teste: escolha o pacote direto no Sigma. Nada foi alterado.');
    const packs = await packages(cfg); const pack = packs.find((p) => String(p.id) === String(packageId || c.package_id));
    if (packageId && (!pack || pack.is_trial === 'YES' || (c.server_id && String(pack.server_id) !== String(c.server_id)))) stop('Este pacote não serve para este cliente. Atualize a lista. Nada foi alterado.');
    const base = Math.max(c.is_trial === 'YES' ? 0 : before, now()); const span = spanOf(pack); const goal = base + HALF_DAY; const moved = (x) => { const u = String(x?.id) === String(c.id) ? seconds(x.expires_at) : null; return u && u >= goal ? u : null; };
    const r = await sigma(cfg, `/customers/${enc(c.id)}/renew`, { method: 'POST', body: cfg.login ? { package_id: packageId || c.package_id, connections: Number(c.connections) || 1 } : {} }); // o pacote escolhido, ou o que o cliente já tem
    if (!r.ok && r.status >= 400 && r.status < 500) refuse(cfg, r, 'a renovação', 'customers.renew');
    let until = null; for (const ms of [0, 2500, 5000]) { await wait(ms); until = moved(await find(cfg, username).catch(() => null)); if (until) break; }
    // Se a conexão cai sem nenhum byte de resposta, o próprio navegador pode reenviar o pedido por baixo: não dá para impedir, mas dá para notar.
    if (until && span && until > base + span * 1.5 * 86400) return { ok: false, unsure: true, reason: `O vencimento foi para ${new Date(until * 1000).toLocaleDateString('pt-BR')}, mais do que um pacote soma. Pode ter renovado mais de uma vez: confira no Sigma.` };
    return until ? { ok: true, renewed: { username, before, until } } : { ok: false, unsure: true, reason: 'O pedido de renovação saiu, mas o vencimento novo não apareceu. Confira no Sigma antes de tentar de novo.' };
  },
  async teste(cfg, { packageId }) {
    const p = (await trials(cfg)).find((x) => String(x.id) === packageId); if (!p) stop('Este teste não existe mais no Sigma. Nada foi criado.');
    const { c, made, password } = await register(cfg, p, { username: `dtv${random(8, '0123456789')}`, name: 'Teste', note: 'Criado pelo Revenda Pro', hours: /^(hour|hora)/i.test(p.duration_in || '') ? Number(p.duration) || 1 : 1 }, 'o teste');
    if (c?.is_trial === 'YES') return { ok: true, trial: { username: made, password, until: seconds(c.expires_at), package: word(p.name, 160) } };
    return unsure(`Não consegui confirmar o teste. Procure o usuário ${made} no Sigma antes de criar outro.`);
  },
  async pacotes(cfg) {
    const list = await paid(cfg); if (!list.length) stop('Este Sigma não tem pacote ativo para clientes.');
    return { ok: true, packages: list.slice(0, 500).map((p) => ({ id: word(p.id, 80), name: word(p.name, 160), server: word(p.server, 160), screens: screensOf(p.connections), credits: p.credits != null && Number(p.credits) >= 0 ? Number(p.credits) : null })) };
  },
  async criar(cfg, { username, packageId, name, phone, notes }) {
    const p = (await paid(cfg)).find((x) => String(x.id) === packageId); if (!p) stop('Este pacote não existe mais no Sigma. Nada foi criado.');
    if (await find(cfg, username)) stop(`Já existe um cliente com o usuário ${username} no Sigma. Nada foi criado.`); // também segura um segundo pedido depois de uma dúvida
    const { c, made, password } = await register(cfg, p, { username, name: name || username, phone, note: notes || 'Criado pelo Revenda Pro', hours: cfg.login ? 1 : 0 /* a tela do Sigma sempre manda; só vale para teste */ }, 'o cadastro');
    if (!c) return unsure(`Não consegui confirmar o cadastro. Procure o usuário ${made} no Sigma antes de criar de novo.`);
    if (made !== username) return unsure(`O Sigma criou o cliente com outro usuário: ${made}. Confira nele antes de criar de novo.`);
    if (c.is_trial === 'YES' || String(c.package_id) !== String(p.id)) return unsure(`O usuário ${made} foi criado, mas não no pacote escolhido. Confira no Sigma.`);
    return { ok: true, created: { username: made, password, until: seconds(c.expires_at), package: word(p.name, 160), server: word(p.server, 160), screens: screensOf(c.connections) } };
  },
  async editar(cfg, { username, patch }) {
    const { id } = await the(cfg, username); const { data: old } = await card(cfg, id); if (!old || String(old.username) !== username) stop('Não consegui ler a ficha deste cliente. Nada foi alterado.');
    const body = { ...(patch.name !== undefined ? { name: patch.name } : {}), ...(patch.phone !== undefined ? { whatsapp: withDdi(patch.phone) } : {}), ...(patch.notes !== undefined ? { note: patch.notes || null } : {}) };
    // A tela do Sigma grava a ficha inteira: vai a de agora, trocando só o que mudou. O preço volta em outro formato, então fica de fora.
    const { plan_price: _price, ...whole } = old;
    const r = await sigma(cfg, `/customers/${enc(id)}`, { method: 'PUT', body: cfg.login ? { ...whole, ...body } : body });
    if (denied(r)) refuse(cfg, r, 'a edição', 'customers.update');
    const same = (x) => Object.entries(body).every(([k, v]) => (k === 'whatsapp' ? digits(x[k]) === digits(v) : String(x[k] ?? '').trim() === String(v ?? '')));
    let after = null; for (const ms of [0, 2500]) { await wait(ms); after = (await card(cfg, id)).data; if (after && same(after)) break; }
    if (!after) return unsure('A edição saiu, mas não consegui reler o cliente. Confira no Sigma.');
    const odd = Object.entries({ plan_price: 'o preço', package_id: 'o pacote', connections: 'as telas', expires_at: 'o vencimento', username: 'o usuário', password: 'a senha', status: 'a situação' }).filter(([k]) => String(after[k] ?? '') !== String(old[k] ?? '')).map(([, t]) => t);
    if (odd.length) return unsure(`O Sigma salvou, mas também mudou ${odd.join(', ')} deste cliente. Confira a ficha dele no painel.`);
    return same(after) ? { ok: true, changed: { username } } : unsure('O Sigma respondeu, mas os dados novos não apareceram. Confira a ficha no painel.');
  },
  /** O botão do Sigma só inverte: lê antes, manda uma vez e confere. */
  async bloquear(cfg, { username, on }) {
    if (!cfg.login) stop('Bloquear só funciona com o Sigma conectado por usuário e senha.');
    const want = on ? 'INACTIVE' : 'ACTIVE'; const c = await the(cfg, username); if (c.status === want) return { ok: true, changed: { username } };
    if (!['ACTIVE', 'INACTIVE'].includes(c.status)) stop(`A situação deste cliente no Sigma é “${word(c.status, 30)}”. Mude direto nele. Nada foi alterado.`);
    const r = await sigma(cfg, `/customers/${enc(c.id)}/toggle-status`, { method: 'PUT', body: {} });
    if (denied(r)) refuse(cfg, r, on ? 'o bloqueio' : 'a liberação', 'customers.update');
    for (const ms of [0, 2500]) { await wait(ms); if ((await card(cfg, c.id)).data?.status === want) return { ok: true, changed: { username } }; }
    return unsure(`O Sigma não confirmou ${on ? 'o bloqueio' : 'a liberação'}. Confira no painel antes de tentar de novo.`);
  },
  async apagar(cfg, { username }) {
    const c = await the(cfg, username);
    const r = await sigma(cfg, `/customers/${enc(c.id)}`, { method: 'DELETE' });
    if (denied(r) && r.status !== 404) refuse(cfg, r, 'a exclusão', 'customers.delete');
    for (const ms of [0, 2500]) { await wait(ms); if ((await card(cfg, c.id)).gone) return { ok: true, changed: { username } }; }
    return unsure('O Sigma não confirmou a exclusão. Confira no painel antes de tentar de novo.');
  },
};

/* ---------- fila de pagos (painel cadastrado, sem PC executor) ---------- */
const DAY = 86400; const PANELS = '/panels/integracao-sigma';
function monthsOf(p) { const n = Number(p?.duration); const u = String(p?.duration_in || ''); if (!(n > 0)) return null; return /^(month|m[eê]s)/i.test(u) ? n : /^(year|ano)/i.test(u) ? n * 12 : /^(day|dia)/i.test(u) ? (n % 365 === 0 ? (n / 365) * 12 : n % 30 === 0 ? n / 30 : null) : null; }
/** Pacote que soma os meses pagos: o atual, se for desse período; ou o único do mesmo servidor, tipo e telas. Mesma regra do PC executor. */
function packFor(list, c, months) {
  const cur = list.find((p) => String(p.id) === String(c.package_id ?? '')); if (cur && cur.is_trial !== 'YES' && monthsOf(cur) === months) return cur.id;
  let fit = list.filter((p) => String(p.server_id) === String(c.server_id ?? cur?.server_id ?? '') && p.is_trial !== 'YES' && !/^(inactive|disabled|inativo)$/i.test(p.status || '') && monthsOf(p) === months);
  for (const rule of [(p) => !cur || !!p.is_adult === !!cur.is_adult, (p) => (Number(p.connections) || 1) === Number(c.connections)]) { const some = fit.filter(rule); if (some.length) fit = some; }
  if (fit.length === 1) return fit[0].id;
  const span = months === 1 ? '1 mês' : `${months} meses`; return stop(fit.length ? `Há ${fit.length} pacotes de ${span} para este cliente. Renove no Sigma e marque como feita.` : `Não há pacote de ${span} no servidor deste cliente.`);
}
/**
 * Quem pagou pode já ter sido renovado à mão no Sigma. Devolve o resultado quando não é para renovar, ou null quando pode.
 * `baseAte`: vencimento na hora do pagamento. Avançou depois disso = alguém renovou. Sem ele, ou se a data já cobria o que foi pago, é dúvida:
 * nenhum crédito é gasto e a revenda decide. `forcar`: ela já decidiu renovar.
 */
export function alreadyRenewed(item, before) {
  if (item.forcar) return null;
  const br = (t) => new Date(t * 1000).toLocaleDateString('pt-BR', { timeZone: 'America/Fortaleza' }); const slack = 1.5 * DAY;
  if (item.baseAte && before > item.baseAte + slack) {
    const enough = !item.incerto && before >= Math.max(item.baseAte, item.pagoEm || 0) + item.months * 28 * DAY - slack;
    return enough ? { r: 'renovado', until: before, motivo: `Já tinha sido renovado no Sigma (vence ${br(before)}). Não gastei outro crédito.` }
      : { r: 'conferir', motivo: `O vencimento mudou no Sigma depois do pagamento (de ${br(item.baseAte)} para ${br(before)}), e não dá para ter certeza de que cobre este pagamento. Não renovei.` };
  }
  const due = item.pagoAte ? Math.floor(Date.parse(`${item.pagoAte}T23:59:59-03:00`) / 1000) : 0;
  if (!due || before < due - slack) return null;
  if (item.conferirAntes && !item.baseAte) return { r: 'renovado', until: before }; // a tentativa anterior deu certo
  return { r: 'conferir', motivo: `No Sigma ele já vence em ${br(before)}, que cobre o que foi pago. Parece já renovado, então não gastei crédito.` };
}
/** Renova um item pago. O pedido sai uma vez só; quem confirma é o vencimento relido. */
async function renewPaid(cfg, item) {
  let sent = false; let c; let pack;
  try {
    try { c = await find(cfg, item.username); } catch (e) { return e instanceof Expired ? { r: 'adiado', motivo: e.message, expired: true } : { r: 'adiado', motivo: e.message }; }
    if (!c) return { r: 'falhou', motivo: 'Não achei este usuário no Sigma.' };
    const before = seconds(c.expires_at); if (!before) return { r: 'falhou', motivo: 'Cliente sem vencimento no Sigma.' };
    const already = alreadyRenewed(item, before); if (already) return already;
    let list; try { list = await packages(cfg); } catch (e) { return { r: 'adiado', motivo: e.message, expired: e instanceof Expired }; }
    try { pack = packFor(list, c, item.months); } catch (e) { return { r: 'falhou', motivo: e.message }; }
    const base = Math.max(before, now()); sent = true;
    const r = await sigma(cfg, `/customers/${enc(c.id)}/renew`, { method: 'POST', body: { package_id: pack, connections: Number(c.connections) || 1 } });
    if (r.status === 401) return { r: 'adiado', motivo: 'A sessão do Sigma venceu.', expired: true };
    if (denied(r)) return { r: 'falhou', motivo: r.status === 402 ? 'O Sigma recusou: sem crédito suficiente.' : `O Sigma recusou a renovação (HTTP ${r.status})${r.said ? `: ${r.said}` : ''}.` };
    for (const ms of [0, 2500, 5000]) {
      await wait(ms); const back = await find(cfg, item.username).catch(() => null); const until = back && String(back.id) === String(c.id) ? seconds(back.expires_at) : null;
      if (until && until >= base + HALF_DAY) return until - base > item.months * 31 * 1.5 * DAY ? { r: 'conferir', motivo: 'O vencimento avançou mais do que foi pago: pode ter renovado duas vezes. Confira no Sigma.' } : { r: 'renovado', until };
    }
    return { r: 'conferir', motivo: 'A renovação saiu, mas não consegui confirmar. Confira no Sigma antes de tentar de novo.' };
  } catch (e) { return sent ? { r: 'conferir', motivo: 'Algo inesperado aconteceu depois do pedido. Confira no Sigma.' } : { r: 'adiado', motivo: e.message }; }
}
let draining = null; let drainedAt = 0;
/** Atende a fila do painel conectado. Sem clique (`auto`), o servidor só entrega com a opção ligada e o PC executor desligado. */
export function drainPaid({ auto = false } = {}) {
  if (draining) return draining;
  const cfg = savedLink(); if (!cfg?.panelId || !cfg.login || !cfg.token || working) return Promise.resolve({ done: 0, bad: 0 });
  draining = (async () => {
    const sum = { done: 0, bad: 0, reason: '' };
    for (let n = 0; n < 200 && !working; n += 1) { // um pedido da tela passa na frente
      const cur = savedLink(); if (cur?.token !== cfg.token || cur.panelId !== cfg.panelId) break; // desligou ou trocou de painel
      const { item } = await rp(`${PANELS}/paineis/${cfg.panelId}/fila/pegar`, { method: 'POST', body: { auto } }); if (!item) break;
      touch(cfg); window.addEventListener('beforeunload', leaving);
      const { expired, ...res } = await renewPaid(cfg, item); if (res.motivo) res.motivo = String(res.motivo).slice(0, 400);
      try { for (let k = 0; ; k += 1) { try { await rp(`${PANELS}/fila/${item.id}/resultado`, { method: 'POST', body: { vez: item.vez, ...res } }); break; } catch (e) { if (k >= 4) throw e; await wait(1500 * (k + 1)); } } }
      finally { window.removeEventListener('beforeunload', leaving); }
      touch(cfg); if (res.r === 'renovado') sum.done += 1; else { sum.bad += 1; sum.reason = res.motivo; }
      window.dispatchEvent(new Event('sigma-paid')); if (expired) { expire(cfg); tell(); }
      if (res.r === 'adiado') break;
    }
    return sum;
  })().finally(() => { draining = null; drainedAt = Date.now(); });
  return draining;
}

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
  } catch (e) { await talk(link, `/operacoes/${id}`, { ok: false, reason: `O resultado não chegou: ${e.message}`.slice(0, 400), ...(rest.renewed || rest.trial || rest.created || rest.changed || rest.unsure ? { unsure: true } : {}) }).catch(() => {}); }
}

const expire = (cfg) => { const now = savedLink(); if (now?.token === cfg.token) localStorage.setItem(key(), JSON.stringify({ ...now, token: '' })); };
/** Ficha para a janela de edição: do Sigma direto para esta tela, sem passar pelo Revenda Pro. */
export async function readCustomer(username) {
  const cfg = savedLink(); if (!cfg?.token) throw new Error('Conecte o Sigma de novo.');
  touch(cfg);
  try { const c = await the(cfg, username); return { name: word(c.name, 120), phone: digits(c.whatsapp), notes: word(c.note, 500) }; }
  catch (e) { if (e instanceof Expired) { expire(cfg); tell(); } throw e; }
}

/* ---------- leitura para a tela do painel: do Sigma direto para esta página ---------- */
async function reading(fn) {
  const cfg = savedLink(); if (!cfg?.token) throw new Error('Entre no Sigma de novo.');
  touch(cfg); try { return await fn(cfg); } catch (e) { if (e instanceof Expired) { expire(cfg); tell(); } throw e; }
}
const full = (c) => ({ id: String(c.id), username: word(c.username, 128), name: word(c.name, 160), phone: digits(c.whatsapp), notes: word(c.note, 500), until: seconds(c.expires_at), blocked: c.status === 'INACTIVE', trial: c.is_trial === 'YES',
  package: word(c.package, 160), packageId: String(c.package_id ?? ''), server: word(c.server, 160), serverId: String(c.server_id ?? ''), screens: screensOf(c.connections) || 1 });
export const readCustomers = () => reading(async (cfg) => { const { rows, total } = await all(cfg, '/customers', 'a consulta de clientes'); const live = rows.filter((c) => !c.deleted_at && c.username); return { clients: live.map(full), missing: total != null && rows.length < total ? total - rows.length : 0 }; });
export const readOne = (username) => reading(async (cfg) => { const c = await find(cfg, username); return c && full(c); });
export const readPackages = () => reading(async (cfg) => (await paid(cfg)).map((p) => ({ id: String(p.id), name: word(p.name, 160), server: word(p.server, 160), serverId: String(p.server_id ?? ''), months: monthsOf(p), screens: screensOf(p.connections), credits: Number(p.credits) > 0 ? Number(p.credits) : 0 })));
/** DNS de cada servidor, como o Sigma informa: [{ host, name, url }]. */
export const readDomains = () => reading(async (cfg) => {
  const out = new Map();
  for (const s of (await all(cfg, '/servers', 'a consulta de servidores')).rows) for (const t of String(cfg.dns?.[s.id] || s.dns_list || '').split(/[\s,;]+/).filter(Boolean)) {
    try { const u = new URL(/^https?:\/\//i.test(t) ? t : `http://${t}`); if (!out.has(u.hostname)) out.set(u.hostname, { host: u.hostname, name: word(s.name, 60), url: u.origin }); } catch { /* não é endereço */ }
  }
  return [...out.values()];
});
/** Usuário e senha de um cliente, só quando a pessoa pede. */
export const readAccess = (username) => reading(async (cfg) => { const c = await the(cfg, username); const f = c.password ? c : (await card(cfg, c.id)).data; if (!f?.password) stop('O Sigma não mostrou a senha deste cliente.'); return { username, password: String(f.password), until: seconds(c.expires_at), trial: c.is_trial === 'YES', name: word(c.name, 120), phone: digits(c.whatsapp) }; });

/** Uso de verdade (pedido ou ficha aberta) recomeça a contagem; o sinal de vida não conta. */
const touch = (cfg) => { const now = savedLink(); if (now?.login && now.token && now.token === cfg.token) localStorage.setItem(key(), JSON.stringify({ ...now, keepUntil: Date.now() + KEEP_MS })); };
/** Passou do tempo sem uso: apaga a sessão daqui e encerra no Sigma. Nunca no meio de um pedido. */
function idle() {
  const c = savedLink(); if (!c?.login || !c.token || working || draining) return;
  // Painel cadastrado: a sessão dura enquanto o Revenda Pro estiver aberto, para renovar quem pagar. Fechado por 15 minutos, termina.
  if (!c.keepUntil || (c.panelId && Date.now() < c.keepUntil)) return void touch(c); // sessão guardada antes desta regra
  if (Date.now() < c.keepUntil) return;
  expire(c); sigma(c, '/auth/logout', { method: 'POST', body: {} }); tell();
}

/** Ícone que o Sigma publica nas configurações abertas; o nome da opção varia, então vale o que parecer ícone ou logo. Quem confirma é a imagem carregar. */
async function icons(cfg) {
  const { data } = await fetch(`${cfg.origin}/api/settings/public`, { credentials: 'omit', referrerPolicy: 'no-referrer', headers: { accept: 'application/json' }, signal: AbortSignal.timeout(15000) }).then((r) => (r.ok ? r.json() : {}), () => ({})).catch(() => ({})) || {}; const list = []; // aberto: vai sem a sessão
  const add = (v) => { try { const u = new URL(v, `${cfg.origin}/`); if (u.origin === cfg.origin || u.protocol === 'https:' || /^data:image\//i.test(v)) list.push(u.href); } catch { /* não é endereço */ } };
  const rows = (Array.isArray(data) ? data : []).filter((x) => typeof x?.value === 'string' && (/^(https?:\/\/|\/|data:image\/)/i.test(x.value) || /^[\w./-]+\.(png|jpe?g|webp|svg|ico|gif)$/i.test(x.value)));
  for (const rule of [/(^|[_-])(fav)?icon([_-]|$)/i, /logo/i]) for (const x of rows) if (rule.test(String(x.variable))) add(x.value);
  add('/favicon.ico'); return [...new Set(list)].slice(0, 8);
}
/** Ícones de um painel cadastrado, mesmo sem entrar nele. Guardados neste navegador por um dia; sem resposta, só o endereço padrão. */
const ICONS = 'sigma-icones'; const asking = new Map();
const iconStore = () => { try { return JSON.parse(localStorage.getItem(ICONS)) || {}; } catch { return {}; } };
export const knownIcons = (host) => iconStore()[host]?.list || null;
export function panelIcons(host) {
  const had = iconStore()[host]; if (had && had.at > Date.now() - 86_400_000) return Promise.resolve(had.list);
  if (!asking.has(host)) asking.set(host, icons({ origin: `${import.meta.env.DEV && host.startsWith('127.0.0.1') ? 'http' : 'https'}://${host}` }).then((all) => {
    const list = all.filter((u) => u.length < 60_000); // imagem embutida grande demais não cabe guardar
    try { localStorage.setItem(ICONS, JSON.stringify({ ...iconStore(), [host]: { at: Date.now(), list } })); } catch { /* sem espaço: vale só agora */ }
    return list;
  }).finally(() => asking.delete(host)));
  return asking.get(host);
}
/** A conta no Sigma: créditos, vencimento, total de clientes e ícone. Vai do Sigma direto para esta tela. Não conta como uso da sessão. */
export async function readAccount() {
  const cfg = savedLink(); if (!cfg?.token) return null;
  const [me, one, marks] = await Promise.all([sigma(cfg, cfg.login ? '/auth/me' : '/me'), sigma(cfg, `/customers?page=1&${cfg.login ? 'perPage' : 'per_page'}=1`), icons(cfg)]);
  if (cfg.login && me.status === 401) { expire(cfg); tell(); return null; }
  const a = (me.ok && (me.data || me.whole)) || {}; const m = cfg.login ? a : a.membership || {}; const credits = cfg.login ? a.credits : a.creditsBalance;
  const due = [m.membership_expiry_at, m.membership_expiry_date].find((v) => /^\d{4}-\d\d-\d\d/.test(v || '')); const member = m.membership_active === 'YES';
  const total = one.ok && one.meta?.total != null ? Number(one.meta.total) : null;
  return { icons: marks, error: me.ok ? '' : why(me, 'a consulta da conta', 'me.read'), stats: { credits: credits != null && credits !== '' && Number.isFinite(Number(credits)) ? Number(credits) : null, member, dueDate: member && due ? due.slice(0, 10) : null, clients: Number.isInteger(total) ? total : null } };
}

let timer = null; let beating = null; let working = false;
const tell = () => window.dispatchEvent(new Event('sigma-direct'));
const leaving = (e) => { e.preventDefault(); };
async function beat() {
  idle();
  const cfg = savedLink(); if (!cfg) return stopDirect(); const out = cfg.login && !cfg.token;
  let op = null;
  try { op = (await talk(cfg.link, '/sinal', out ? { state: 'login', text: 'A sessão do Sigma venceu. Conecte de novo.' } : { state: 'conectado' })).operation; }
  catch (e) { if (e.status === 401) { localStorage.removeItem(key()); stopDirect(); tell(); } return undefined; } // desligado no Revenda Pro, ou ligado em outro navegador
  if (!op && cfg.panelId && !out && !working && Date.now() - drainedAt > 20_000) drainPaid({ auto: true }).catch(() => {});
  if (!op || working) return undefined;
  touch(cfg); working = true; const changes = !['clientes', 'testes', 'pacotes'].includes(op.kind); if (changes) window.addEventListener('beforeunload', leaving);
  // Segue em segundo plano: os sinais de vida continuam enquanto o Sigma responde.
  (async () => { await draining?.catch(() => {}); let r; try { r = DO[op.kind] ? await DO[op.kind](cfg, op.params || {}) : { ok: false, reason: 'Atualize a página do Revenda Pro para usar isto.' }; } catch (e) { if (e instanceof Expired) expire(cfg); r = { ok: false, reason: e instanceof Stop ? e.message : 'Algo inesperado aconteceu nesta página. Atualize e tente de novo.', ...(e instanceof Stop || !changes ? {} : { unsure: true }) }; } await answer(cfg.link, op.id, r); })()
    .finally(() => { working = false; touch(cfg); window.removeEventListener('beforeunload', leaving); tell(); });
  return undefined;
}
/** Dá sinal agora (ao abrir, ao voltar para a aba e logo depois de um pedido). */
export const kick = () => { beating ||= beat().finally(() => { beating = null; }); return beating; };
const back = () => { if (!document.hidden) kick(); };
export function startDirect() { if (timer || !savedLink()) return; timer = setInterval(kick, BEAT); document.addEventListener('visibilitychange', back); kick(); }
export function stopDirect() { clearInterval(timer); timer = null; document.removeEventListener('visibilitychange', back); }
window.addEventListener('session', () => { stopDirect(); startDirect(); }); // saiu ou trocou de conta: cada uma tem a sua ligação

/* ---------- entrar ---------- */
/** Onde fica o CAP deste Sigma: o que ele publica nas configurações abertas e o caminho padrão. Só vale o que responder como um CAP. */
async function capEndpoint(origin) {
  const list = []; const add = (u) => { try { const x = new URL(u.endsWith('/') ? u : `${u}/`, origin); if (x.protocol === new URL(origin).protocol && !list.includes(x.href)) list.push(x.href); } catch { /* valor que não é endereço */ } };
  const open = await fetch(`${origin}/api/settings/public`, { credentials: 'omit', headers: { accept: 'application/json' }, signal: AbortSignal.timeout(15000) }).then((r) => (r.ok ? r.json() : null), () => null);
  const rows = Array.isArray(open?.data) ? open.data : [];
  for (const x of rows) if (/(^|[_-])cap([_-]|$)|captcha/i.test(String(x?.variable)) && typeof x.value === 'string' && x.value.length < 300) { if (/^https?:\/\/|^\//.test(x.value)) add(x.value); else if (/^[\w-]{6,80}$/.test(x.value)) add(`/api/cap/${x.value}`); }
  add('/api/cap');
  for (const u of list.slice(0, 6)) { const j = await fetch(`${u}challenge`, { method: 'POST', credentials: 'omit', signal: AbortSignal.timeout(15000) }).then((r) => (r.ok ? r.json() : null), () => null); if (j?.token && (j.challenge || j.challenges)) return u; }
  return null;
}
const fault = (text, more = {}) => Object.assign(new Error(text), more);
/** Uma tentativa por clique, nunca sozinha. Devolve a sessão. Erros: { cap } = o CAP impediu; { code2fa } = pede o código. */
async function enter(origin, { username, password, code }, capBox) {
  const { verify } = await import('./sigma-cap.js');
  const endpoint = await capEndpoint(origin); let approval = '';
  if (endpoint) {
    try { approval = await verify(capBox, endpoint); }
    catch (e) { throw fault(e.code === 'instr_blocked' ? 'O CAP do Sigma recusou este navegador.' : `A verificação CAP do Sigma não foi concluída (${e.code}).`, { cap: true }); }
  }
  let r; let j = null;
  try {
    r = await fetch(`${origin}/api/auth/login`, { method: 'POST', credentials: 'omit', cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(45000), headers: { accept: 'application/json', 'content-type': 'application/json' },
      body: JSON.stringify({ username, password, ...(approval ? { 'cap-token': approval } : {}), ...(code ? { twofactor_code: code } : {}) }) });
    j = await r.json().catch(() => null);
  } catch { throw fault('O Sigma não respondeu ao login. Confira o endereço e a sua internet.'); }
  const token = r.ok ? j?.token || j?.data?.token : ''; if (typeof token === 'string' && token) return { token, dns: j.servers_dns || j.data?.servers_dns || null }; // o DNS próprio de cada servidor só vem aqui
  const said = JSON.stringify(j || {});
  if (/cap[-_]token|captcha|n[ãa]o (é|sou) um rob[ôo]|not a robot/i.test(said)) throw fault(approval ? 'O Sigma não aceitou a verificação CAP feita por esta página.' : 'O Sigma exige a verificação CAP, e não achei onde ela fica neste painel.', { cap: true });
  if (/two.?factor|2fa|duas etapas|dois fatores/i.test(said)) throw fault(code ? 'O Sigma não aceitou o código. Confira e tente de novo.' : 'Digite o código em duas etapas e conecte de novo.', { code2fa: true });
  if (r.status === 429) throw fault('O Sigma pediu para esperar: foram muitas tentativas de entrar.');
  if (j && [400, 401, 403, 422].includes(r.status)) throw fault('O Sigma não aceitou o usuário e a senha. Confira e digite de novo.');
  throw fault(`O Sigma respondeu ao login de um jeito que não reconheço (HTTP ${r.status}).`);
}
/** Entra (ou confere o token) e só então guarda. `newCode`: pede ao servidor o código de uso único. A senha não é guardada. */
export async function connectDirect({ address, token: raw = '', username = '', password = '', code = '', panelId = '' }, newCode, capBox) {
  const origin = originOf(address); if (!origin) throw new Error('Confira o endereço. Ex.: https://seu-sigma.com');
  const login = !raw; const { token, dns } = login ? await enter(origin, { username: username.trim(), password, code: code.trim() }, capBox) : { token: raw.trim().replace(/^Bearer\s+/i, '') };
  const cfg = { origin, token, ...(login ? { login: true, username: username.trim() } : {}), ...(panelId ? { panelId } : {}), ...(dns ? { dns } : {}) };
  await get(cfg, `/customers?page=1&${login ? 'perPage' : 'per_page'}=1`, 'a consulta de clientes', 'customers.read'); if (!login) await get(cfg, '/packages?page=1&per_page=1', 'a consulta de pacotes', 'packages.read');
  const old = savedLink(); let link = old?.origin === origin && (old.panelId || '') === panelId && (!panelId || old.username === cfg.username) ? old.link : ''; // só a sessão venceu: a ligação com o Revenda Pro continua a mesma
  if (link) link = await talk(link, '/sinal', { state: 'abrindo' }).then(() => link, () => '');
  if (!link) link = (await talk('', '/parear', { code: (await newCode()).code, origin, computer: `Navegador ${navigator.userAgentData?.platform || ''}`.trim() })).token;
  localStorage.setItem(key(), JSON.stringify({ ...cfg, link, ...(login ? { keepUntil: Date.now() + KEEP_MS } : {}) })); startDirect(); await kick(); tell();
}
/** Desliga: encerra a sessão no Sigma e apaga tudo daqui. */
export function forgetDirect() { const c = savedLink(); if (c?.login && c.token) sigma(c, '/auth/logout', { method: 'POST', body: {} }); localStorage.removeItem(key()); stopDirect(); tell(); }
