// Token do convite: o backend manda o link como `/#cadastro?convite=TOKEN`.
// O token é guardado só na aba (sessionStorage) e removido da barra de endereço logo ao entrar.
const KEY = 'deltatv.invite';

export function captureInvite() {
  const m = /^#\/?cadastro\?(.*)$/.exec(location.hash);
  if (!m) return;
  const token = new URLSearchParams(m[1]).get('convite');
  if (token) { try { sessionStorage.setItem(KEY, token); } catch { /* sem storage: o token se perde ao recarregar */ } }
  history.replaceState(null, '', `${location.pathname}${location.search}#cadastro`);
}
/** Convites do Painel de Revenda começam com "rv_"; os demais são da rede de licenças. */
export const isPanelInvite = (token) => String(token).startsWith('rv_');
export const getInviteToken = () => { try { return sessionStorage.getItem(KEY) || ''; } catch { return ''; } };
export const clearInviteToken = () => { try { sessionStorage.removeItem(KEY); } catch { /* ignora */ } };
