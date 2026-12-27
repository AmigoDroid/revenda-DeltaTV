import 'cap-widget';
import hashwx from '@cap.js/wasm/browser/hashwx.wasm?url';
import pow from '@cap.js/wasm/browser/cap_wasm_bg.wasm?url';
/**
 * Verificação CAP do login do Sigma, com o widget oficial e à vista da pessoa. Ela roda de verdade neste navegador, e quem aprova ou
 * recusa é o servidor do Sigma. Não criamos nem alteramos a aprovação, e não escondemos nada: se ele recusar, o login para.
 * Carregado só quando alguém conecta (a biblioteca é grande).
 */
window.CAP_ISOLATE = true; // o código que o Sigma manda roda isolado, sem enxergar a sessão do Revenda Pro
window.CAP_CUSTOM_HASHWX_URL = new URL(hashwx, window.location.href).href; window.CAP_CUSTOM_WASM_URL = new URL(pow, window.location.href).href; // do nosso site, não de um CDN
window.CAP_DISABLE_WIDGET_REF = true;

/** Mostra a verificação em `box` e devolve a aprovação. Erro com `cap: true` traz o código do widget. */
export async function verify(box, endpoint) {
  const el = document.createElement('cap-widget'); el.setAttribute('data-cap-api-endpoint', endpoint);
  for (const [k, text] of Object.entries({ 'initial-state': 'Verificação do Sigma', 'verifying-label': 'Verificando…', 'solved-label': 'Verificado', 'error-label': 'Não verificado', 'blocked-label': 'Recusado' })) el.setAttribute(`data-cap-i18n-${k}`, text);
  box.replaceChildren(el);
  try { const r = await el.solve(); if (!r?.token) throw new Error('sem aprovação'); return r.token; }
  catch (e) { throw Object.assign(new Error('O CAP não aprovou.'), { cap: true, code: /^[a-z_]{3,40}$/.test(e?.code || '') ? e.code : 'desconhecido' }); }
}
