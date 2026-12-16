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
  me: { id: 'u1', name: 'Luciano', email: 'luciano@deltatv.com.br', kind: 'reseller', distributionRole: 'master', effectiveStatus: 'active', deviceCount: 3, deviceLimit: null, endsAt: day(200), dueDay: 10, graceDays: 3, trialEndsAt: trialDays ? day(trialDays) : null },
  clients: [
    { clientId: 'c1', name: 'TV DE CASA', mac: 'D6:41:F4:FF:0A:98', phone: '', dueDate: day(-30), monthlyCents: null },
    { clientId: 'c2', name: 'Luciano', mac: '9A:E4:2C:CA:00:CD', phone: '(98) 99999-0000', dueDate: day(-19), monthlyCents: null },
    { clientId: 'c3', name: 'Maria Souza', mac: '3C:52:A1:7B:19:E0', phone: '98991234567', dueDate: day(12), monthlyCents: 3500 },
  ],
  devices: [
    { id: 'd1', mac: 'D6:41:F4:FF:0A:98', platform: 'android', status: 'active', online: false },
    { id: 'd2', mac: '9A:E4:2C:CA:00:CD', platform: 'androidtv', status: 'active', online: false },
    { id: 'd3', mac: '3C:52:A1:7B:19:E0', platform: 'fire', status: 'active', online: false, expiresAt: day(12), updatedAt: stamp(95) },
  ],
  credits: { balance: 12, ledger: [
    { id: 'c2', at: stamp(60 * 24 * 2), kind: 'purchase', delta: -1, balanceAfter: 12, note: 'Renovação da revenda Norte (1 mês)' },
    { id: 'c1', at: stamp(60 * 24 * 9), kind: 'topup', delta: 13, balanceAfter: 13, note: 'Recarga por Pix' },
  ] },
  notes: [
    { id: 'n1', title: 'Nova versão do app', message: 'A versão 2.4 já está disponível para Android TV e Fire TV.', createdAt: stamp(180), readAt: null },
    { id: 'n2', title: 'Bem-vindo', message: 'Sua revenda foi ativada.', createdAt: stamp(60 * 24 * 20), readAt: stamp(60 * 24 * 19) },
  ],
  network: [
    { id: 'r1', name: 'Revenda Norte', email: 'norte@exemplo.com', distribution_role: 'reseller', children_count: 0, effectiveStatus: 'active', ends_at: day(20) },
    { id: 'r2', name: 'Carlos Master', email: 'carlos@exemplo.com', distribution_role: 'master', children_count: 4, effectiveStatus: 'active', ends_at: day(5) },
  ],
  orders: {},
  gateways: [
    { provider: 'mercadopago', label: 'Mercado Pago', configured: false, enabled: false, accountRef: null, webhookUrl: 'https://api.deltatv.com.br/api/v1/webhooks/master-pix/mercadopago/u1', pendingPayments: 0 },
    { provider: 'infinitepay', label: 'InfinitePay', configured: false, enabled: false, accountRef: null, hasApiKey: false, webhookUrl: 'https://api.deltatv.com.br/api/v1/webhooks/master-pix/infinitepay/u1', pendingPayments: 0 },
  ],
  providers: [{ id: 'p1', name: 'Servidor principal', baseUrl: 'http://srv1.exemplo.com', priority: 1, status: 'active', deliveryMode: 'redirect' }],
  codes: [{ id: 'k1', code: 'DELTA01', label: 'Clientes de Bacabal', maxActivations: 50, activationCount: 3, expiresAt: null, providerId: 'p1', provider: { id: 'p1', name: 'Servidor principal' }, licenseMonths: 1, status: 'active' }],
  invites: [{ id: 'i1', createdAt: stamp(60 * 24 * 3), expiresAt: day(10), maxUses: 5, uses: 1, revokedAt: null }],
};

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
  ['GET', /^\/partner\/credits$/, () => ({ balance: db.credits.balance, rateCents: 150, canRecharge: true, maxRecharge: 10000, maxBuyQuantity: 1000, prices: [], purchaseViaMaster: false })],
  ['GET', /^\/partner\/credits\/ledger$/, (_m, { query: q = {} }) => paginate(db.credits.ledger, q, 20)],
  ['POST', /^\/partner\/pix\/credits$/, (_m, { body }) => {
    const qty = Math.max(1, Number(body.credits) || 1), id = `o${Date.now()}`;
    db.orders[id] = { id, credits: qty, amountCents: qty * 150, createdAt: Date.now(), credited: false };
    return { id, status: 'pending', purpose: 'credit', amountCents: qty * 150, expiresAt: new Date(Date.now() + 30 * 60000).toISOString(), qrCode: `00020126580014br.gov.bcb.pix0136demo-${id}5204000053039865802BR5909DELTATV6009SAO PAULO62070503***6304ABCD`, qrCodeBase64: null };
  }],
  ['GET', /^\/partner\/pix\/charges\/([^/]+)$/, (m) => {
    const o = db.orders[m[1]]; need(o, 404, 'Cobrança não encontrada.');
    const paid = Date.now() - o.createdAt > 7000;
    if (paid && !o.credited) { o.credited = true; db.credits.balance += o.credits; db.credits.ledger.unshift({ id: `c${Date.now()}`, at: stamp(0), kind: 'topup', delta: o.credits, balanceAfter: db.credits.balance, note: 'Recarga por Pix' }); }
    return { id: o.id, status: paid ? 'paid' : 'pending' };
  }],
  ['POST', /^\/partner\/mac\/upload-list$/, (_m, { body }) => {
    const mac = String(body.mac || '').toUpperCase().trim();
    need(/^([0-9A-F]{2}:){5}[0-9A-F]{2}$/.test(mac), 400, 'MAC inválido. Use o formato AA:BB:CC:DD:EE:FF.');
    need(/get\.php\?.*username=.*password=/i.test(String(body.url || '')), 422, 'Não encontramos servidor, usuário e senha neste link.');
    let d = db.devices.find((x) => x.mac === mac);
    need(d, 404, 'MAC não encontrado. Abra o aplicativo na TV, confira o MAC exibido e tente novamente.');
    d.listName = body.name;
    return { activationId: `a${Date.now()}`, mode: 'playlist', listName: body.name, created: true };
  }],
  ['POST', /^\/partner\/mac\/configure$/, (_m, { body }) => {
    const mac = String(body.mac || '').toUpperCase().trim(), c = body.configuration || {};
    need(/^([0-9A-F]{2}:){5}[0-9A-F]{2}$/.test(mac), 400, 'MAC inválido. Use o formato AA:BB:CC:DD:EE:FF.');
    need(db.devices.some((x) => x.mac === mac), 404, 'MAC não encontrado. Abra o aplicativo na TV, confira o MAC exibido e tente novamente.');
    need(c.code && c.username && c.password, 422, 'Código, usuário e senha são obrigatórios.');
    return { mode: 'partner', confirmedAt: new Date().toISOString() };
  }],
  ['GET', /^\/partner\/help$/, () => ({ data: [{ id: 'h1', title: 'Como ativar uma TV', summary: 'Passo a passo com o MAC do aparelho.' }, { id: 'h2', title: 'Como renovar um cliente', summary: 'Use +1 mês na lista de clientes.' }, { id: 'h3', title: 'Instalar o app no Fire TV Stick', summary: 'Downloader e link direto.' }] })],
  ['GET', /^\/partner\/invoices$/, () => ({ data: [{ id: 'i1', competence: '2026-11', dueDate: '2026-12-10', amountCents: 9900, paidCents: 0, status: 'open' }, { id: 'i2', competence: '2026-10', dueDate: '2026-11-10', amountCents: 9900, paidCents: 9900, status: 'paid' }], meta: { page: 1, totalPages: 1 } })],
  ['POST', /^\/auth\/change-password$/, (_m, { body }) => { need(body.currentPassword, 400, 'Informe a senha atual.'); return { ok: true }; }],
  // ----- Pagamentos da rede (Master) -----
  ['GET', /^\/partner\/network\/master-pix\/gateways$/, () => ({ data: db.gateways })],
  ['PUT', /^\/partner\/network\/master-pix\/settings$/, (_m, { body }) => { need(body.currentPassword === '12345678', 403, 'Senha da sua conta incorreta. Confirme sua identidade para alterar recebimentos.'); const g = db.gateways.find((x) => x.provider === 'mercadopago'); Object.assign(g, { configured: true, enabled: !!body.active, accountRef: '123456789' }); return g; }],
  ['PUT', /^\/partner\/network\/master-pix\/gateways\/infinitepay$/, (_m, { body }) => { need(body.currentPassword === '12345678', 403, 'Senha da sua conta incorreta. Confirme sua identidade para alterar recebimentos.'); need(/^[A-Za-z0-9_-]{2,40}$/.test(body.handle), 422, 'InfiniteTag inválida. Informe o nome de usuário da conta InfinitePay, sem o $.'); const g = db.gateways.find((x) => x.provider === 'infinitepay'); Object.assign(g, { configured: true, enabled: !!body.active, accountRef: body.handle.toLowerCase(), hasApiKey: g.hasApiKey || !!body.apiKey }); return g; }],
  ['PATCH', /^\/partner\/network\/master-pix\/gateways\/(mercadopago|infinitepay)$/, (m, { body }) => { const g = db.gateways.find((x) => x.provider === m[1]); need(g.configured, 409, 'Configure este meio antes de ativar as vendas.'); g.enabled = !!body.active; return { provider: g.provider, enabled: g.enabled }; }],
  // ----- Servidores (DNS) -----
  ['GET', /^\/partner\/providers$/, () => ({ data: db.providers })],
  ['POST', /^\/partner\/providers$/, (_m, { body }) => { need(/^https?:\/\//i.test(body.baseUrl || ''), 422, 'Endereço inválido. Comece com http:// ou https://'); const p = { id: `p${Date.now()}`, deliveryMode: 'redirect', ...body }; db.providers.push(p); return p; }],
  ['PATCH', /^\/partner\/providers\/([^/]+)$/, (m, { body }) => { const p = db.providers.find((x) => x.id === m[1]); need(p, 404, 'Servidor não encontrado.'); Object.assign(p, body); return p; }],
  ['GET', /^\/partner\/providers\/([^/]+)\/deletion-preview$/, (m) => { const p = db.providers.find((x) => x.id === m[1]); need(p, 404, 'Servidor não encontrado.'); const codes = db.codes.filter((c) => c.providerId === p.id).length; return { id: p.id, name: p.name, liveActivations: codes ? 3 : 0, codes, pools: 0, alternatives: db.providers.filter((x) => x.id !== p.id && x.status === 'active').map(({ id, name }) => ({ id, name })), replacementRecommended: codes > 0, warning: codes ? 'Há TVs em uso. Se não escolher outro servidor, elas podem perder acesso ao conteúdo.' : null }; }],
  ['DELETE', /^\/partner\/providers\/([^/]+)$/, (m, { body }) => { const p = db.providers.find((x) => x.id === m[1]); need(p, 404, 'Servidor não encontrado.'); need(body?.confirmation === p.name, 422, 'A confirmação não confere com o nome do servidor.'); db.codes.forEach((c) => { if (c.providerId === p.id) { c.providerId = body.replacementProviderId || null; c.provider = db.providers.find((x) => x.id === c.providerId) || null; } }); db.providers = db.providers.filter((x) => x.id !== p.id); return { ok: true }; }],
  ['GET', /^\/partner\/stock$/, () => ({ balances: [{ months: 1, quantity: 12 }, { months: 3, quantity: 4 }], ledger: { data: [], meta: { page: 1, totalPages: 1 } } })],
  // ----- Códigos de ativação -----
  ['GET', /^\/partner\/codes\/check$/, (_m, { query }) => { const code = String(query?.code || '').trim().toUpperCase(); if (!/^[A-Z0-9]{4,12}$/.test(code)) return { code, valid: false, available: false, message: 'Use de 4 a 12 letras ou números, sem espaços ou símbolos.' }; const taken = db.codes.some((c) => c.code === code); return { code, valid: true, available: !taken, message: taken ? 'Este código já foi utilizado e não pode ser reaproveitado.' : 'Código disponível.' }; }],
  ['GET', /^\/partner\/codes$/, () => ({ data: db.codes })],
  ['POST', /^\/partner\/codes$/, (_m, { body }) => { const code = (body.code || String(Math.floor(Math.random() * 9000) + 1000)).toUpperCase(); need(body.providerId, 422, 'Escolha o DNS deste código. Cada código tem um único DNS.'); need(!db.codes.some((c) => c.providerId === body.providerId && c.status !== 'revoked'), 409, 'Este DNS já tem um código. Cada DNS tem o seu próprio código e um código só pode ter um DNS.'); need(!db.codes.some((c) => c.code === code), 409, 'Este código já existe.'); const c = { id: `k${Date.now()}`, activationCount: 0, status: 'active', ...body, code, provider: db.providers.find((x) => x.id === body.providerId) || null }; db.codes.unshift(c); return c; }],
  ['PATCH', /^\/partner\/codes\/([^/]+)$/, (m, { body }) => { const c = db.codes.find((x) => x.id === m[1]); need(c, 404, 'Código não encontrado.'); need(body.providerId === undefined || body.providerId === c.providerId, 409, 'Cada código tem o seu próprio DNS. Para trocar o DNS, altere o endereço dele em Servidores (DNS).'); Object.assign(c, body); return c; }],
  ['POST', /^\/partner\/codes\/([^/]+)\/revoke$/, (m) => { const c = db.codes.find((x) => x.id === m[1]); need(c, 404, 'Código não encontrado.'); c.status = 'revoked'; return {}; }],
  ['GET', /^\/partner\/codes\/([^/]+)\/deletion-preview$/, (m) => { const c = db.codes.find((x) => x.id === m[1]); need(c, 404, 'Código não encontrado.'); return { id: c.id, liveActivations: c.activationCount || 0 }; }],
  ['DELETE', /^\/partner\/codes\/([^/]+)$/, (m, { body }) => { const c = db.codes.find((x) => x.id === m[1]); need(c, 404, 'Código não encontrado.'); need(body?.confirmation === c.code, 422, 'A confirmação não confere com o código.'); db.codes = db.codes.filter((x) => x.id !== c.id); return { ok: true }; }],
  // ----- Rede de revendas -----
  ['GET', /^\/partner\/network$/, () => ({ children: db.network, childrenTotal: db.network.length, childrenPageSize: 50 })],
  ['GET', /^\/partner\/network\/invites$/, () => ({ data: db.invites })],
  ['POST', /^\/partner\/network\/children$/, (_m, { body }) => { need(!db.network.some((c) => (c.email || c.contact_email) === body.email), 409, 'Já existe uma conta com este e-mail.'); need((body.password || '').length >= 12, 422, 'A senha precisa ter pelo menos 12 caracteres.'); const c = { id: `c${Date.now()}`, name: body.contactName, contact_email: body.email, distribution_role: 'reseller', children_count: 0, ends_at: day(3650), status: 'active', effectiveStatus: 'active' }; db.network.unshift(c); return { id: c.id, name: c.name, email: body.email, status: 'active' }; }],
  ['POST', /^\/partner\/network\/invites$/, (_m, { body }) => { const i = { id: `i${Date.now()}`, createdAt: stamp(0), expiresAt: body.daysValid ? day(body.daysValid) : null, maxUses: body.maxUses, uses: 0, revokedAt: null }; db.invites.unshift(i); return { id: i.id, url: `https://revenda.deltatv.com.br/#cadastro?convite=demo${i.id}0123456789abcdefghijklmnopqrstuv`, expiresAt: i.expiresAt, maxUses: i.maxUses }; }],
  ['POST', /^\/partner\/network\/invites\/([^/]+)\/revoke$/, (m) => { const i = db.invites.find((x) => x.id === m[1]); need(i, 404, 'Convite não encontrado.'); i.revokedAt = stamp(0); return {}; }],
  ['POST', /^\/partner\/network\/children\/([^/]+)\/(approve|suspend|reject|renew)$/, (m, { body }) => {
    const c = db.network.find((x) => x.id === m[1]); need(c, 404, 'Revenda não encontrada.');
    if (m[2] === 'approve') c.effectiveStatus = 'active'; else if (m[2] === 'suspend') c.effectiveStatus = 'suspended';
    else if (m[2] === 'reject') db.network = db.network.filter((x) => x.id !== c.id);
    else { need(db.credits.balance >= body.months, 402, 'Créditos insuficientes.'); db.credits.balance -= body.months; c.ends_at = day(60 * body.months); }
    return { ok: true };
  }],
  // ----- Dispositivos: excluir, lote e listas -----
  ['DELETE', /^\/partner\/devices\/([^/]+)$/, (m, { body }) => { const d = db.devices.find((x) => x.id === m[1]); need(d, 404, 'Dispositivo não encontrado.'); need(String(body?.confirmMac || '').toUpperCase() === d.mac, 422, 'Confirme exatamente o MAC do aparelho.'); db.devices = db.devices.filter((x) => x.id !== d.id); return { ok: true }; }],
  ['POST', /^\/partner\/devices\/bulk-(delete|revoke)$/, (m, { body }) => { need(m[1] !== 'delete' || body.confirmation === 'EXCLUIR', 422, 'Digite EXCLUIR para confirmar o lote.'); if (m[1] === 'delete') db.devices = db.devices.filter((d) => !body.ids.includes(d.id)); else db.devices.forEach((d) => { if (body.ids.includes(d.id)) d.status = 'revoked'; }); return { ok: true }; }],
  ['GET', /^\/partner\/devices\/([^/]+)\/lists$/, (m) => { const d = db.devices.find((x) => x.id === m[1]); need(d, 404, 'Dispositivo não encontrado.'); return { deviceId: d.id, mac: d.mac, activations: [{ activationId: `${d.id}-l1`, name: 'Lista principal', host: 'srv1.exemplo.com' }] }; }],
  ['POST', /^\/partner\/devices\/([^/]+)\/remove-list$/, () => ({ removed: true })],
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
export const publicApi = async (path) => {
  await wait();
  if (path === '/auth/network-invite/verify') return { masterName: 'Master Demo', expiresAt: null };
  return { ok: true };
};
