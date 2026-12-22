/** Marca do painel (logo, nome e cor) da revenda — ou da revenda de cima, se ela não personalizou.
 *  Vem em me.brand; depois de salvar, a tela toda troca na hora (evento "brand-changed"). */
import { useEffect, useState } from 'react';

const ORIGIN = (import.meta.env.VITE_API_URL || 'http://localhost:3000').replace(/\/+$/, '');
const EVENT = 'brand-changed';
let current; // undefined = ainda não definida

/* Paleta pronta: cada cor tem a versão do tema claro e a do escuro (sempre legível). "roxo" é o padrão do DeltaTV. */
export const COLORS = {
  roxo: { label: 'Roxo (padrão)', light: ['#6d3fe0', '#5b30c7', '#5a2fc2'], dark: ['#8b5cf6', '#9d74ff', '#c0a6ff'] },
  azul: { label: 'Azul', light: ['#2563eb', '#1d4ed8', '#1d4ed8'], dark: ['#3b82f6', '#60a5fa', '#93c5fd'] },
  ciano: { label: 'Ciano', light: ['#0891b2', '#0e7490', '#0e7490'], dark: ['#06b6d4', '#22d3ee', '#67e8f9'] },
  verde: { label: 'Verde', light: ['#059669', '#047857', '#047857'], dark: ['#10b981', '#34d399', '#6ee7b7'] },
  laranja: { label: 'Laranja', light: ['#ea580c', '#c2410c', '#c2410c'], dark: ['#f97316', '#fb923c', '#fdba74'] },
  vermelho: { label: 'Vermelho', light: ['#dc2626', '#b91c1c', '#b91c1c'], dark: ['#ef4444', '#f87171', '#fca5a5'] },
  rosa: { label: 'Rosa', light: ['#db2777', '#be185d', '#be185d'], dark: ['#ec4899', '#f472b6', '#f9a8d4'] },
  dourado: { label: 'Dourado', light: ['#b45309', '#92400e', '#92400e'], dark: ['#f59e0b', '#fbbf24', '#fcd34d'], darkOn: '#1a1205' },
};

const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${a})`; };
const block = ([accent, hover, text], soft, line, on) =>
  `--accent:${accent};--accent-hover:${hover};--accent-text:${text};--accent-soft:${rgba(accent, soft)};--accent-line:${rgba(accent, line)};${on ? `--on-accent:${on};` : ''}`;

/** Aplica a cor no painel inteiro (tokens do tema claro e do escuro). */
function paint(color) {
  let tag = document.getElementById('brand-theme');
  const c = COLORS[color];
  if (!c || color === 'roxo') { tag?.remove(); return; }
  if (!tag) { tag = document.createElement('style'); tag.id = 'brand-theme'; document.head.appendChild(tag); }
  tag.textContent = `:root{${block(c.light, 0.09, 0.3)}}:root[data-theme='dark']{${block(c.dark, 0.16, 0.45, c.darkOn)}}`;
}

export const logoSrc = (b) => (b?.logoUrl ? (b.logoUrl.startsWith('http') ? b.logoUrl : ORIGIN + b.logoUrl) : null);

/** Define a marca atual (ao abrir o painel e depois de salvar). */
export function setBrand(b) {
  current = b || null;
  paint(current?.color);
  window.dispatchEvent(new Event(EVENT));
}

/** Marca atual; a tela se atualiza sozinha quando ela muda. */
export function useBrand(initial) {
  // 1ª vez: só guarda e pinta (sem avisar outras telas durante a renderização)
  if (current === undefined && initial !== undefined) { current = initial || null; paint(current?.color); }
  const [value, setValue] = useState(current ?? null);
  useEffect(() => {
    const up = () => setValue(current ?? null);
    window.addEventListener(EVENT, up);
    up();
    return () => window.removeEventListener(EVENT, up);
  }, []);
  return value;
}
