import { rp } from './api.js';
import { kick, readAccess, readAccount, readCustomers, readDomains, readOne, readPackages } from './sigma-direct.js';
/**
 * Um painel Sigma respondendo como os outros painéis: a tela de clientes (PanelClients.jsx) é a mesma do Neey Imports, e aqui cada pedido dela
 * vira uma leitura do Sigma por esta página ou uma operação registrada no Revenda Pro (uma vez só, conferida, com histórico).
 * As TVs e as fichas vêm do servidor do DeltaTV. A senha de um cliente só passa por aqui quando a pessoa pede ou ativa uma TV.
 */
const OPS = '/panels/navegador/operacoes';
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
const isoDay = (sec) => new Date(sec * 1000).toLocaleDateString('en-CA', { timeZone: 'America/Fortaleza' });
/** O que a tela permite num painel Sigma. */
export const CAPS = { source: 'panel', create: true, packages: true, screens: false, period: 'package', months: [], edit: ['name', 'phone', 'notes'], block: true, purge: true, trash: false, courtesy: false, resync: false, spends: true, priceOnCard: true };

/** Pede uma operação e espera o resultado conferido. Dúvida (unsure) também é erro: a pessoa precisa olhar no Sigma. */
export async function operate(body) {
  await kick(); // o sinal antes evita recusa por aba que ficou parada
  let op = await rp(OPS, { method: 'POST', body: { id: crypto.randomUUID(), confirm: true, ...body } }); kick();
  let fails = 0;
  while (['queued', 'running'].includes(op.status)) { await wait(700); try { op = await rp(`${OPS}/${op.id}`); fails = 0; } catch (e) { fails += 1; if (fails > 5) throw e; } }
  if (op.status !== 'done') throw new Error(op.reason || 'O Sigma não confirmou. Confira no painel.');
  if (!op.result) op = await rp(`${OPS}/${op.id}`); // a primeira resposta não traz o resultado
  return op.result || op.summary || {};
}

/** Números da conta para o cartão do painel. */
export async function sigmaStats() { const a = await readAccount(); if (!a) throw new Error('Entre no Sigma de novo.'); if (a.error) throw new Error(a.error); return a.stats; }

/** DNS que o Sigma informa, cruzados com os cadastrados. Os que já existem e estão sem painel entram neste; os de outro painel só aparecem. */
async function domains(id) {
  const [found, provs, iptv, reg] = await Promise.all([readDomains(), rp('/providers'), rp('/panels'), rp('/panels/integracao-sigma')]);
  const owner = new Map(); for (const p of iptv.panels) for (const d of p.dns) owner.set(d.id, { name: p.name }); for (const p of reg.panels) for (const d of p.dns) owner.set(d.id, { name: p.name, here: p.id === id });
  const hostOf = (u) => { try { return new URL(u).hostname.toLowerCase(); } catch { return ''; } }; let joined = 0;
  for (const d of found) for (const p of provs.data.filter((x) => hostOf(x.baseUrl) === d.host && !owner.has(x.id))) { await rp(`/panels/integracao-sigma/paineis/${id}/dns`, { method: 'PUT', body: { providerId: p.id, on: true } }); owner.set(p.id, { here: true }); joined += 1; }
  return { joined, domains: found.map((d) => { const own = provs.data.filter((x) => hostOf(x.baseUrl) === d.host);
    return { host: d.host, name: d.name, dns: own.map((p) => { const o = owner.get(p.id); return { id: p.id, name: p.name, here: !!o?.here, panel: o && !o.here ? o.name : null }; }), suggested: own.length ? null : d.url }; }) };
}

export function sigmaAsk(id) {
  const root = `/panels/${id}`; const cache = new Map(); const stale = new Set(); let tvs = []; let account = null;
  // Sigma sem o nome do cliente: usa o da ficha, ou a observação (como nos outros painéis).
  const nameOf = (c) => c.name || tvs.find((t) => t.username === c.username && t.clientId && t.name)?.name || c.notes.split('\n')[0].slice(0, 80);
  const view = (c) => { const now = Date.now() / 1000; return { ...c, name: nameOf(c), until: c.until ? isoDay(c.until) : null, expired: !!c.until && c.until <= now, daysToExpire: c.until ? Math.ceil((c.until - now) / 86_400) : null, priceCents: null, online: null, tvs: [] }; };
  const changed = (username) => stale.add(username);
  async function clients() {
    let missing = 0;
    if (cache.size && stale.size) { // depois de uma ação: relê só quem mudou, não o Sigma inteiro
      const names = [...stale]; stale.clear();
      for (const u of names) { try { const c = await readOne(u); if (c) cache.set(u, c); else cache.delete(u); } catch (e) { stale.add(u); throw e; } }
      account = await readAccount().catch(() => null) || account;
    } else {
      const [list, acc] = await Promise.all([readCustomers(), readAccount().catch(() => null)]);
      cache.clear(); for (const c of list.clients) cache.set(c.username, c); missing = list.missing; account = acc || account;
    }
    return { caps: CAPS, account: account?.stats || null, options: null, trash: null, missing, clients: [...cache.values()].map(view).sort((a, b) => (a.until || '9').localeCompare(b.until || '9')) };
  }
  /** Leva o vencimento para as fichas deste cliente no DeltaTV. */
  async function syncCard(username, until) {
    if (!until) return; const para = isoDay(until);
    const cards = new Map(tvs.filter((t) => t.username === username && t.clientId && (t.dueDate || null) !== para).map((t) => [t.clientId, t]));
    if (cards.size) await rp('/due-sync/apply', { method: 'POST', body: { lido: true, confirm: true, itens: [...cards.values()].slice(0, 50).map((t) => ({ clientId: t.clientId, de: t.dueDate?.slice(0, 10) || null, para })) } }).catch(() => {}); // a tela mostra a diferença
  }
  async function codeOf(providerId) {
    const c = (await rp('/codes')).data.find((x) => x.providerId === providerId && x.status !== 'revoked' && !x.revokedAt && !(x.expiresAt && Date.parse(x.expiresAt) < Date.now()));
    if (!c) throw new Error('Crie o código deste DNS em “DNS e códigos” antes de ativar a TV.'); return c.code;
  }
  const turnOn = (mac, code, a, client) => rp('/mac/configure', { method: 'POST', body: { mac, configuration: { mode: 'partner', confirm: true, code, username: a.username, password: a.password }, client } });

  return async (path, { method = 'GET', body } = {}) => {
    const what = `${method} ${path.startsWith(`${root}/`) ? path.slice(root.length) : path}`;
    switch (what) {
      case 'GET /clients': return clients();
      case 'GET /tvs': { const r = await rp(`/panels/integracao-sigma/paineis/${id}/tvs`); tvs = r.tvs; return r; }
      case 'POST /domains': return domains(id);
      case 'GET /packages': { const list = await readPackages(); const many = new Set(list.map((p) => p.serverId)).size > 1; return { period: 'package', screens: false, packages: list.map((p) => ({ ...p, name: many && p.server ? `${p.name} · ${p.server}` : p.name })) }; }
      case 'POST /clients/renew': {
        const r = await operate({ kind: 'renovar', username: body.username, ...(body.packageId ? { packageId: body.packageId } : {}), again: !!body.again }); changed(body.username);
        const until = r.renewed?.until || r.until; if (body.syncCard) await syncCard(body.username, until); return { until: until ? isoDay(until) : null };
      }
      case 'PATCH /clients': await operate({ kind: 'editar', username: body.username, data: { patch: body.patch } }); changed(body.username); return {};
      case 'POST /clients/block': await operate({ kind: 'bloquear', username: body.username, data: { on: body.on } }); changed(body.username); return {};
      case 'POST /clients/purge': await operate({ kind: 'apagar', username: body.username }); changed(body.username); return {};
      case 'POST /clients/access': { const a = await readAccess(body.username); return { username: a.username, password: a.password }; }
      case 'POST /mac/panel-activate': {
        const c = [...cache.values()].find((x) => x.id === body.panelClientId); if (!c) throw new Error('Este cliente não está mais na lista. Atualize.');
        const code = await codeOf(body.providerId); const a = await readAccess(c.username);
        if (a.until && a.until <= Date.now() / 1000) throw new Error('Este cliente está vencido no painel. Renove antes de ativar a TV.');
        const own = nameOf(c).trim().slice(0, 120); const name = own.length > 1 ? own : `Cliente ${c.username}`;
        const r = await turnOn(body.mac, code, a, { name, phone: a.phone || null, dueDate: a.until ? isoDay(a.until) : null }); return { name, clientError: r?.clientError || null };
      }
      case 'POST /mac/panel-client': {
        const code = body.mac ? await codeOf(body.providerId) : ''; // confere antes de gastar crédito
        const username = `dtv${Array.from(crypto.getRandomValues(new Uint8Array(8)), (x) => x % 10).join('')}`;
        const { created: made } = await operate({ kind: 'criar', username, packageId: body.packageName, data: { name: body.name, phone: body.phone || '', notes: '' } }); changed(username);
        if (!made) throw new Error(`O cliente ${username} foi criado, mas a senha não chegou aqui. Atualize a lista e use “Ver usuário e senha”.`);
        const dueDate = isoDay(made.until); let tvError = null; let clientError = null;
        if (body.mac) { try { clientError = (await turnOn(body.mac, code, made, { name: body.name, phone: body.phone || null, dueDate, priceCents: body.priceCents }))?.clientError || null; } catch (e) { tvError = e.message; } }
        return { ok: !tvError, mac: body.mac, provider: made.package, username: made.username, password: made.password, dueDate, tvError, clientError, warning: null };
      }
      default: return rp(path, { method, body });
    }
  };
}
