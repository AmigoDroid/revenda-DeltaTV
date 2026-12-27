import { rp } from './api.js';
import { connectDirect, savedLink } from './sigma-direct.js';
/**
 * Entrar num painel Sigma cadastrado, com o acesso salvo nele. Um login por vez nesta página, por clique ou sozinho ao abrir o Revenda Pro.
 *
 * Sozinho: uma tentativa só. Se o Sigma recusar (senha, código em duas etapas, verificação), para e deixa para a pessoa; não insiste nem ao
 * recarregar, para a conta não ser bloqueada. Também não entra se a pessoa saiu de propósito, nem se o Sigma está ligado em outro aparelho:
 * o servidor aceita um navegador por conta, e um ficaria derrubando o outro.
 */
const AT = '/panels/navegador'; const KEY = 'sigma-auto'; const LEFT = 'sigma-saiu';
const FAIL_MS = 30 * 60_000; const AGAIN_MS = 2 * 60_000; // depois de recusa; depois de um login que deu certo e caiu logo em seguida
let state = { panelId: '', busy: false, error: '', code2fa: false, other: '' }; let running = null;
const set = (next) => { state = next; window.dispatchEvent(new Event('sigma-auto')); };
export const autoState = () => state;
const store = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
const note = (id, value) => { try { localStorage.setItem(KEY, JSON.stringify({ ...store(), [id]: value })); } catch { /* sem armazenamento: vale só agora */ } };
/** Saiu de propósito: só volta sozinho quando o Revenda Pro for aberto de novo. */
export const leftSigma = (yes) => { try { if (yes) sessionStorage.setItem(LEFT, '1'); else sessionStorage.removeItem(LEFT); } catch { /* idem */ } };
const isOut = () => { try { return !!sessionStorage.getItem(LEFT); } catch { return false; } };
/** Acesso do painel mudou: a recusa antiga não vale mais. */
window.addEventListener('panel-config', () => { try { localStorage.removeItem(KEY); } catch { /* idem */ } });

/** Por que não entrou da última vez, enquanto ainda está esperando para tentar sozinho. */
export const lastRefusal = (id) => { const l = store()[id]; return l?.fail && Date.now() - l.at < FAIL_MS ? l.why || '' : ''; };

export function enterPanel(id, { code = '', capBox }) {
  if (running) return running;
  set({ panelId: id, busy: true, error: '', code2fa: false, other: '' });
  running = (async () => {
    try {
      const a = await rp(`/panels/integracao-sigma/paineis/${id}/acesso`, { method: 'POST' });
      await connectDirect({ address: a.url, username: a.username, password: a.password, code, panelId: id }, () => rp(`${AT}/codigo`, { method: 'POST' }), capBox);
      leftSigma(false); note(id, { at: Date.now() }); set({ panelId: id, busy: false, error: '', code2fa: false, other: '' });
    // Sem internet não é recusa: não conta para a espera longa.
    } catch (e) { note(id, { at: Date.now(), fail: !/não respondeu|sem conexão|failed to fetch/i.test(e.message), why: String(e.message).slice(0, 300) }); set({ panelId: id, busy: false, error: e.message, code2fa: !!e.code2fa, other: '' }); throw e; }
  })().finally(() => { running = null; });
  return running;
}

/** Painel em que dá para entrar sozinho agora, ou null. `opened`: painel aberto na tela, se houver. */
function target(panels, opened) {
  const link = savedLink(); if (running || !panels.length || link?.token || isOut()) return null;
  if (link && !link.panelId) return null; // ligação avulsa, feita à mão
  const p = panels.find((x) => x.id === opened) || panels.find((x) => x.id === link?.panelId) || panels[0];
  const last = store()[p.id]; return last && Date.now() - last.at < (last.fail ? FAIL_MS : AGAIN_MS) ? null : p;
}
/** Tenta entrar sozinho. Devolve o painel em que entrou, ou null se não era o caso. Recusa vira erro. */
export async function autoEnter(panels, { opened, box }) {
  if (!target(panels, opened)) return null;
  const go = async () => {
    const p = target(panels, opened); if (!p) return null; // outra aba pode ter acabado de entrar
    if (!savedLink()) { const { browser } = await rp(AT); if (browser && browser.state !== 'desligado') { set({ panelId: p.id, busy: false, error: '', code2fa: false, other: browser.computer || 'outro aparelho' }); return null; } }
    if (!target(panels, opened)) return null;
    await enterPanel(p.id, { capBox: box() }); return p;
  };
  return navigator.locks ? navigator.locks.request(KEY, { ifAvailable: true }, (lock) => (lock ? go() : null)) : go();
}
