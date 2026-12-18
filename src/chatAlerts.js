/**
 * Avisos de mensagem do chat da rede. Funcionam com o painel aberto no navegador (mesmo em outra aba ou minimizado):
 * a cada ~20 s o painel pergunta ao servidor se alguém escreveu e avisa com notificação do navegador, som e bolinha no menu.
 */
import { useEffect, useRef, useState } from 'react';
import { rp } from './api.js';
import { openChatDock, isChatDockOpen } from './chatDock.js';
import { useUi } from './ui.jsx';

const KEY = 'rp-chat-alerts';
const BASE_TITLE = document.title;
const POLL_MS = 20000;

export const alertsSupported = () => typeof window !== 'undefined' && 'Notification' in window;
export const permission = () => (alertsSupported() ? Notification.permission : 'unsupported');
export function getPrefs() {
  try { return { on: false, sound: true, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { on: false, sound: true }; }
}
export function setPrefs(patch) {
  const next = { ...getPrefs(), ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* sem armazenamento */ }
  window.dispatchEvent(new Event('chat-alert-prefs'));
  return next;
}

let audio;
export function beep() {
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
    const t = audio.currentTime;
    [[880, 0], [1175, 0.14]].forEach(([freq, at]) => {
      const osc = audio.createOscillator(); const gain = audio.createGain();
      osc.frequency.value = freq; osc.type = 'sine';
      gain.gain.setValueAtTime(0.0001, t + at); gain.gain.exponentialRampToValueAtTime(0.18, t + at + 0.02); gain.gain.exponentialRampToValueAtTime(0.0001, t + at + 0.2);
      osc.connect(gain).connect(audio.destination); osc.start(t + at); osc.stop(t + at + 0.22);
    });
  } catch { /* sem áudio neste navegador */ }
}

/** Pede a permissão do navegador (precisa ser chamado por um clique). */
export async function enableAlerts() {
  if (!alertsSupported()) return 'unsupported';
  let result = Notification.permission;
  if (result === 'default') result = await Notification.requestPermission();
  setPrefs({ on: result === 'granted' });
  if (result === 'granted') {
    try { new Notification('Avisos ativados', { body: 'Você será avisado quando uma revenda da sua rede mandar mensagem.', tag: 'chat-test' }); } catch { /* alguns celulares exigem service worker */ }
    beep();
  }
  return result;
}

/** Abre a conversa no canto da tela. `item.key` = 'upline' ou 'child:<id>'. */
export function openConversation(item, run) {
  const upline = item.key === 'upline';
  return openChatDock({
    id: item.key, title: `Conversa · ${item.name}`,
    getUrl: async () => (await run(() => rp(upline ? '/support/upline/chat' : `/resellers/${item.id}/chat`, { method: 'POST', body: {} })))?.url,
  });
}

/** Consulta o servidor e avisa de mensagens novas. Devolve o resumo (para a bolinha do menu). */
export function useChatAlerts(me) {
  const { toast, run } = useUi();
  const [summary, setSummary] = useState(null);
  const seen = useRef(null);
  const ctx = useRef({});
  ctx.current = { toast, run, parent: me?.parent?.name };

  useEffect(() => {
    let stop = false; let timer;
    const announce = (item) => {
      const { toast: say, run: exec } = ctx.current;
      if (document.hasFocus() && isChatDockOpen(item.key)) return; // já está olhando essa conversa
      const text = item.preview ? `${item.name}: ${item.preview}` : `${item.name} mandou uma mensagem.`;
      if (!document.hidden) say(`Nova mensagem · ${text}`);
      const prefs = getPrefs();
      if (prefs.sound) beep();
      if (prefs.on && permission() === 'granted') {
        try {
          const n = new Notification(`Nova mensagem de ${item.name}`, { body: item.preview || 'Toque para responder.', tag: `chat-${item.key}`, renotify: true, icon: '/brand.svg?v=2' });
          n.onclick = () => { window.focus(); n.close(); openConversation(item, exec); };
        } catch { /* sem notificação neste aparelho */ }
      }
    };
    const tick = async () => {
      try {
        const s = await rp('/support/chat-summary');
        if (stop) return;
        setSummary(s);
        const items = [
          ...s.network.items.map((i) => ({ ...i, key: `child:${i.id}` })),
          ...(s.upline.unread ? [{ key: 'upline', id: 'upline', name: ctx.current.parent || 'Revenda de cima', unread: s.upline.unread, preview: s.upline.preview, lastSeq: s.upline.lastSeq }] : []),
        ];
        const before = seen.current;
        seen.current = new Map(items.map((i) => [i.key, i.lastSeq || 0]));
        if (before) items.filter((i) => (i.lastSeq || 0) > (before.get(i.key) ?? 0)).forEach(announce);
      } catch { /* sem rede: tenta de novo no próximo ciclo */ }
      if (!stop) timer = setTimeout(tick, POLL_MS);
    };
    const refocus = () => { clearTimeout(timer); tick(); };
    tick();
    window.addEventListener('focus', refocus);
    return () => { stop = true; clearTimeout(timer); window.removeEventListener('focus', refocus); document.title = BASE_TITLE; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const total = (summary?.network.unread || 0) + (summary?.upline.unread || 0);
  useEffect(() => { document.title = total ? `(${total}) ${BASE_TITLE}` : BASE_TITLE; }, [total]);
  return { summary, total };
}
