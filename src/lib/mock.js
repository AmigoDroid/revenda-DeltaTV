// Backend de demonstração em memória. Só é usado com VITE_MOCK=1.
// Serve para ver e testar todas as telas sem servidor; as rotas e formatos aqui são o contrato descrito em docs/API.md.
import { ApiError } from './api-client.js';

const KEY = 'deltatv-mock-auth';
const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
const stamp = (minAgo) => new Date(Date.now() - minAgo * 60000).toISOString();
const daysLeft = (ymd) => (ymd ? Math.round((Date.parse(ymd) - Date.parse(day(0))) / 86400000) : null);
const wait = (ms = 140) => new Promise((r) => setTimeout(r, ms));
const trialDays = Number(import.meta.env.VITE_MOCK_TRIAL || 0);

// ---------- Dados ----------
const db = {
  me: { id: 'u1', name: 'Luciano', email: 'luciano@deltatv.com.br', kind: 'reseller', effectiveStatus: 'active', deviceCount: 3, deviceLimit: null, endsAt: day(200), dueDay: 10, graceDays: 3, trialEndsAt: trialDays ? day(trialDays) : null },
  clients: [
    { clientId: 'c1', name: 'TV DE CASA', mac: 'D6:41:F4:FF:0A:98', phone: '', dueDate: day(-30), monthlyCents: null },
    { clientId: 'c2', name: 'Luciano', mac: '9A:E4:2C:CA:00:CD', phone: '(98) 99999-0000', dueDate: day(-19), monthlyCents: null },
    { clientId: 'c3', name: 'Maria Souza', mac: '3C:52:A1:7B:19:E0', phone: '98991234567', dueDate: day(12), monthlyCents: 3500 },
  ],
  devices: [
    { id: 'd1', mac: 'D6:41:F4:FF:0A:98', platform: 'android', status: 'active', online: false, expiresAt: day(-30) },
    { id: 'd2', mac: '9A:E4:2C:CA:00:CD', platform: 'androidtv', status: 'active', online: false, expiresAt: day(-19) },
    { id: 'd3', mac: '3C:52:A1:7B:19:E0', platform: 'fire', status: 'active', online: false, expiresAt: day(12), updatedAt: stamp(95) },
  ],
  stock: { 1: 9, 12: 51, 36: 1 },
  ledger: [
    { id: 'l3', at: stamp(60 * 24 * 2), kind: 'consume', months: 1, delta: -1, balanceAfter: 9, note: 'MAC 3C:52:A1:7B:19:E0' },
    { id: 'l2', at: stamp(60 * 24 * 9), kind: 'grant', months: 12, delta: 50, balanceAfter: 51, unitPriceCents: 9000 },
    { id: 'l1', at: stamp(60 * 24 * 30), kind: 'grant', months: 36, delta: 1, balanceAfter: 1, unitPriceCents: 21000 },
  ],
  notes: [
    { id: 'n1', title: 'Nova versão do app', message: 'A versão 2.4 já está disponível para Android TV e Fire TV.', createdAt: stamp(180), readAt: null },
    { id: 'n2', title: 'Bem-vindo', message: 'Sua revenda foi ativada.', createdAt: stamp(60 * 24 * 20), readAt: stamp(60 * 24 * 19) },
  ],
  network: [
    { id: 'r1', name: 'Revenda Norte', email: 'norte@exemplo.com', distribution_role: 'reseller', children_count: 0, effectiveStatus: 'active' },
    { id: 'r2', name: 'Carlos Master', email: 'carlos@exemplo.com', distribution_role: 'master', children_count: 4, effectiveStatus: 'active' },
  ],
  orders: {},
};
const PLANS = [
  { months: 1, priceCents: 1500, minQty: 1, label: 'Mensal' },
  { months: 3, priceCents: 4200, minQty: 1, label: 'Trimestral' },
  { months: 6, priceCents: 7800, minQty: 1, label: 'Semestral' },
  { months: 12, priceCents: 9000, minQty: 1, label: 'Anual', featured: true },
  { months: 36, priceCents: 21000, minQty: 1, label: 'Trienal' },
];

const lic = (d) => {
  const left = daysLeft(d.expiresAt);
  return d.expiresAt ? { status: left > 0 ? 'active' : 'expired', expiresAt: d.expiresAt, remainingDays: Math.max(left, 0) } : null;
};
const devView = (d) => ({ ...d, grantedLicense: lic(d), live: { online: d.online, ip: d.online ? '177.10.20.30' : '', playback: null } });
const clientRow = (c) => {
  const d = db.devices.find((x) => x.mac === c.mac), l = d && lic(d);
  return { ...c, daysLeft: daysLeft(c.dueDate), device: d ? { status: d.status, licenseStatus: l?.status, licenseExpiresAt: d.expiresAt } : null };
};
const rows = () => [
  ...db.clients.map(clientRow),
  ...db.devices.filter((d) => !db.clients.some((c) => c.mac === d.mac)).map((d) => ({ mac: d.mac, name: '', phone: '', dueDate: null, daysLeft: null, device: { status: d.status, licenseStatus: lic(d)?.status, licenseExpiresAt: d.expiresAt } })),
];
const paginate = (list, q, size = 20) => {
  const page = Math.max(1, Number(q.page) || 1), pageSize = Number(q.pageSize) || size, total = list.length;
  return { data: list.slice((page - 1) * pageSize, page * pageSize), meta: { total, page, pageSize, totalPages: Math.max(1, Math.ceil(total / pageSize)) } };
};
const has = (v, q) => String(v || '').toLowerCase().includes(String(q || '').toLowerCase());
const stockView = (q) => {
  const balances = Object.entries(db.stock).map(([m, quantity]) => ({ months: Number(m), quantity })).sort((a, b) => a.months - b.months);
  return { balances, ledger: paginate(db.ledger, q, 20) };
};
const need = (cond, status, message) => { if (!cond) throw new ApiError(status, { message }); };

// ---------- Rotas ----------
const routes = [
  ['GET', /^\/partner\/me$/, () => db.me],
  ['GET', /^\/partner\/dashboard$/, () => {
    const act = db.devices.filter((d) => lic(d)?.status === 'active');
    const byPlat = {};
    act.forEach((d) => { byPlat[d.platform] = (byPlat[d.platform] || 0) + 1; });
    return {
      active: act.length, activeOwn: act.length, activeTree: act.length, online: db.devices.filter((d) => d.online).length,
      accessesToday: 2, updated24h: 1, clients: db.clients.length, windowSeconds: 90,
      platforms: Object.fromEntries(Object.entries(byPlat).map(([k, v]) => [k, { active: v }])),
      actions: {
        requests: [],
        awaiting: [],
        overdue: db.clients.map(clientRow).filter((c) => c.daysLeft != null && c.daysLeft < 0).map((c) => ({ kind: 'client', name: c.name, mac: c.mac, phone: c.phone, daysLeft: c.daysLeft })),
      },
      updated: db.devices.filter((d) => d.updatedAt).map((d) => ({ mac: d.mac, platform: d.platform, version: '2.4.1', at: d.updatedAt })),
    };
  }],
  ['GET', /^\/partner\/platforms$/, () => ({ data: [] })],
  ['GET', /^\/partner\/links$/, () => ({ data: [{ id: 'k1', title: 'Central de ajuda', description: 'Perguntas frequentes dos clientes', url: 'https://exemplo.deltatv.com.br/ajuda' }, { id: 'k2', title: 'Tabela de preços', description: 'Valores sugeridos de revenda', url: 'https://exemplo.deltatv.com.br/precos' }] })],
  ['GET', /^\/partner\/plans$/, () => ({ data: PLANS })],
  ['GET', /^\/partner\/notifications$/, () => ({ data: db.notes })],
  ['POST', /^\/partner\/notifications\/read-all$/, () => { db.notes.forEach((n) => { n.readAt ||= stamp(0); }); return { ok: true }; }],
  ['POST', /^\/partner\/notifications\/([^/]+)\/read$/, (m) => { const n = db.notes.find((x) => x.id === m[1]); if (n) n.readAt = stamp(0); return { ok: true }; }],
  ['GET', /^\/partner\/clients\/summary$/, () => {
    const c = db.clients.map(clientRow);
    return { overdue: c.filter((x) => x.daysLeft < 0).length, dueSoon: c.filter((x) => x.daysLeft >= 0 && x.daysLeft <= 7).length, dueSoonDays: 7, monthlyCents: c.reduce((n, x) => n + (x.daysLeft >= 0 ? x.monthlyCents || 0 : 0), 0), total: c.length };
  }],
  ['GET', /^\/partner\/clients$/, (_m, { query: q = {} }) => {
    let list = rows();
    if (q.q) list = list.filter((r) => has(r.name, q.q) || has(r.mac, q.q) || has(r.phone, q.q));
    const f = q.filter || 'all';
    if (f === 'overdue') list = list.filter((r) => r.daysLeft != null && r.daysLeft < 0);
    if (f === 'due_soon') list = list.filter((r) => r.daysLeft != null && r.daysLeft >= 0 && r.daysLeft <= 7);
    if (f === 'no_due') list = list.filter((r) => r.clientId && !r.dueDate);
    if (f === 'unregistered') list = list.filter((r) => !r.clientId);
    return paginate(list, q);
  }],
  ['POST', /^\/partner\/clients$/, (_m, { body }) => {
    need(!db.clients.some((c) => c.mac === body.mac), 409, 'Já existe um cliente com este MAC.');
    db.clients.push({ clientId: `c${Date.now()}`, ...body });
    return { ok: true };
  }],
  ['PATCH', /^\/partner\/clients\/([^/]+)$/, (m, { body }) => { const c = db.clients.find((x) => x.clientId === m[1]); need(c, 404, 'Cliente não encontrado.'); Object.assign(c, body); return { ok: true }; }],
  ['DELETE', /^\/partner\/clients\/([^/]+)$/, (m) => { db.clients = db.clients.filter((x) => x.clientId !== m[1]); return { ok: true }; }],
  ['GET', /^\/partner\/devices\/presence$/, () => ({ online: db.devices.filter((d) => d.online).length, windowSeconds: 90 })],
  ['GET', /^\/partner\/devices$/, (_m, { query: q = {} }) => {
    let list = db.devices.filter((d) => (q.showRemoved === 'true' ? true : d.status !== 'revoked'));
    if (q.q) list = list.filter((d) => has(d.mac, q.q));
    if (q.online) list = list.filter((d) => String(d.online) === q.online);
    if (q.status) list = list.filter((d) => d.status === q.status);
    return paginate(list.map(devView), q);
  }],
  ['POST', /^\/partner\/devices\/([^/]+)\/(block|unblock|revoke)$/, (m) => { const d = db.devices.find((x) => x.id === m[1]); need(d, 404, 'Dispositivo não encontrado.'); d.status = { block: 'blocked', unblock: 'active', revoke: 'revoked' }[m[2]]; return { ok: true }; }],
  ['GET', /^\/partner\/stock$/, (_m, { query: q = {} }) => stockView(q)],
  ['POST', /^\/partner\/stock\/apply$/, (_m, { body }) => {
    const mac = String(body.mac || '').toUpperCase().trim(), months = Number(body.months);
    need(/^([0-9A-F]{2}:){5}[0-9A-F]{2}$/.test(mac), 400, 'MAC inválido. Use o formato AA:BB:CC:DD:EE:FF.');
    need((db.stock[months] || 0) > 0, 409, 'Sem licença dessa duração no estoque.');
    let d = db.devices.find((x) => x.mac === mac), action = 'renew';
    if (!d) { d = { id: `d${Date.now()}`, mac, platform: 'android', status: 'active', online: false, expiresAt: null }; db.devices.push(d); action = 'activate'; db.me.deviceCount++; }
    const from = d.expiresAt && d.expiresAt > day(0) ? new Date(d.expiresAt) : new Date(day(0));
    from.setMonth(from.getMonth() + months);
    d.expiresAt = from.toISOString().slice(0, 10);
    db.stock[months] -= 1;
    db.ledger.unshift({ id: `l${Date.now()}`, at: stamp(0), kind: 'consume', months, delta: -1, balanceAfter: db.stock[months], note: `MAC ${mac}` });
    return { action, expiresAt: d.expiresAt };
  }],
  ['POST', /^\/partner\/pix\/orders$/, (_m, { body }) => {
    const plan = PLANS.find((p) => p.months === Number(body.months)), qty = Math.max(1, Number(body.quantity) || 1);
    need(plan, 400, 'Plano inválido.');
    const id = `o${Date.now()}`;
    db.orders[id] = { id, months: plan.months, quantity: qty, amountCents: plan.priceCents * qty, createdAt: Date.now(), credited: false };
    return { id, status: 'pending', amountCents: plan.priceCents * qty, expiresAt: new Date(Date.now() + 30 * 60000).toISOString(), qrCode: `00020126580014br.gov.bcb.pix0136demo-${id}5204000053039865802BR5909DELTATV6009SAO PAULO62070503***6304ABCD`, qrImage: null };
  }],
  ['GET', /^\/partner\/pix\/orders\/([^/]+)$/, (m) => {
    const o = db.orders[m[1]]; need(o, 404, 'Pedido não encontrado.');
    const paid = Date.now() - o.createdAt > 7000;
    if (paid && !o.credited) { o.credited = true; db.stock[o.months] = (db.stock[o.months] || 0) + o.quantity; db.ledger.unshift({ id: `l${Date.now()}`, at: stamp(0), kind: 'grant', months: o.months, delta: o.quantity, balanceAfter: db.stock[o.months], unitPriceCents: o.amountCents / o.quantity }); }
    return { id: o.id, status: paid ? 'paid' : 'pending' };
  }],
  ['GET', /^\/partner\/network$/, (_m, { query: q = {} }) => ({ children: db.network.filter((c) => !q.q || has(c.name, q.q) || has(c.email, q.q)), childrenTotal: db.network.length, childrenPageSize: 50 })],
  ['GET', /^\/partner\/providers$/, () => ({ data: [{ id: 'p1', name: 'Servidor principal', baseUrl: 'http://srv1.exemplo.com', priority: 1, status: 'active' }, { id: 'p2', name: 'Servidor reserva', baseUrl: 'http://srv2.exemplo.com', priority: 2, status: 'disabled' }] })],
  ['GET', /^\/partner\/help$/, () => ({ data: [{ id: 'h1', title: 'Como ativar uma TV', summary: 'Passo a passo com o MAC do aparelho.' }, { id: 'h2', title: 'Como renovar um cliente', summary: 'Use +1 mês na lista de clientes.' }, { id: 'h3', title: 'Instalar o app no Fire TV Stick', summary: 'Downloader e link direto.' }] })],
  ['GET', /^\/partner\/invoices$/, () => ({ data: [{ id: 'i1', competence: '2026-11', dueDate: '2026-12-10', amountCents: 9900, paidCents: 0, status: 'open' }, { id: 'i2', competence: '2026-10', dueDate: '2026-11-10', amountCents: 9900, paidCents: 9900, status: 'paid' }], meta: { page: 1, totalPages: 1 } })],
  ['POST', /^\/auth\/change-password$/, (_m, { body }) => { need(body.currentPassword, 400, 'Informe a senha atual.'); return { ok: true }; }],
];

// ---------- Sessão ----------
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } };
const write = (v) => { try { v ? localStorage.setItem(KEY, JSON.stringify(v)) : localStorage.removeItem(KEY); } catch {} window.dispatchEvent(new Event('auth-changed')); };

export const client = {
  getAuth: read,
  async login(email, password) {
    await wait(250);
    need(email && password, 400, 'Informe e-mail e senha.');
    write({ accessToken: 'mock', user: { id: db.me.id, email } });
  },
  async logout() { write(null); },
  async api(path, { method = 'GET', query, body } = {}) {
    await wait();
    need(read(), 401, 'Sessão encerrada. Entre novamente.');
    for (const [m, re, fn] of routes) {
      const hit = m === method && path.match(re);
      if (hit) return structuredClone(fn(hit, { query, body }));
    }
    throw new ApiError(404, { message: `Rota de demonstração não existe: ${method} ${path}` });
  },
};
export const publicApi = async () => { await wait(); return { ok: true }; };
