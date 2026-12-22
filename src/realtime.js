/*
 * Tempo real do painel (WebSocket /ws do servidor, o mesmo do painel admin).
 * - "tv-presence": uma TV desta revenda ligou ou desligou -> a lista de clientes/TVs atualiza na hora.
 * - outros avisos ("devices", "clients", pagamentos...): recarrega os dados da tela (agrupado, no máximo 1x a cada 2 s).
 * Sem canal (rede, servidor reiniciando), o painel continua atualizando a cada minuto como antes.
 * O token vai na primeira mensagem, nunca no endereço.
 */
import { getSession, rp } from './api.js';

const API = (import.meta.env.VITE_API_URL || 'http://localhost:3000').replace(/\/+$/, '');
export let realtimeConnected = false;
const status = (on) => { realtimeConnected = on; window.dispatchEvent(new CustomEvent('rt-status', { detail: { connected: on } })); };

export function startRealtime() {
  let socket = null, retry = null, beat = null, stopped = false, delay = 1500, gen = 0;
  let changeTimer = null, presenceTimer = null;
  const later = (fn, ms) => setTimeout(fn, ms);
  const changed = () => { if (changeTimer) return; changeTimer = later(() => { changeTimer = null; window.dispatchEvent(new Event('data-changed')); }, 1200); };
  const presence = () => { if (presenceTimer) return; presenceTimer = later(() => { presenceTimer = null; window.dispatchEvent(new Event('tv-presence')); }, 400); };

  async function connect() {
    if (stopped || !getSession()?.accessToken) return;
    const my = ++gen;
    // garante um token válido (renova se venceu) antes de abrir o canal
    try { await rp('/devices/presence'); } catch { /* sem rede: tenta de novo abaixo */ }
    if (stopped || my !== gen) return;
    const token = getSession()?.accessToken;
    if (!token) return;
    const url = new URL('/ws', API); url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    try { socket = new WebSocket(url); } catch { schedule(); return; }
    socket.onopen = () => socket.send(JSON.stringify({ type: 'auth', token }));
    socket.onmessage = (e) => {
      let m; try { m = JSON.parse(e.data); } catch { return; }
      if (m.type === 'ready') {
        delay = 1500; status(true);
        clearInterval(beat); beat = setInterval(() => { if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'heartbeat' })); }, 25000);
        presence(); // ao (re)conectar, a lista confere quem está ligado
        return;
      }
      if (m.type !== 'changed') return;
      if (m.topic === 'tv-presence') presence(); else changed();
    };
    socket.onclose = () => { clearInterval(beat); if (my === gen) { status(false); schedule(); } };
    socket.onerror = () => { try { socket?.close(); } catch { /* já fechado */ } };
  }
  function schedule() {
    if (stopped) return;
    clearTimeout(retry);
    retry = setTimeout(connect, delay + Math.random() * 800);
    delay = Math.min(delay * 2, 30000);
  }
  function restart() { gen++; clearInterval(beat); try { if (socket) { socket.onclose = null; socket.close(); } } catch { /* nada */ } socket = null; status(false); delay = 1500; if (getSession()?.accessToken) connect(); }
  // entrou, saiu ou renovou a sessão em outra aba
  let lastToken = getSession()?.accessToken || null;
  const onSession = () => { const t = getSession()?.accessToken || null; if (!t) { restart(); lastToken = null; return; } if (!lastToken) { lastToken = t; restart(); } else lastToken = t; };
  window.addEventListener('session', onSession);
  connect();
  return () => { stopped = true; gen++; clearTimeout(retry); clearInterval(beat); clearTimeout(changeTimer); clearTimeout(presenceTimer); window.removeEventListener('session', onSession); try { socket?.close(); } catch { /* nada */ } status(false); };
}
